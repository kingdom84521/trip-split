import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { test } from 'node:test';
import { createPushKeys, WebPush } from '../../backend/server/src/push/web-push.js';
import { openGroup } from '../support/fake-group.js';

const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/x';
const hkdf = (secret, salt, info, length) => Buffer.from(crypto.hkdfSync('sha256', secret, salt, info, length));
const info = (name, ...rest) => Buffer.concat([Buffer.from(`${name}\0`), ...rest]);

/** 一支手機，會照標準把收到的通知解開。 */
class Phone {
  #pair = crypto.createECDH('prime256v1');
  #auth = crypto.randomBytes(16);

  constructor(endpoint = ENDPOINT) {
    this.#pair.generateKeys();
    this.subscription = {
      endpoint,
      keys: { p256dh: this.#pair.getPublicKey('base64url'), auth: this.#auth.toString('base64url') }
    };
  }

  read(body) {
    const message = Buffer.from(body);
    const salt = message.subarray(0, 16);
    const sender = message.subarray(21, 21 + message[20]);
    const sealed = message.subarray(21 + message[20]);
    const both = info('WebPush: info', this.#pair.getPublicKey(), sender);
    const secret = hkdf(this.#pair.computeSecret(sender), this.#auth, both, 32);
    const opener = crypto.createDecipheriv(
      'aes-128-gcm',
      hkdf(secret, salt, info('Content-Encoding: aes128gcm'), 16),
      hkdf(secret, salt, info('Content-Encoding: nonce'), 12)
    );
    opener.setAuthTag(sealed.subarray(-16));
    const text = Buffer.concat([opener.update(sealed.subarray(0, -16)), opener.final()]);
    return JSON.parse(text.subarray(0, text.lastIndexOf(2)).toString());
  }
}

const give = g => g.give({ from: '小華', to: '小明', amount: 100 });

test('通知只有那支手機解得開，也證明得了是我們送的', async () => {
  const keys = await createPushKeys();
  const phone = new Phone();
  const sent = [];
  const fetch = async (url, init) => (sent.push({ url, ...init }), new Response('', { status: 201 }));
  const push = new WebPush({ fetch, site: 'https://site.test', now: () => 1_800_000_000_000 });
  const { endpoint, keys: phoneKeys } = phone.subscription;
  assert.equal(await push.send({ endpoint, ...phoneKeys }, { title: '標題', body: '內容' }, keys), 201);
  assert.deepEqual(phone.read(sent[0].body), { title: '標題', body: '內容' });
  const [, unsigned, signature, key] = /^vapid t=(.+)\.([^.]+), k=(.+)$/.exec(sent[0].headers.Authorization);
  const claims = JSON.parse(Buffer.from(unsigned.split('.')[1], 'base64url'));
  assert.equal(claims.aud, 'https://fcm.googleapis.com');
  assert.equal(key, keys.public);
  const { kty, crv, x, y } = keys.private;
  const publicKey = crypto.createPublicKey({ key: { kty, crv, x, y }, format: 'jwk' });
  const proof = { key: publicKey, dsaEncoding: 'ieee-p1363' };
  assert(crypto.verify('sha256', Buffer.from(unsigned), proof, Buffer.from(signature, 'base64url')));
});

test('有人給錢，收錢的人每一支手機都會收到，寫著還剩多少', async () => {
  const g = await openGroup();
  const phones = [new Phone(`${ENDPOINT}1`), new Phone(`${ENDPOINT}2`)];
  for (const { subscription } of phones) await g.post('webSavePhone', '小明', subscription);
  await g.spend({ amount: 1000, payer: '小明', share: ['小明', '小華'] });
  assert.equal((await give(g)).notice, 'sent');
  assert.equal(g.sent.length, 2);
  phones.forEach(phone => {
    const { body } = g.sent.find(({ url }) => url === phone.subscription.endpoint); // 同時送的，先後不一定
    const notice = phone.read(body);
    assert.equal(notice.title, '小華給了你 100 日圓');
    assert.match(notice.body, /還要給你 400 日圓/);
  });
});

test('改了名字還是收得到；後端重新啟動也記得', async () => {
  const g = await openGroup();
  const ming = 'm'.repeat(20);
  await g.post('webSavePhone', '小明', new Phone().subscription);
  await g.write('webJoin', { id: ming, tag: (await g.load()).people[0].tag });
  await g.write('webRename', ming, '阿明');
  g.restart();
  assert.equal((await g.give({ from: '小華', to: '阿明', amount: 100 })).notice, 'sent');
});

test('手機關掉通知之後就不再送；沒有允許過的會說', async () => {
  const g = await openGroup();
  assert.equal((await give(g)).notice, 'none');
  await g.post('webSavePhone', '小明', new Phone().subscription);
  g.answers.push = 410;
  assert.equal((await give(g)).notice, 'failed');
  assert.equal((await give(g)).notice, 'none');
});

test('帳沒有存成功，就不會送通知', async () => {
  const g = await openGroup();
  await g.post('webSavePhone', '小明', new Phone().subscription);
  g.spreadsheets.breakNextWrite = 'before';
  await assert.rejects(give(g));
  assert.equal(g.sent.length, 0);
});

test('不是瀏覽器廠商的網址不會收下來', async () => {
  const g = await openGroup();
  await assert.rejects(() => g.post('webSavePhone', '小明', new Phone('https://evil.test/x').subscription), /還沒有支援/);
});
