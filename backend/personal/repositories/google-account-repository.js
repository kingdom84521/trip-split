const NAME = 'google';

/**
 * 連接 Google 的狀態，以及每一團的試算表在哪裡。
 * @typedef {object} GoogleAccount
 * @property {boolean} [on] 連接過了
 * @property {string} [grant] 一直可以用的授權，加密過，只有後端解得開
 * @property {boolean} [phoneOnly] 選了只存在這支手機
 * @property {string} [token] 權限
 * @property {number} [until] 權限到什麼時候
 * @property {string} [email]
 * @property {string} [name] Google 上的名字，找朋友一起的時候先用它
 * @property {Object<string, string>} files 哪一團: 試算表
 * @property {Object<string, { sheet: number, sent?: object, headers?: string[] }>} tabs 哪一團的哪一頁: 上次寫了什麼
 * @property {Object<string, string>} folders 哪一團: 圖片的資料夾
 * @property {Object<string, string>} joins 哪一團: 已經存在雲端的連結
 * @property {string[]} removed 刪掉的紀錄，下次同步時從試算表拿掉
 * @property {string[]} gone 拿掉的團，寫的是私人試算表的代號
 * @property {string[]} photosGone 刪掉的圖片
 * @property {Object<string, string>} turned 只有我的團: 變成一起的團之後的代號
 * @property {string[]} was 已經在別支手機變成一起的團
 */
const EMPTY = { files: {}, tabs: {}, folders: {}, joins: {}, removed: [], gone: [], photosGone: [], turned: {}, was: [] };

export class GoogleAccountRepository {
  #database;

  constructor(database) {
    this.#database = database;
  }

  /** @returns {GoogleAccount} */
  get() {
    return { ...EMPTY, ...this.#database.read(NAME, {}) };
  }

  update(change) {
    const account = this.get();
    const next = { ...account, ...(typeof change === 'function' ? change(account) : change) };
    this.#database.write(NAME, next);
    return next;
  }

  get isConnected() {
    return Boolean(this.get().grant);
  }

  /** 整頁去 Google 之前記下的 { state, address }，沒有就是 null。 */
  leaving() {
    return this.#database.read('google_leaving', null);
  }

  saveLeaving(details) {
    this.#database.write('google_leaving', details);
  }
}
