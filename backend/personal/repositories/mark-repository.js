/** 行程的打勾：{ 哪一團: { 日期: { 行程名稱: '09:30' } } }。開發人員模式另外存一份，才不會混進真的行程。 */
export class MarkRepository {
  #database;
  #isDeveloper;

  constructor(database, isDeveloper) {
    this.#database = database;
    this.#isDeveloper = isDeveloper;
  }

  on(tripId, date) {
    return this.#read()[tripId]?.[date] || {};
  }

  set(tripId, date, name, time) {
    const { [name]: previous, ...others } = this.on(tripId, date);
    const all = this.#read();
    const marks = time ? { ...others, [name]: time } : others;
    this.#database.write(this.#name, { ...all, [tripId]: { ...all[tripId], [date]: marks } });
  }

  /** 整團的資料都不要了。 */
  removeTrip(tripId) {
    const { [tripId]: removed, ...others } = this.#read();
    this.#database.write(this.#name, others);
  }

  moveTrip(from, to) {
    const { [from]: moved = {}, ...others } = this.#read();
    this.#database.write(this.#name, { ...others, [to]: moved });
  }

  get #name() {
    return this.#isDeveloper() ? 'done_dev' : 'done';
  }

  #read() {
    return this.#database.read(this.#name, {});
  }
}
