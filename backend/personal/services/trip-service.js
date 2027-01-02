import { ApiError, ErrorKind } from '../../common/api-error.js';
import { netTotals } from '../domain/expense-ledger.js';
import { PurchaseKind } from '../domain/purchase.js';
import { privateKey } from './sync/file-keys.js';
import { EMPTY_STATE, HOME_CURRENCY } from './trip-contexts.js';

const WITHOUT_CENTS = ['JPY', 'KRW', 'VND', 'TWD'];
const CENTS = 2;
const ID = /^[\w-]{20,200}$/;
const KEY = /^[\w-]+$/;

/** 我的團。solo 是只有自己的；其他的是一起的，資料在那趟旅行的試算表。 */
export class TripService {
  #trips;
  #contexts;
  #records;
  #purchases;
  #marks;
  #ledger;
  #account;
  #rates;
  #members;
  #createId;

  constructor({ trips, contexts, records, purchases, marks, ledger, account, rates, members, createId }) {
    this.#trips = trips;
    this.#contexts = contexts;
    this.#records = records;
    this.#purchases = purchases;
    this.#marks = marks;
    this.#ledger = ledger;
    this.#account = account;
    this.#rates = rates;
    this.#members = members;
    this.#createId = createId;
  }

  find(id) {
    return this.#trips.find(id);
  }

  has(id) {
    return Boolean(this.#trips.find(id));
  }

  list() {
    return this.#trips.all().map(trip => {
      const context = this.#contexts.of(trip.id);
      const isMine = context.isLoaded && (trip.solo || trip.me);
      return {
        ...trip,
        isLoaded: context.isLoaded,
        members: context.members,
        waiting: context.orders.filter(order => order.open).length,
        spent: isMine ? context.money.listTotals(netTotals(context.entries, context.money)) : ''
      };
    });
  }

  /** 剛打開的排到最前面。 */
  touch(id) {
    this.#trips.touch(this.#trips.find(id));
  }

  /** 網址的 s 是哪一趟旅行，k 是通行碼，p 是換手機時我的代號，me 是以前的網址寫的第幾個人。看不懂就回傳 null。 */
  parseLink(text) {
    const params = new URLSearchParams(text.replace(/^[^?]*/, ''));
    const id = params.get('s') || '';
    const key = params.get('k') || '';
    if (!ID.test(id) || !KEY.test(key)) return null;
    const slot = params.get('me') || '';
    const member = params.get('p') || '';
    return { id, key, slot: /^\d+$/.test(slot) ? Number(slot) : null, member: KEY.test(member) ? member : '' };
  }

  /** 先確定真的連得到那份試算表，才加進我的團。owner 是自己開的團才有。 */
  async join({ id, key, owner }) {
    const known = this.#trips.find(id);
    const trip = { me: '', title: '', ...known, id, key, ...(owner && { owner }) };
    const state = await this.#ledger.probe(trip);
    if (!state.names.length && !state.people)
      throw new ApiError(ErrorKind.REJECTED, '試算表還沒有填成員，請先在「分帳設定」填名字。');
    this.#trips.touch({ ...trip, title: state.title });
    this.#trips.saveState(id, state);
    return this.#trips.find(id);
  }

  createSolo(title, currency) {
    const currencies = currency.code === HOME_CURRENCY.code ? [HOME_CURRENCY] : [this.#toCurrency(currency), HOME_CURRENCY];
    return this.addSolo({ id: `solo-${this.#createId()}`, title: title.trim(), currencies });
  }

  /** 這一團用的錢，當地的在前面。 */
  currenciesOf(id) {
    return this.#contexts.of(id).state.currencies;
  }

  addSolo({ id, title, currencies }) {
    const trip = { id, key: '', me: '', title, solo: true };
    this.#trips.saveState(id, { ...EMPTY_STATE, title, currencies });
    this.#trips.update(trip);
    return trip;
  }

  /** 換手機帶回來的團：先放進清單，再讀大家的帳。讀不到也沒關係，點進去會再讀一次。 */
  async addShared({ title, ...join }) {
    const { id } = join;
    if (this.has(id)) return;
    this.#trips.update({ ...join, title });
    await this.refresh(id).catch(() => {});
  }

  /** 舊的試算表裡的紀錄，內容看得出是哪一種就收進來。 */
  adoptBackups(found) {
    const known = found.filter(item => item?.trip);
    this.#records.merge(known.filter(item => item.date && !item.kind && 'item' in item));
    this.#purchases.merge(known.filter(item => Object.values(PurchaseKind).includes(item.kind)));
  }

  /** 只從這支手機拿掉，不會動到試算表。 */
  forget(id) {
    this.#trips.remove(id);
  }

  /** 從自己的清單拿掉。自己的試算表下次同步時丟到垃圾桶，大家共用的那一份不會動。 */
  remove(id) {
    const key = privateKey(this.#trips.find(id));
    [this.#records, this.#purchases, this.#marks].forEach(each => each.removeTrip(id));
    this.#trips.remove(id);
    this.#account.update(account => ({ gone: [...account.gone, key] }));
  }

  /** 換成最新的資料。只有自己的團要自己查匯率。 */
  async refresh(id) {
    const trip = this.#trips.find(id);
    if (trip.solo) return this.#refreshRates(trip);
    await this.#ledger.load(id);
    return this.#members.claimKnown(id).catch(() => {}); // 沒有認領到，下次讀的時候再試
  }

  /** 一直開著的時候也跟著更新。「只有我」的團自己會同步；還在用 Apps Script 的團比較慢，打開的時候才讀。 */
  async keepFresh(id) {
    if (this.#trips.stateOf(id)?.locks && !this.#trips.find(id).solo) await this.refresh(id);
  }

  /** 把每一團換成最新的，自己分擔的金額才會對。連不上的留著上次的。 */
  async refreshOthers(openId) {
    const others = this.#trips.all().filter(trip => !trip.solo && trip.id !== openId);
    await Promise.allSettled(others.map(trip => this.refresh(trip.id)));
  }

  finishWelcome(id) {
    const { first, ...trip } = this.#trips.find(id);
    this.#trips.update(trip);
  }

  /** 讀不到匯率就用上次的。等匯率的時候行程可能已經同步過了，所以寫的時候再讀一次。 */
  async #refreshRates(trip) {
    const { state } = this.#contexts.of(trip.id);
    if (state.currencies.length === 1) return;
    try {
      const rates = await this.#rates.latest(state.currencies[0].code);
      this.#trips.saveState(trip.id, { ...this.#trips.stateOf(trip.id), ...rates });
    } catch {
      /* 之後打開會再讀 */
    }
  }

  #toCurrency({ name, code }) {
    return { name, unit: name, digits: WITHOUT_CENTS.includes(code) ? 0 : CENTS, code };
  }
}
