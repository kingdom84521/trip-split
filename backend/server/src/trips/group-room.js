import { DurableObject } from 'cloudflare:workers';
import { answer } from '../answer.js';
import { doorOf } from '../door.js';
import { DriveGateway } from '../google/drive-gateway.js';
import { PlacesGateway } from '../google/places-gateway.js';
import { SheetsGateway } from '../google/sheets-gateway.js';
import { SignIn } from '../google/sign-in.js';
import { Vault } from '../google/vault.js';
import { createId } from '../ids.js';
import { BankRates } from '../ledger/rates/bank-rates.js';
import { WebPush } from '../push/web-push.js';
import { Group } from './group.js';
import { preparing } from './preparing.js';

/** Cloudflare 幫每一團保留的一個房間。裡面的事都交給 Group。 */
export class GroupRoom extends DurableObject {
  #group;

  constructor(ctx, env) {
    super(ctx, env);
    const fetch = globalThis.fetch.bind(globalThis);
    this.#group = new Group(ctx.storage, {
      signIn: new SignIn(env, fetch),
      sheets: new SheetsGateway({ fetch, url: env.SHEETS_URL }),
      drive: new DriveGateway({ fetch, url: env.DRIVE_URL }),
      vault: new Vault(env.GOOGLE_CLIENT_SECRET),
      bank: new BankRates((code, day) => doorOf(env).bankRow(code, day)),
      push: new WebPush({ fetch, site: env.SITE_ORIGIN }),
      pushKeys: () => doorOf(env).pushKeys(),
      maps: new PlacesGateway({ fetch, key: env.MAPS_API_KEY }),
      takeLookups: count => doorOf(env).takeLookups(count),
      createId,
      now: Date.now
    });
  }

  /** Cloudflare 到了設定的時間會叫這一個。 */
  alarm() {
    return this.#group.forgetOldPlaces();
  }

  // 錯誤跨過房間時只剩下訊息，所以先變成資料再傳
  exists() {
    return this.#group.exists();
  }

  create({ currencies, ...details }) {
    return answer(() => this.#group.create({ ...details, prepare: preparing(currencies) }));
  }

  call(key, name, args) {
    return answer(() => this.#group.call(key, name, args));
  }
}
