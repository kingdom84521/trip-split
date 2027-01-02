import { RequestError, SHEET_GONE } from '../errors.js';
import { PHONE_ACTIONS } from '../controllers/phone-controller.js';
import { WRITES } from '../controllers/trip-controller.js';
import { PlaceKeeper } from '../places/place-keeper.js';
import { describeTrip } from '../views/trip-view.js';
import { KINDS } from './kinds.js';
import { entityManagerOf, Session } from './session.js';

const TIME_ZONE = 'Asia/Taipei';
const READ_AGAIN_MS = 55_000; // 有人在試算表改，最慢一分鐘看得到
const WRITE_AGAIN_MS = 2_000; // 寫之前要看最新的。好幾個人剛好同時記，才一起用同一次讀到的
const LIST_TABS_MS = 600_000;
const CHECK_TRASH_MS = 55_000;
const SPARE_MS = 60_000; // Google 的權限快過期的就先換新的
const BAD_RANGE = 400;

const todayOf = now => new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE }).format(now);

/**
 * 一起的團。帳存在開團的人的試算表，這裡只記試算表是哪一份、加密過的授權，和試算表裡看不到的事。
 * 同一團一次只做一件事，兩個人同時記才不會互相蓋掉。
 */
export class Group {
  #storage;
  #deps;
  #token = null;
  #tabs = null;
  #keptUntil = 0; // 在這之前不用再問試算表是不是被刪掉了
  #session = null;
  #places;
  #lastSaved = '';
  #queue = Promise.resolve();

  /** deps 是 { signIn, sheets, drive, vault, bank, push, pushKeys, maps, takeLookups, createId, now } */
  constructor(storage, deps) {
    this.#storage = storage;
    this.#deps = deps;
    this.#places = new PlaceKeeper(storage, deps);
  }

  exists() {
    return this.#storage.get('group').then(Boolean);
  }

