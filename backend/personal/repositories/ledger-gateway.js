import { ApiError, ErrorKind } from '../../common/api-error.js';

const TIMEOUT_MS = 45_000;
const ASK_TIMEOUT_MS = 4000;
const ASK_AGAIN_MS = 600_000;
const SERVER_ERROR = 500;
const SHEET_GONE = 410;
const READ = 'webLoad';
const OFFLINE_READ = '現在連不上，請看一下網路。';
const OFFLINE_WRITE = '沒有存到，網路可能不穩。你填的內容還在，請再按一次，不會重複記。';
const BROKEN = '試算表那邊出錯了，請再按一次，不會重複記。';
const OLD_SCRIPT = /^AKfycb/;

const isForPeople = message => /[\u4e00-\u9fff]/.test(message);

/**
 * 一起的團的後端，見 backend/server。以前開的團用的是那趟旅行試算表自己的 Apps Script（backend/ledger），
 * 搬到新的後端之後代號不變，所以要先問新的後端有沒有這一團。
 */
export class LedgerGateway {
  #fetch;
  #server;
  #now;
  #asked = new Map();

  constructor({ fetch, server, now }) {
    this.#fetch = fetch;
    this.#server = server;
    this.#now = now;
  }

  /** 回傳 { value, state }。state 是整團最新的資料，每次寫入都會一起送回來。 */
  async call(trip, name, ...args) {
    const { value, error, status } = await this.#post(trip, { key: trip.key, name, args });
    if (error && status === SHEET_GONE) throw new ApiError(ErrorKind.SHEET_GONE, error);
    if (error && status < SERVER_ERROR && isForPeople(error)) throw new ApiError(ErrorKind.REJECTED, error);
    if (error || !value) throw new ApiError(ErrorKind.UNAVAILABLE, BROKEN); // 可能已經做了才出錯
    return { value, state: name === READ ? value : value.state };
  }

  async #post(trip, body) {
    try {
      if (await this.#isOnServer(trip.id)) return await this.#server.post(`/groups/${trip.id}`, body);
      return await this.#postToScript(trip.id, body);
    } catch {
      throw new ApiError(ErrorKind.OFFLINE, body.name === READ ? OFFLINE_READ : OFFLINE_WRITE);
    }
  }

  /** 問不到就先當作還沒搬，兩邊寫的是同一份試算表。 */
  async #isOnServer(id) {
    if (!OLD_SCRIPT.test(id)) return true;
    const last = this.#asked.get(id);
    if (last?.isHere || this.#now() - last?.at < ASK_AGAIN_MS) return last.isHere;
    const { value } = await this.#server.get(`/groups/${id}`, { timeout: ASK_TIMEOUT_MS }).catch(() => ({}));
    const isHere = value?.isHere === true;
    this.#asked.set(id, { isHere, at: this.#now() });
    return isHere;
  }

  async #postToScript(id, body) {
    const response = await this.#fetch(`https://script.google.com/macros/s/${id}/exec`, {
      method: 'POST',
      // 內容型態用純文字，瀏覽器才不會先送一次 Apps Script 不會回答的詢問
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    return { ...(await response.json()), status: response.status };
  }
}
