import { requireValid } from './validation.js';

const BAD_LINK = '這個網址不完整，請整串複製再貼一次。';

/** 我的團：開團、加入、分享。 */
export class TripController {
  #trips;
  #connection;
  #contexts;

  constructor({ trips, connection, contexts }) {
    this.#trips = trips;
    this.#connection = connection;
    this.#contexts = contexts;
  }

  find(id) {
    return this.#trips.find(id);
  }

  has(id) {
    return this.#trips.has(id);
  }

  list() {
    return this.#trips.list();
  }

  /** 剛打開的排到最前面。 */
  touch(id) {
    return this.#trips.touch(id);
  }

  /** 看不懂的網址回傳 null。 */
  parseLink(text) {
    return this.#trips.parseLink(text);
  }

  /** 換成最新的資料。 */
  refresh(id) {
    return this.#trips.refresh(id);
  }

  keepFresh(id) {
    return this.#trips.keepFresh(id);
  }

  refreshOthers(openId) {
    return this.#trips.refreshOthers(openId);
  }

  finishWelcome(id) {
    return this.#trips.finishWelcome(id);
  }

  /** 從我的清單拿掉，大家共用的那一份不會動。 */
  remove(id) {
    return this.#trips.remove(id);
  }

  /** 這一團現在的資料：成員、幣別、類別、我是誰。 */
  context(tripId) {
    return this.#contexts.of(tripId);
  }

  async create({ title, currency }) {
    requireValid(!title.trim() && '請填名稱。');
    return this.#connection.createSolo(title, currency);
  }

  async join(link) {
    const parsed = this.#trips.parseLink(link);
    requireValid(!parsed && BAD_LINK);
    return this.#trips.join(parsed);
  }

  /** 「只有我」的團變成一起的團，回傳新的團。 */
  async invite(tripId) {
    return this.#connection.invite(tripId);
  }
}