  /**
   * key 給同團的人，owner 只給開團的人。grant 是他的授權，sheet 是哪一份試算表，
   * prepare 看有哪些分頁，回傳要先建立的。members 是先填好、等大家認領的名字。
   */
  create({ key, owner, sheet, kind, grant, prepare = () => [], members = [] }) {
    return this.#inOrder(async () => {
      if (await this.exists()) throw new RequestError('這一團已經開好了。');
      const { sheets, vault, signIn } = this.#deps;
      this.#keepToken(await signIn.refresh(grant));
      const tabs = await sheets.listTabs(this.#token.value, sheet);
      const requests = prepare(tabs);
      if (requests.length) await sheets.write(this.#token.value, sheet, requests);
      const group = { key, owner, sheet, kind, grant: await vault.lock(grant) };
      await this.#start(group, members);
      await this.#storage.put('group', group);
      return { title: this.#session.ledger.title };
    });
  }

  /** 資料表剛建好是空的，先放進原本就有的資料。全部存好才算開團。 */
  async #start(group, members) {
    const kind = KINDS[group.kind];
    const workbook = await this.#readWorkbook(group, kind.tabs);
    const { createId, sheets } = this.#deps;
    await kind.start({ workbook, em: entityManagerOf(workbook, kind), members, createId });
    if (workbook.isChanged) await sheets.write(this.#token.value, group.sheet, workbook.takeEdits(createId()));
    await this.#load(group); // 再讀一次，確定真的存好了
    await this.#commit(group);
  }

  /** 座標放滿 30 天的時候。 */
  forgetOldPlaces() {
    return this.#places.forgetOld();
  }

  /** 網站要做的一件事。寫入都會順便回傳整團最新的資料。 */
  call(key, name, args = []) {
    return this.#inOrder(async () => {
      const group = await this.#open(key);
      if (name === 'webLoad') return this.#read(group);
      if (Object.hasOwn(PHONE_ACTIONS, name)) return this.#onPhones(group, PHONE_ACTIONS[name], args);
      if (Object.hasOwn(WRITES, name)) return this.#write(group, WRITES[name], args);
      throw new RequestError('網站的版本太舊了，請重新整理。');
    });
  }

  async #read(group) {
    await this.#fresh(group, READ_AGAIN_MS);
    await this.#commit(group);
    await this.#places.prepare({ ...this.#session, today: todayOf(this.#deps.now()) });
    return describeTrip(this.#session);
  }

  async #write(group, action, [id, ...args]) {
    const requestId = String(id).slice(0, 60);
    const session = await this.#fresh(group, WRITE_AGAIN_MS);
    const done = session.resultOf(requestId);
    if (done) return { ...done, state: await describeTrip(session) };
    const { version } = session.workbook;
    const locked = session.locks.saved;
    try {
      const result = (await action(session, ...args)) ?? {};
      await session.settle();
      session.remember(requestId, result, this.#deps.now());
      await this.#commit(group);
      const after = KINDS[group.kind].hasFormulas ? await this.#fresh(group, 0) : session;
      if (after.locks.saved !== locked) await this.#places.prepare({ ...after, today: todayOf(this.#deps.now()) });
      const notice = await session.notices.send({ ...after });
      await this.#save(after.toSave); // 關掉通知的手機已經拿掉了
      return { ...result, ...(notice && { notice }), state: await describeTrip(after) };
    } catch (error) {
      if (session.workbook.version !== version) this.#session = null; // 改到一半，下次重新讀
      throw error;
    }
  }

  async #onPhones(group, action, args) {
    const session = await this.#fresh(group, READ_AGAIN_MS);
    await this.#commit(group); // 剛讀進來的時候可能整理過
    try {
      return (await action(session, ...args)) ?? {};
    } finally {
      await this.#save(session.toSave);
    }
  }

  // ----- 讀寫試算表 -----

  async #fresh(group, maxAge) {
    const { now } = this.#deps;
    if (!this.#session || now() - this.#session.loadedAt >= maxAge) await this.#load(group);
    return this.#session;
  }

  async #load(group) {
    const { push, pushKeys, createId, bank, now } = this.#deps;
    this.#session = null;
    const kind = KINDS[group.kind];
    await this.#accessToken(group); // 先換好，下面兩件事才不會各換一次
    const [workbook] = await Promise.all([this.#readWorkbook(group, kind.tabs), this.#requireKept(group)]);
    const session = new Session({
      workbook,
      kind,
      bank,
      today: todayOf(now()),
      saved: await this.#savedFor(workbook.mark),
      push,
      pushKeys: await pushKeys(),
      createId,
      now: now(),
      isOwner: secret => Boolean(secret) && secret === group.owner,
      places: await this.#places.open()
    });
    this.#session = await session.open();
  }

  /** 丟到垃圾桶的還寫得進去，要擋下來，不然記的帳會跟著消失。還原之後馬上就能用。 */
  async #requireKept(group) {
    const { drive, now } = this.#deps;
    if (now() < this.#keptUntil) return;
    if (await drive.isTrashed(await this.#accessToken(group), group.sheet)) throw new RequestError(...SHEET_GONE);
    this.#keptUntil = now() + CHECK_TRASH_MS;
  }

  async #readWorkbook(group, wanted) {
    const { sheets, now } = this.#deps;
    const token = await this.#accessToken(group);
    for (let isRetry = false; ; isRetry = true) {
      if (isRetry || !this.#tabs || now() > this.#tabs.until)
        this.#tabs = { titles: await sheets.listTabs(token, group.sheet), until: now() + LIST_TABS_MS };
      const ranges = Object.entries(wanted).filter(([title]) => this.#tabs.titles.includes(title));
      try {
        return await sheets.read(token, group.sheet, Object.fromEntries(ranges));
      } catch (error) {
        if (isRetry || error.googleStatus !== BAD_RANGE) throw error; // 有分頁剛被刪掉或改名，重新看一次有哪些
      }
    }
  }

  /**
   * 上次寫到一半斷線的話，看試算表裡的代號就知道到底有沒有寫進去。
   * 有寫進去，就用那時候準備好的內容；沒有的話就當作沒發生過。
   */
  async #savedFor(mark) {
    const pending = await this.#storage.get('pending');
    if (!pending) return this.#storage.get('saved');
    if (pending.mark === mark) await this.#storage.put('saved', pending.saved);
    await this.#storage.delete('pending');
    return this.#storage.get('saved');
  }

  async #commit(group) {
    const { workbook, toSave: saved } = this.#session;
    if (!workbook.isChanged) return this.#save(saved);
    const mark = this.#deps.createId();
    await this.#storage.put('pending', { mark, saved });
    try {
      await this.#deps.sheets.write(await this.#accessToken(group), group.sheet, workbook.takeEdits(mark));
    } catch (error) {
      this.#session = null;
      throw error;
    }
    await this.#save(saved);
    await this.#storage.delete('pending');
  }

  /** 跟上次一樣就不用再存。 */
  async #save(saved) {
    const text = JSON.stringify(saved);
    if (text === this.#lastSaved) return;
    await this.#storage.put('saved', saved);
    this.#lastSaved = text;
  }

  // ----- 通行碼和 Google 的權限 -----

  async #open(key) {
    const group = await this.#storage.get('group');
    if (!group || group.key !== key) throw new RequestError('這個網址不能用了，請跟傳給你的人要新的網址。', 404);
    return group;
  }

  async #accessToken({ grant }) {
    const { now, signIn, vault } = this.#deps;
    if (!this.#token || this.#token.until < now() + SPARE_MS) this.#keepToken(await signIn.refresh(await vault.unlock(grant)));
    return this.#token.value;
  }

  #keepToken({ accessToken, seconds }) {
    this.#token = { value: accessToken, until: this.#deps.now() + seconds * 1000 };
  }

  #inOrder(work) {
    const result = this.#queue.then(work);
    this.#queue = result.catch(() => {});
    return result;
  }
}
