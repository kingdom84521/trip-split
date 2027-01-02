import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { createPhone } from '../support/test-backend.js';

Given('手機上開了「{word}」這一團，已經連接 Google', async function (title) {
  this.phone = createPhone();
  this.api = this.phone.api;
  await this.api.connection.connect();
  this.trip = await this.api.trips.create({ title, currency: { name: '日圓', code: 'JPY' } });
  this.google = this.phone.services.google;
});

const privateFile = world => world.google.active.find(file => file.name.endsWith('我的花費'));
const tabNamed = (world, title) => world.google.active.flatMap(file => file.tabs).find(tab => tab.title === title);
const entryNamed = (world, item) => world.api.expenses.list(world.trip.id).find(entry => entry.item === item);
const sync = world => world.api.sync.sync(world.api.trips.find(world.trip.id));

Given('記了一筆 {string} {int} 日圓', function (item, amount) {
  return this.api.expenses.save({ ...this.api.expenses.draft(this.trip.id), item, amount: String(amount) });
});

When('記了一筆要退稅的 {string} {int} 日圓，在 {string}', function (item, amount, store) {
  return this.api.expenses.save({ ...this.api.expenses.draft(this.trip.id), item, amount: String(amount), refund: true, store });
});

Given('要幫 {string} 買 {string} {int} 日圓', function (who, name, price) {
  this.api.purchases.save({ ...this.api.purchases.draft(this.trip.id, { who }), name, price: String(price) });
});

When('把 {string} 改成 {int} 日圓', function (item, amount) {
  return this.api.expenses.save({ ...entryNamed(this, item).record, amount: String(amount) });
});

When('刪掉 {string}', function (item) {
  return this.api.expenses.remove(entryNamed(this, item).record.id);
});

When('同步 {int} 次', async function (times) {
  for (let i = 0; i < times; i++) assert.equal(await sync(this), true, this.api.sync.error);
});

When('同步不成功', async function () {
  assert.equal(await sync(this), false);
});

When('沒有網路', function () {
  this.phone.services.isOffline = true;
  this.phone.window.navigator.onLine = false;
});

When('網路恢復', function () {
  this.phone.services.isOffline = false;
  this.phone.window.navigator.onLine = true;
});

When('在試算表把 {string} 第 {int} 列的 {string} 改成 {string}', function (title, row, column, text) {
  const tab = tabNamed(this, title);
  tab.put(row, tab.rows[0].indexOf(column), text);
});

When('在試算表填了行程', function (table) {
  const tab = tabNamed(this, '行程');
  table
    .hashes()
    .forEach((row, y) => Object.entries(row).forEach(([name, value]) => tab.put(y + 1, tab.rows[0].indexOf(name), value)));
});

When('換一支新的手機，連接同一個 Google', async function () {
  this.newPhone = createPhone(this.phone.services);
  await this.newPhone.api.connection.connect();
});

When('把 {string} 永久刪除', function (name) {
  const file = this.google.active.find(item => item.name === name);
  this.google.files.delete(file.id);
});

When('刪掉這一團', function () {
  this.api.trips.remove(this.trip.id);
});

When('找朋友一起，{string} 也加入了', async function (name) {
  this.trip = await this.api.trips.invite(this.trip.id);
  const friend = createPhone(this.phone.services);
  await friend.api.trips.join(`https://example.com/?s=${this.trip.id}&k=${this.trip.key}`);
  await friend.api.members.join(this.trip.id, name);
  await this.api.trips.refresh(this.trip.id);
});

Given('手機上開了「{word}」這一團，當地的錢是 {string}', async function (title, money) {
  const [name, code] = money.split(' ');
  this.trip = await this.api.trips.create({ title, currency: { name, code } });
});

Then('這一團用的錢是 {string}', function (names) {
  assert.equal(this.api.trips.context(this.trip.id).money.names.join('、'), names);
});

Then('雲端有 {string} 和 {string} 兩份試算表', function (first, second) {
  assert.deepEqual(this.google.active.map(file => file.name).sort(), [first, second].sort());
});

