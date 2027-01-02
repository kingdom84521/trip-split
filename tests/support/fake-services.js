import { createId } from '../../backend/server/src/ids.js';
import { FakeGoogle } from './fake-google.js';
import { FakePlaces } from './fake-places.js';
import { FakeWorker, SERVER_URL } from './fake-worker.js';
import { fakeAppsScript } from './fake-apps-script.js';

export const CONTRIBUTOR = 'danny@example.com';
/** 測試裡一起的團都用這個代號。 */
export const GROUP_ID = 'f00d'.repeat(8);
const SCRIPT = /^https:\/\/script\.google\.com\/macros\/s\/([\w-]+)\/exec$/;
const GROUP = /\/groups\/([\w-]{16,})$/;
const LIMITS = { SOLO_LIMIT: 40, GROUP_LIMIT: 80, PLACE_LIMIT: 100 };
const PAGE_SIZE = 100;

/** 一起的團，測試用來看和直接改試算表。intercept 可以把手機收到的回答換成別的。 */
class SharedLedger {
  intercept = null;
  #worker;
  #file;

  constructor({ worker, file, id, key, owner }) {
    this.#worker = worker;
    this.#file = file;
    this.id = id;
    this.key = key;
    this.owner = owner;
  }

  async post(name, ...args) {
    const { value, error } = await this.#worker.groups.get(this.id).call(this.key, name, args);
    if (error) throw new Error(error);
    return value;
  }

  tab(title) {
    return this.#file.tabs.find(tab => tab.title === title);
  }

  /** 有人直接在試算表改。真的要等一分鐘才看得到，這裡讓後端馬上重新讀。 */
  type(title, row, column, value) {
    this.tab(title).put(row, column, value);
    this.#worker.groups.restart(this.id);
  }

  /** 允許過通知的手機。 */
  get phones() {
    return this.#worker.groups.storageOf(this.id).get('saved').phones;
  }
}

export class FakeServices {
  constructor({ rate = 0.21, spotRate = 0.215 } = {}) {
    this.google = new FakeGoogle({ email: CONTRIBUTOR });
    this.worker = new FakeWorker({ outside: (...request) => this.#outside(...request), limits: LIMITS });
    this.places = new FakePlaces();
    this.quote = { date: '2027-02-19', cash_sell: rate, spot_sell: spotRate };
    this.ledgers = new Map();
    this.calls = []; // 送到一起的團的每一次呼叫
    this.unknown = [];
    this.isOffline = false;
    this.isServerBroken = false;
    this.isPopupBlocked = false; // 瀏覽器不讓 Google 的視窗跳出來
    this.isDenied = false; // 在 Google 那邊按了取消
    this.asked = 0; // Google 問過幾次
    this.isLegacyLedger = false; // 試算表貼的是還沒有名單的舊程式
    this.commits = [{ commit: { author: { email: CONTRIBUTOR }, message: 'x' } }];
  }

  /** 開一趟一起的旅行，回傳加入用的 { id, key }。 */
  async openLedger(names) {
    const file = this.google.addOthers('測試旅行');
    const [id, key, owner] = [GROUP_ID, createId(), createId()];
    const { error } = await this.worker.groups
      .get(id)
      .create({ key, owner, sheet: file.id, kind: 'new-trip', grant: 'forever', members: names });
    if (error) throw new Error(error);
    const ledger = new SharedLedger({ worker: this.worker, file, id, key, owner });
    this.ledgers.set(id, ledger);
    return { id, key, ledger };
  }

  /** 還在用 Apps Script 的團。 */
  openOldLedger(id, names) {
    const script = fakeAppsScript([this.quote], { names });
    const ledger = { id, key: script.key, script, intercept: null, post: async (...args) => script.post(...args) };
    this.ledgers.set(id, ledger);
    return { id, key: script.key, ledger };
  }

  /** 除了這些手機以外，還有幾個人在用。kind 是 solo 或 group。 */
  fillSeats(kind, count) {
    const { door } = this.worker;
    for (let person = 0; person < LIMITS.GROUP_LIMIT; person++) door.take(`別人 ${kind} ${person}`, {});
    for (let person = 0; person < count; person++) door.take(`別人 ${kind} ${person}`, { using: kind });
  }

  handles(url) {
    return (
      url.startsWith(SERVER_URL) ||
      /^https:\/\/(script\.google\.com|www\.googleapis\.com|sheets\.googleapis\.com|api\.finmindtrade\.com|api\.github\.com)\//.test(
        url
      )
    );
  }

  /** 手機連出去的每一個請求。 */
  async handle(url, method = 'GET', body = null) {
    if (this.isOffline) throw new TypeError('Failed to fetch');
    if (url.startsWith(SERVER_URL)) return this.#callServer(url, method, body);
    const script = SCRIPT.exec(url);
    if (script) return this.#callLedger(script[1], body, () => this.#runScript(script[1], body));
    return this.#outside(url, method, body);
  }

  fetch = async (url, { method, body, signal } = {}) => {
    signal?.throwIfAborted();
    const { status, json } = await this.handle(String(url), method, typeof body === 'string' ? body : null);
    return new Response(JSON.stringify(json), { status });
  };

  /** 手機和後端都會連到的地方。 */
  async #outside(url, method, body) {
    if (this.google.handles(url)) return this.google.handle(url, method, body);
    if (this.places.handles(url)) return this.places.handle(url, body);
    if (url.startsWith('https://api.finmindtrade.com/')) return { status: 200, json: { data: [this.quote] } };
    if (url.startsWith('https://api.github.com/')) return { status: 200, json: this.commits.slice(0, PAGE_SIZE) };
    if (url.startsWith('https://fcm.googleapis.com/')) return { status: 200, json: {} };
    this.unknown.push(url);
    return { status: 404, json: {} };
  }

  #callServer(url, method, body) {
    if (this.isServerBroken) return { status: 500, json: {} };
    const work = () => this.worker.handle(url, method, body);
    const [, id] = GROUP.exec(url) ?? [];
    return id && method === 'POST' ? this.#callLedger(id, body, work) : work();
  }

  /** 送到一起的團的每一次呼叫都記下來，也可以被攔下來換成別的回答。 */
  #callLedger(id, body, work) {
    this.calls.push(JSON.parse(body));
    const intercept = this.ledgers.get(id)?.intercept;
    return intercept ? intercept(work) : work();
  }

  #runScript(id, body) {
    const ledger = this.ledgers.get(id);
    if (!ledger) return { status: 200, json: { error: '網址不對。' } };
    const answer = JSON.parse(JSON.stringify(ledger.script.context.doPost({ postData: { contents: body } })));
    if (this.isLegacyLedger) [answer.value, answer.value?.state].filter(Boolean).forEach(state => delete state.people);
    return { status: 200, json: answer };
  }
}
