import { ApiError, ErrorKind } from '../../common/api-error.js';

const OFFLINE = '現在連不上，請看一下網路，再按一次。';
const REVOKED = 409;
const SERVER_ERROR = 500;

const kindOf = status => {
  if (status === REVOKED) return ErrorKind.UNAUTHORIZED;
  return status >= SERVER_ERROR ? ErrorKind.UNAVAILABLE : ErrorKind.REJECTED;
};

/** 跟後端換 Google 的權限，還有用這個授權開一起的團。授權加密過，只有後端解得開。 */
export class GrantGateway {
  #server;

  constructor(server) {
    this.#server = server;
  }

  /** code 是剛按完允許時 Google 給的。回傳 { token, seconds, grant }。 */
  connect({ code, redirect }) {
    return this.#ask('/google/connect', { code, redirect });
  }

  /** 回傳 { token, seconds }。 */
  renew(grant) {
    return this.#ask('/google/token', { grant });
  }

  /** 把自己的一份試算表變成大家共用的。currencies 像 ['日圓（JPY）', '台幣（TWD）']。回傳 { id, key, owner }。 */
  createGroup({ grant, sheet, currencies }) {
    return this.#ask('/groups', { grant, sheet, currencies });
  }

  async #ask(path, body) {
    const { value, error, status } = await this.#server.post(path, body).catch(() => {
      throw new ApiError(ErrorKind.OFFLINE, OFFLINE);
    });
    if (!value) throw new ApiError(kindOf(status), error ?? OFFLINE);
    return value;
  }
}
