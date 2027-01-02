import { ErrorKind } from '../../common/api-error.js';

/** 一起的團的帳。每次讀寫都會拿到整團最新的資料，順便存在手機，沒有網路時還看得到。 */
export class LedgerService {
  #gateway;
  #trips;
  #createId;
  #membership;
  /**
   * 沒有收到回答的請求用的代號，同樣的內容再送一次時用同一個，才不會重複記。
   * 之後有別的寫入成功，就不是在重按了：同樣的內容要當成新的一次，不然試算表會以為做過了。
   */
  #unanswered = new Map();

  constructor({ gateway, trips, membership, createId }) {
    this.#membership = membership;
    this.#gateway = gateway;
    this.#trips = trips;
    this.#createId = createId;
  }

  /** 還沒加入的團，先確定連得到。 */
  async probe(trip) {
    return (await this.#gateway.call(trip, 'webLoad')).state;
  }

  load(tripId) {
    return this.#call(tripId, 'webLoad');
  }

  /** 同一個 requestId 送兩次只會記一次，所以斷線重按不會重複。 */
  saveExpense(tripId, requestId, expense) {
    return this.#send(tripId, 'webSaveExpense', requestId, expense);
  }

  undoExpense(tripId, expense) {
    return this.#write(tripId, 'webUndoExpense', expense);
  }

  removeOrder(tripId, order, me) {
    return this.#write(tripId, 'webRemoveOrder', order, me);
  }

  setStop(tripId, expense, { stop, me }) {
    return this.#write(tripId, 'webSetStop', expense, stop, me);
  }

  claimPayment(tripId, order, payment) {
    return this.#write(tripId, 'webClaimPayment', order, payment);
  }

  undoPayment(tripId, order, payment) {
    return this.#write(tripId, 'webUndoPayment', order, payment);
  }

  claimExtra(tripId, order, extra) {
    return this.#write(tripId, 'webClaimExtra', order, extra);
  }

  undoExtra(tripId, order, name) {
    return this.#write(tripId, 'webUndoExtra', order, name);
  }

  dropExtra(tripId, order, name) {
    return this.#write(tripId, 'webDropExtra', order, name);
  }

  saveRepayment(tripId, requestId, repayment) {
    return this.#send(tripId, 'webSaveRepayment', requestId, repayment);
  }

  undoRepayment(tripId, repayment) {
    return this.#write(tripId, 'webUndoRepayment', repayment);
  }

  /** 加入這一團，回傳名單上的 { tag, name }。 */
  join(tripId, person) {
    return this.#write(tripId, 'webJoin', person);
  }

  rename(tripId, member, name) {
    return this.#write(tripId, 'webRename', member, name);
  }

  /** owner 是開團的時候拿到的通行碼。 */
  lockDay(tripId, date, owner) {
    return this.#write(tripId, 'webLockDay', date, owner);
  }

  unlockDay(tripId, date, owner) {
    return this.#write(tripId, 'webUnlockDay', date, owner);
  }

  savePhone(tripId, me, subscription) {
    return this.#call(tripId, 'webSavePhone', me, subscription);
  }

  removePhone(tripId, endpoint) {
    return this.#call(tripId, 'webRemovePhone', endpoint);
  }

  testPush(tripId, me) {
    return this.#call(tripId, 'webTestPush', me);
  }

  #write(tripId, name, ...args) {
    const content = JSON.stringify([tripId, name, args]);
    const requestId = this.#unanswered.get(content) || this.#createId();
    this.#unanswered.set(content, requestId);
    return this.#send(tripId, name, requestId, ...args);
  }

  async #send(tripId, name, requestId, ...args) {
    const value = await this.#call(tripId, name, requestId, ...args);
    this.#unanswered.clear();
    return value;
  }

  async #call(tripId, name, ...args) {
    const trip = this.#trips.find(tripId);
    try {
      const { value, state } = await this.#gateway.call(trip, name, ...args);
      if (state) this.#keep(tripId, state);
      return value;
    } catch (error) {
      if (error.kind === ErrorKind.SHEET_GONE) this.#markLost(tripId);
      throw error;
    }
  }

  /** 大家共用的試算表被刪掉了。之後讀得到就是還原了，見 #keep。 */
  #markLost(tripId) {
    const trip = this.#trips.find(tripId);
    if (trip) this.#trips.update({ ...trip, isLost: true });
  }

  /** 時刻表和每個地點的位置只有讀取時會送，其他時候留著原本的。 */
  #keep(tripId, state) {
    const trip = this.#trips.find(tripId);
    if (!trip) return; // 等的時候這一團被拿掉了
    const kept = this.#trips.stateOf(tripId) || {};
    const onlyWhenLoading = state.rides
      ? {}
      : { rides: kept.rides || [], places: kept.places || [], plan: kept.plan || state.plan };
    this.#trips.saveState(tripId, { ...state, ...onlyWhenLoading });
    if (trip.title !== state.title || trip.isLost) this.#trips.update({ ...trip, title: state.title, isLost: false });
    this.#membership.follow(tripId);
  }
}
