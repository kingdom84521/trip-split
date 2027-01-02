/** 試算表被刪掉或丟到垃圾桶。手機用這個代碼知道要怎麼顯示。 */
export const SHEET_GONE = ['這一團的試算表被刪掉了，還原才能繼續用。', 410];

/** 可以直接給使用者看的錯誤。其他的錯誤只記在 Cloudflare，不會傳出去。 */
export class RequestError extends Error {
  /** googleStatus 是 Google 回的代碼，沒有就不用寫。 */
  constructor(message, status = 400, googleStatus = undefined) {
    super(message);
    this.status = status;
    this.googleStatus = googleStatus;
  }
}
