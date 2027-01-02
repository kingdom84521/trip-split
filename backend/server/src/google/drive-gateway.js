const TIMEOUT_MS = 8_000;

/** 雲端硬碟。丟到垃圾桶的試算表還讀得到、寫得進去，所以要另外問在不在垃圾桶。 */
export class DriveGateway {
  #fetch;
  #url;

  constructor({ fetch, url }) {
    this.#fetch = fetch;
    this.#url = url;
  }

  /** 問不到就當作沒有，不要因為這樣不能記帳。整個刪掉的，讀試算表的時候就會知道。 */
  async isTrashed(token, id) {
    try {
      const response = await this.#fetch(`${this.#url}/${id}?fields=trashed`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
      if (!response.ok) console.error('drive', response.status);
      return response.ok && (await response.json()).trashed === true;
    } catch (error) {
      console.error('drive', error.message);
      return false;
    }
  }
}