Then('{string} 的分頁是 {string}', function (name, titles) {
  assert.equal(
    this.google.active
      .find(file => file.name === name)
      .tabs.map(tab => tab.title)
      .join(' '),
    titles
  );
});

Then('{string} 有 {int} 列，{string} 是 {string}', function (title, count, column, value) {
  const rows = tabNamed(this, title).table();
  assert.equal(rows.length, count);
  assert.equal(String(rows[0][column]), value);
});

Then('{string} 是空的', function (title) {
  assert.deepEqual(tabNamed(this, title).table(), []);
});

Then('新手機有「{word}」這一團，記了 {string}', function (title, item) {
  const { api } = this.newPhone;
  const [trip] = api.trips.list();
  assert.equal(trip.title, title);
  assert.deepEqual(
    api.expenses.list(trip.id).map(entry => entry.item),
    [item]
  );
});

Then('新手機要幫 {string} 買 {string}', function (who, name) {
  const { api } = this.newPhone;
  const [trip] = api.trips.list();
  assert.deepEqual(
    api.purchases.items(trip.id).map(item => [item.who, item.name]),
    [[who, name]]
  );
});

Then('{string} 的行程是 {string}', function (date, labels) {
  assert.equal(
    this.api.itinerary
      .steps(this.trip.id, date)
      .map(step => step.label)
      .join('、'),
    labels
  );
});

Then('{string} 有座標', function (label) {
  const step = this.api.itinerary.steps(this.trip.id, '2027-02-23').find(item => item.label === label);
  assert.deepEqual(step.position, { lat: 34.6654, lng: 135.5063 });
});

Then('雲端沒有試算表', function () {
  assert.deepEqual(this.google.active, []);
});

Then('這一團記了 {string}', function (item) {
  assert.ok(entryNamed(this, item));
});

Then('雲端只有 {int} 份私人的試算表', function (count) {
  assert.equal(this.google.active.filter(file => file.name.endsWith('我的花費')).length, count);
  assert.ok(privateFile(this));
});

Given('分了一筆 {string} {int} 日圓', function (item, amount) {
  const { expenses } = this.api;
  return expenses.saveAndShare({
    ...expenses.draft(this.trip.id),
    type: '交通',
    split: true,
    item,
    amount: String(amount)
  });
});

Given('分了一筆 {string} {int} 日圓，我多出 {int} 日圓', async function (item, amount, extra) {
  const { expenses, debts } = this.api;
  const draft = { ...expenses.draft(this.trip.id), type: '餐飲', split: true, flag: true, item, amount: String(amount) };
  await expenses.saveAndShare(draft);
  const [order] = debts.waitingOrders(this.trip.id);
  await debts.claimExtra(this.trip.id, order, { amount: String(extra), currency: '日圓', more: false });
});

/** 跟每分鐘的自動同步一樣，有變才會寫。 */
When('時間到了自動同步', async function () {
  await this.api.sync.syncIfChanged(this.api.trips.find(this.trip.id));
  assert.equal(this.api.sync.error, '');
});

When('我改名叫 {string}', function (name) {
  return this.api.members.rename(this.trip.id, name);
});

Then('新手機可以改名叫 {string}', async function (name) {
  const { trips, members } = this.newPhone.api;
  await members.rename(this.trip.id, name);
  assert.equal(trips.find(this.trip.id).me, name);
});

Then('{string} 的 {string} 我付了 {int}，分擔 {int}', function (title, item, paid, share) {
  const row = tabNamed(this, title)
    .table()
    .find(line => line['買了什麼'] === item);
  assert.deepEqual([Number(row['我付的']), Number(row['我分擔的'])], [paid, share]);
});

Then('新手機上我是 {string}', function (name) {
  assert.equal(this.newPhone.api.trips.find(this.trip.id).me, name);
});

When('從垃圾桶還原全部的試算表', function () {
  this.google.files.forEach(file => Object.assign(file, { trashed: false }));
});

Then('雲端只剩 {string}', function (name) {
  assert.deepEqual(
    this.google.active.map(file => file.name),
    [name]
  );
});

Then('手機上沒有團', function () {
  assert.deepEqual(this.api.trips.list(), []);
});
