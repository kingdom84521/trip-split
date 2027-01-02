import { createTableRequests } from '../../backend/server/src/database/create-tables.js';
import { Group } from '../../backend/server/src/trips/group.js';
import { preparing } from '../../backend/server/src/trips/preparing.js';
import { SheetsGateway } from '../../backend/server/src/google/sheets-gateway.js';
import { Vault } from '../../backend/server/src/google/vault.js';
import { createId } from '../../backend/server/src/ids.js';
import { BankBook } from '../../backend/server/src/ledger/rates/bank-book.js';
import { BankRates } from '../../backend/server/src/ledger/rates/bank-rates.js';
import { DriveGateway } from '../../backend/server/src/google/drive-gateway.js';
import { PlacesGateway } from '../../backend/server/src/google/places-gateway.js';
import { createPushKeys, WebPush } from '../../backend/server/src/push/web-push.js';
import { FakePlaces } from './fake-places.js';
import { FakeSheet, FakeSpreadsheets } from './fake-spreadsheets.js';
import { startOsaka } from './osaka-start.js';

/** 用假的 Google 開一個一起的團，跑的是真的後端。 */
export const BANK_ROWS = [{ date: '2027-02-19', cash_sell: 0.2, spot_sell: 0.198 }];
const FILE = 'sheet-1';
const NOW = Date.parse('2027-02-21T04:00:00Z');
let pushKeys;

class FakeStorage {
  alarm = Infinity;
  data = new Map();
  get = async key => structuredClone(this.data.get(key));
  put = async (key, value) => void this.data.set(key, structuredClone(value));
  delete = async key => this.data.delete(key);
  setAlarm = async time => void Object.assign(this, { alarm: time });
}

export async function openGroup({
  names = ['小明', '小華'],
  bankRows = BANK_ROWS,
  kind = 'new-trip',
  sheets = [],
  currencies
} = {}) {
  const spreadsheets = new FakeSpreadsheets();
  const file = spreadsheets.add(FILE, '測試旅行', sheets);
  const clock = { now: NOW };
  const sent = [];
  const storage = new FakeStorage();
  const answers = { isTrashed: false, push: 201, lookups: 100 };
  const places = new FakePlaces();
  pushKeys ??= await createPushKeys();
  const fetch = async (url, init) => {
    if (spreadsheets.handles(url)) return spreadsheets.handle(url, init);
    if (url.startsWith('https://drive.test/')) return Response.json({ trashed: answers.isTrashed });
    if (places.handles(url)) {
      const { status, json } = places.handle(url, init.body);
      return Response.json(json, { status });
    }
    if (url.includes('finmind')) {
      if (!bankRows) throw new Error('連不上');
      return Response.json({ data: bankRows });
    }
    sent.push({ url, ...init });
    return new Response('', { status: answers.push });
  };
  const book = new BankBook({ fetch, storage: new FakeStorage(), now: () => clock.now });
  const createGroup = () =>
    new Group(storage, {
      signIn: { refresh: async () => ({ accessToken: 'token', seconds: 3600 }) },
      sheets: new SheetsGateway({ fetch, url: 'https://sheets.test' }),
      drive: new DriveGateway({ fetch, url: 'https://drive.test' }),
      vault: new Vault('測試'),
      bank: new BankRates((code, day) => book.rowFor(code, day)),
      push: new WebPush({ fetch, site: 'https://site.test', now: () => clock.now }),
      pushKeys: async () => pushKeys,
      maps: new PlacesGateway({ fetch, key: 'maps' }),
      takeLookups: async count => Math.min(count, answers.lookups),
      createId,
      now: () => clock.now
    });
  let group = createGroup();
  const key = createId();
  const owner = createId();
  const sheet = title => file.sheets.find(each => each.title === title) ?? null;
  const isOsaka = kind === 'osaka-kyoto';
  if (isOsaka) names.forEach((name, i) => sheet('分帳').type(3 + i, 1, name)); // 本來就填在試算表，搬的時候會讀
  const members = isOsaka ? [] : names;
  const prepare = isOsaka ? tabs => createTableRequests({ tabs, firstId: 900, others: [] }) : preparing(currencies);
  const open = () => group.create({ key, owner, sheet: FILE, kind, grant: 'grant', prepare, members });
  const create = () => (isOsaka ? startOsaka(open) : open());
  await create();
  const wait = ms => (clock.now += ms);
  wait(60_000);
  let count = 0;
  const post = (name, ...args) => {
    wait(3_000); // 每次都重新讀，才看得到測試直接在試算表改的
    return group.call(key, name, args);
  };
  /** 有人在試算表改了東西，過一分鐘大家才會看到。 */
  const load = () => {
    wait(60_000);
    return post('webLoad');
  };
  return {
    key,
    owner,
    create,
    file,
    storage,
    spreadsheets,
    places,
    sent,
    answers,
    clock,
    wait,
    post,
    load,
    sheet,
    write: (name, ...args) => post(name, `w${++count}`, ...args),
    /** 時間到了，Cloudflare 會叫它起來。 */
    ring: () => {
      clock.now = Math.max(clock.now, storage.alarm);
      return group.forgetOldPlaces();
    },
    restart: () => (group = createGroup()),
    call: (...args) => group.call(...args),
    spend: details =>
      post('webSaveExpense', `e${++count}`, {
        type: '餐飲',
        pay: '現金',
        date: '2027-02-21',
        currency: '日圓',
        item: '晚餐',
        ...details
      }),
    give: details =>
      post('webSaveRepayment', `r${++count}`, {
        method: '現金',
        date: '2027-02-21',
        currency: '日圓',
        by: details.from,
        ...details
      }),
    ungive: details => post('webUndoRepayment', `v${++count}`, { by: details.from, ...details })
  };
}

export { FakeSheet };
