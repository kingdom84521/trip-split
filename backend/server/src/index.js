import { answer } from './answer.js';
import { doorOf } from './door.js';
import { RequestError } from './errors.js';
import { Grants } from './google/grants.js';
import { SignIn } from './google/sign-in.js';
import { PlacesGateway } from './google/places-gateway.js';
import { Vault } from './google/vault.js';
import { createId } from './ids.js';
import { Places } from './places/places.js';
import { placeQuery } from './places/place-query.js';
export { Door } from './door.js';
export { GroupRoom } from './trips/group-room.js';

const MAX_TEXT = 4000;
const MAX_PLACES = 40;
const INCOMPLETE = '網站的版本太舊了，請重新整理。';

const roomOf = (env, id) => env.GROUPS.get(env.GROUPS.idFromName(id));

const text = (value, problem = INCOMPLETE) => {
  const clean = String(value ?? '').trim();
  if (!clean || clean.length > MAX_TEXT) throw new RequestError(problem);
  return clean;
};

const grantsOf = env =>
  new Grants({
    signIn: new SignIn(env, globalThis.fetch.bind(globalThis)),
    vault: new Vault(env.GOOGLE_CLIENT_SECRET)
  });

/** 房間回的是 { value } 或 { error, status }。 */
function unwrap({ value, error, status }) {
  if (error) throw new RequestError(error, status);
  return value;
}

const ROUTES = {
  'POST /seats': (env, { id, using = '', isInside }) => doorOf(env).take(text(id), { using, isInside: isInside === true }),

  'POST /google/connect': (env, { code, redirect }) => grantsOf(env).connect(text(code), redirect),

  'POST /google/token': (env, { grant }) => grantsOf(env).renew(text(grant)),

  /**
   * 「只有我」的團的地點。find 是只要確定找得到的，locate 是今天要用座標的，都是 [{ map, label }]。
   * 照順序回傳 { position }、找不到的 { isMissing: true }、
   * 找得到但是還沒有座標的 { isFound: true }，或是還沒問到的 {}。手機自己留著。
   */
  async 'POST /places'(env, { grant, find = [], locate = [] }) {
    await grantsOf(env).open(text(grant)); // 有連接過 Google 的人才能問
    const places = new Places({
      gateway: new PlacesGateway({ fetch: globalThis.fetch.bind(globalThis), key: env.MAPS_API_KEY }),
      budget: count => doorOf(env).takeLookups(count),
      now: Date.now
    });
    const queryOf = ({ map, label }) => placeQuery(String(map ?? ''), text(label));
    const [found, located] = [find, locate].map(list => list.slice(0, MAX_PLACES).map(queryOf));
    await places.find(found);
    await places.locate(located);
    return { find: found.map(query => places.describe(query)), locate: located.map(query => places.describe(query)) };
  },

  /** 「只有我」的團變成一起的團。sheet 是開團的人自己的試算表。 */
  async 'POST /groups'(env, { grant, sheet, currencies }) {
    const [id, key, owner] = [createId(), createId(), createId()];
    const details = {
      key,
      owner,
      sheet: text(sheet),
      kind: 'new-trip',
      currencies,
      grant: await grantsOf(env).open(text(grant))
    };
    unwrap(await roomOf(env, id).create(details));
    return { id, key, owner };
  }
};

const GROUP_PATH = /^\/groups\/([\w-]{16,220})$/;

async function run(request, env) {
  const { pathname } = new URL(request.url);
  const route = ROUTES[`${request.method} ${pathname}`];
  if (route) return route(env, await request.json());
  const [, id] = GROUP_PATH.exec(pathname) || [];
  if (id && request.method === 'GET') return { isHere: await roomOf(env, id).exists() };
  if (!id || request.method !== 'POST') throw new RequestError('沒有這個功能。', 404);
  const { key, name, args } = await request.json();
  return unwrap(await roomOf(env, id).call(key, name, args));
}

export default {
  async fetch(request, env) {
    const { status = 200, ...body } = await answer(() => run(request, env));
    return Response.json(body, { status, headers: { 'Access-Control-Allow-Origin': env.SITE_ORIGIN } });
  }
};
