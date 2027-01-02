import { privateKey, publicKey } from './file-keys.js';

const TITLE_SUFFIX = / 我的花費$/;
const SOLO_PREFIX = 'solo-';

const idOfTab = tab => String(tab.about?.id).split(':');

/**
 * 每一團的試算表在哪裡。
 * 私人的一份放我的花費和代購，只有自己看得到。「只有我」的團另外有公開的一份，只放行程，可以分享給別人。
 * 一起的團，公開的是大家共用的那一份（由它自己的 Apps Script 讀寫），這裡只管私人的。
 */
export class TripFiles {
  #drive;
  #sheets;
  #account;
  #library;
  #isListed = false;

  constructor({ drive, sheets, account, library }) {
    this.#drive = drive;
    this.#sheets = sheets;
    this.#account = account;
    this.#library = library;
  }

  get isListed() {
    return this.#isListed;
  }

  /** 可能有試算表被刪掉了，下次重新找。 */
  forgetList() {
    this.#isListed = false;
  }

  /** 找這個網站以前建立過的試算表，並且把這支手機沒有的團帶回來。 */
  async list() {
    const turned = Object.keys(this.#account.get().turned).flatMap(id => [id, publicKey({ id })]);
    const all = (await this.#drive.listTripFiles()).filter(({ key }) => !turned.includes(key)); // 剛變成一起的團，標記還沒換
    const retired = all.filter(file => file.isRetired);
    const current = all.filter(file => !file.isRetired);
    const found = {};
    current.forEach(file => {
      found[file.key] ??= file.id;
    });
    await this.#keepUnlisted(found, retired);
    this.#account.update({ files: found, was: all.map(file => file.was).filter(Boolean) });
    for (const file of retired) await this.#retire(file);
    await this.#restoreSoloTrips();
    const { gone } = this.#account.get();
    for (const file of current.filter(({ join, key }) => join && !gone.includes(key)))
      // 剛拿掉的，試算表還沒丟到垃圾桶
      await this.#library.addShared({ ...file.join, title: file.name.replace(TITLE_SUFFIX, '') });
    await this.#rememberOwner();
    this.#account.update({ on: true, file: undefined });
    this.#isListed = true;
  }

  async create(trip, isPublic) {
    const key = isPublic ? publicKey(trip) : privateKey(trip);
    const id = await this.#drive.createTripFile(isPublic ? trip.title : `${trip.title} 我的花費`, key);
    this.#account.update(account => ({ files: { ...account.files, [key]: id } }));
  }

  /** 拿掉的團，把自己的試算表丟到垃圾桶，30 天內還救得回來。一起的團，大家共用的那一份不會動。 */
  async trashRemoved() {
    const { gone } = this.#account.get();
    for (const key of gone.flatMap(id => [id, publicKey({ id })])) {
      const { files, folders } = this.#account.get();
      if (files[key]) await this.#drive.trash(files[key]);
      if (folders[key]) await this.#drive.trash(folders[key]);
      const { [key]: file, ...otherFiles } = files;
      const { [key]: folder, ...otherFolders } = folders;
      this.#account.update({ files: otherFiles, folders: otherFolders });
    }
    this.#account.update({ gone: [] });
  }

  /** 「只有我」的團變成一起的團：私人的那一份繼續用，把標記換成新的。公開的那一份就是大家共用的，之後由它的 Apps Script 讀寫。 */
  async adoptTurned(key, file, tabs) {
    const { turned } = this.#account.get();
    const old = Object.keys(turned).find(id => turned[id] === key);
    if (!old) return;
    await this.#sheets.renameTabs(
      file,
      tabs.filter(tab => idOfTab(tab)[0] === old),
      part => (part === 'plan' ? null : [key, part].filter(Boolean).join(':'))
    );
    await this.#drive.reassign(file, key, old);
    const { files, folders } = this.#account.get();
    const shared = publicKey({ id: old });
    const group = `${key}:group`;
    if (files[shared]) await this.#drive.reassign(files[shared], group);
    if (folders[old]) await this.#drive.tag(folders[old], { photos: key });
    this.#account.update(account => {
      const { [shared]: file_, ...otherFiles } = account.files;
      const { [old]: folder, ...otherFolders } = account.folders;
      const { [old]: done, ...otherTurned } = account.turned;
      return {
        files: file_ ? { ...otherFiles, [group]: file_ } : otherFiles,
        folders: folder ? { ...otherFolders, [key]: folder } : otherFolders,
        turned: otherTurned
      };
    });
  }

  /** 把一起的團的連結存在私人試算表的標記裡，換手機才帶得回來。 */
  async saveJoin(trip, file) {
    if (trip.solo) return;
    const properties = this.#drive.joinProperties(trip);
    if (!properties) return;
    const text = file + JSON.stringify(properties);
    if (this.#account.get().joins[trip.id] === text) return;
    await this.#drive.tag(file, properties);
    this.#account.update(account => ({ joins: { ...account.joins, [trip.id]: text } }));
  }

  /** 記得但是沒找到的：剛建立的要過幾秒才找得到，丟到垃圾桶的就當作沒有了。 */
  async #keepUnlisted(found, retired) {
    for (const [key, file] of Object.entries(this.#account.get().files)) {
      const isRetired = retired.some(({ id }) => id === file);
      if (!found[key] && !isRetired && !(await this.#drive.isGone(file))) Object.assign(found, { [key]: file });
    }
  }

  /** 「只有我」的團在別支手機開的，也帶過來。 */
  async #restoreSoloTrips() {
    const { files, gone } = this.#account.get();
    const missing = Object.keys(files).filter(
      key => key.startsWith(SOLO_PREFIX) && !key.includes(':') && !gone.includes(key) && !this.#library.has(key)
    );
    for (const key of missing) {
      const main = (await this.#sheets.tabs(files[key])).find(tab => tab.about?.solo);
      if (main) this.#library.addSolo(main.about);
    }
  }

  /** 分頁的分法換新之前的試算表：把紀錄收回手機，之後會寫到新的一份。舊的那一份改名留著，網站不會再碰它。 */
  async #retire(file) {
    const { removed, gone } = this.#account.get();
    const isRemoved = id => removed.includes(id) || gone.includes(id);
    const tabs = (await this.#sheets.read(file.id)).filter(tab => tab.about && tab.rows);
    tabs
      .filter(({ about }) => about.solo && !isRemoved(about.id) && !this.#library.has(about.id))
      .forEach(({ about }) => this.#library.addSolo(about));
    this.#library.adoptBackups(tabs.flatMap(tab => this.#sheets.backupsIn(tab, isRemoved)));
    this.#sheets.forget(file.id);
    await this.#drive.retire(file);
  }

  async #rememberOwner() {
    const { email, name } = this.#account.get();
    if (email && name !== undefined) return;
    try {
      this.#account.update(await this.#drive.owner());
    } catch {
      /* 只是下次少選一次帳號，還有要自己填名字 */
    }
  }
}
