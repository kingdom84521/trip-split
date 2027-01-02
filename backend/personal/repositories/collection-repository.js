/** 一種資料的清單，例如所有的帳、所有的代購。每一筆有 id、trip（哪一團）和 at（最後改的時間）。 */
export class CollectionRepository {
  #database;
  #name;
  #items;
  #now;

  constructor(database, name, { now = Date.now } = {}) {
    this.#database = database;
    this.#name = name;
    this.#now = now;
    this.#items = database.read(name, []);
  }

  all() {
    return this.#items;
  }

  find(id) {
    return this.#items.find(item => item.id === id);
  }

  forTrip(tripId) {
    return this.#items.filter(item => item.trip === tripId);
  }

  save(item) {
    const saved = { ...item, at: this.#now() };
    this.#replace([...this.#items.filter(other => other.id !== item.id), saved]);
    return saved;
  }

  /** 有變的才換掉。change 沒有要改就回傳原本的那一筆。 */
  change(change) {
    const items = this.#items.map(item => {
      const next = change(item);
      return next === item ? item : { ...next, at: this.#now() };
    });
    if (items.some((item, index) => item !== this.#items[index])) this.#replace(items);
  }

  remove(id) {
    this.#replace(this.#items.filter(item => item.id !== id));
  }

  /** 整團的資料都不要了。 */
  removeTrip(tripId) {
    this.#replace(this.#items.filter(item => item.trip !== tripId));
  }

  /** 整團的資料換到另一團。 */
  moveTrip(from, to) {
    this.#replace(this.#items.map(item => (item.trip === from ? { ...item, trip: to, at: this.#now() } : item)));
  }

  /** 以前沒有分團的紀錄，都算在這一團。 */
  assignMissingTrip(tripId) {
    if (this.#items.some(item => !item.trip))
      this.#replace(this.#items.map(item => (item.trip ? item : { ...item, trip: tripId })));
  }

  /** 換手機時把紀錄帶回來：這裡沒有的，或是比較新的。 */
  merge(found, tripId) {
    const newer = found.filter(item => {
      const known = item?.id && this.find(item.id);
      return item?.id && (!known || known.at < item.at);
    });
    if (!newer.length) return;
    const ids = new Set(newer.map(item => item.id));
    const adopted = newer.map(item => ({ ...item, trip: item.trip || tripId }));
    this.#replace([...this.#items.filter(item => !ids.has(item.id)), ...adopted]);
  }

  #replace(items) {
    this.#items = items;
    this.#database.write(this.#name, items);
  }
}
