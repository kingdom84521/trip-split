import './cloudflare-stub.js';

const { default: worker, Door, GroupRoom } = await import('../../backend/server/src/index.js');

export const SERVER_URL = 'https://trip-money-helper.kingdomhwang.workers.dev';
const TOKEN_URL = 'https://oauth2.test/token';
const TOKEN_SECONDS = 36_000;
const REVOKED = { status: 400, json: { error: 'invalid_grant' } };

class FakeStorage {
  data = new Map();
  get = async key => structuredClone(this.data.get(key));
  put = async (key, value) => void this.data.set(key, structuredClone(value));
  delete = async key => this.data.delete(key);
  setAlarm = async time => void Object.assign(this, { alarm: time });
}

/** Cloudflare 幫每個名字保留一個物件，重新啟動之後存過的東西還在。 */
class FakeNamespace {
  #rooms = new Map();
  #storages = new Map();
  #create;

  constructor(create) {
    this.#create = create;
  }

  idFromName = name => name;

  get = name => {
    if (!this.#storages.has(name)) this.#storages.set(name, new FakeStorage());
    if (!this.#rooms.has(name)) {
      const ctx = { storage: this.#storages.get(name), blockConcurrencyWhile: work => work() };
      this.#rooms.set(name, this.#create(ctx));
    }
    return this.#rooms.get(name);
  };

  restart(name) {
    this.#rooms.delete(name);
  }

  storageOf(name) {
    return this.#storages.get(name)?.data;
  }
}

/** 真的後端程式，只有 Google、台灣銀行和 Cloudflare 是假的。outside 是 Worker 連到外面時的回答。 */
export class FakeWorker {
  isRevoked = false;
  connects = 0;
  renewals = 0;
  #env;
  #outside;

  constructor({ outside, limits }) {
    this.#outside = outside;
    globalThis.fetch = this.#fetch; // Worker 連到外面只有這一條路
    this.#env = {
      ...limits,
      SITE_ORIGIN: 'https://site.test',
      GOOGLE_CLIENT_ID: 'id',
      GOOGLE_CLIENT_SECRET: 'secret',
      TOKEN_URL,
      MAPS_API_KEY: 'maps',
      DRIVE_URL: 'https://www.googleapis.com/drive/v3/files',
      SHEETS_URL: 'https://sheets.googleapis.com/v4/spreadsheets',
      GROUPS: new FakeNamespace(ctx => new GroupRoom(ctx, this.#env)),
      DOOR: new FakeNamespace(ctx => new Door(ctx, this.#env))
    };
  }

  get groups() {
    return this.#env.GROUPS;
  }

  get door() {
    return this.#env.DOOR.get('door');
  }

  async handle(url, method, body) {
    const response = await worker.fetch(new Request(url, { method, body: method === 'GET' ? undefined : body }), this.#env);
    return { status: response.status, json: await response.json() };
  }

  #fetch = async (url, { method = 'GET', body } = {}) => {
    const { status, json } =
      url === TOKEN_URL ? this.#token(Object.fromEntries(body)) : await this.#outside(String(url), method, body);
    return Response.json(json, { status });
  };

  #token({ grant_type: type }) {
    if (type === 'authorization_code') this.connects++;
    else this.renewals++;
    if (this.isRevoked && type === 'refresh_token') return REVOKED;
    return { status: 200, json: { access_token: 'token', refresh_token: 'forever', expires_in: TOKEN_SECONDS } };
  }
}
