export const ErrorKind = Object.freeze({
  OFFLINE: 'offline',
  UNAUTHORIZED: 'unauthorized',
  NOT_FOUND: 'not-found',
  SHEET_GONE: 'sheet-gone',
  UNAVAILABLE: 'unavailable',
  REJECTED: 'rejected'
});

const RETRYABLE = new Set([ErrorKind.OFFLINE, ErrorKind.UNAVAILABLE]);

/** 後端丟出來的錯誤都是這一種：message 可以直接給使用者看，kind 給程式判斷。 */
export class ApiError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
  }

  get retryable() {
    return RETRYABLE.has(this.kind);
  }
}
