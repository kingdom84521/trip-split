import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import jsQR from 'jsqr';
import { control, settle } from './app.steps.js';

const shareUrl = world => `https://example.com/?s=${world.group.id}&k=${world.group.key}`;

When('貼上分享的網址', async function () {
  await control(this.app, '或是貼上網址').fill(shareUrl(this));
  await settle(this.app);
});

Given('同步到我的試算表', async function () {
  assert.equal(await this.draft.api.sync.sync(this.trip), true);
});

Given('我不是 contributor', function () {
  this.services.commits = [{ commit: { author: { email: 'someone@example.com' }, message: 'x' } }];
});

Given('我連接過 Google', async function () {
  await this.draft.api.connection.connect();
});

/** 真的把畫面上的 QR code 拍下來讀一次。 */
async function readCode(app) {
  const { data, width, height } = await app.evaluate(async () => {
    const svg = document.querySelector('.qr svg').cloneNode(true);
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    svg.setAttribute('width', 600);
    svg.setAttribute('height', 600);
    const image = new Image();
    image.src = `data:image/svg+xml,${encodeURIComponent(svg.outerHTML)}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 600, height: 600 });
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, 600, 600);
    pen.drawImage(image, 0, 0);
    return { data: [...pen.getImageData(0, 0, 600, 600).data], width: 600, height: 600 };
  });
  return jsQR(Uint8ClampedArray.from(data), width, height).data;
}

/** 自己開的團，代號是後端給的，記在手機裡。 */
const openedTrip = app =>
  app.evaluate(() => JSON.parse(localStorage.split_trips).find(trip => location.search.includes(trip.id)));

Then('畫面上的 QR code 是加入這一團的網址', async function () {
  await this.app.locator('.qr svg').waitFor();
  const params = new URL(await readCode(this.app)).searchParams;
  const { id, key } = this.group ?? (await openedTrip(this.app));
  assert.deepEqual([params.get('s'), params.get('k')], [id, key]);
  assert.deepEqual([params.has('me'), params.has('p')], [false, false]);
});

When('用{word}掃那個 QR code', async function (phone) {
  const address = await readCode(this.app);
  await this.usePhone(phone);
  await this.app.goto(address);
  await this.app.locator('header').first().waitFor();
  await settle(this.app);
});

const SCRIPT_ID = 'AKfycb'.padEnd(72, 'x');

Given('「大阪」還在用沒有更新的 Apps Script，有 {string}', function (names) {
  this.group = this.services.openOldLedger(SCRIPT_ID, names.split(' '));
  this.services.isLegacyLedger = true;
});

Then('試算表的名單是 {string}', async function (names) {
  assert.equal((await this.group.ledger.post('webLoad')).names.join(' '), names);
});

Then('圓餅圖是 {string}', async function (label) {
  assert.equal(await this.app.locator('.pie svg').getAttribute('aria-label'), label);
});
