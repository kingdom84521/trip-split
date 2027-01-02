// 大阪京都那一份試算表。它有自己的格式和公式，搬到新的後端之後要寫在一樣的格子。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FakeSheet, openGroup } from '../support/fake-group.js';

const MING = 'a'.repeat(20);
const HUA = 'b'.repeat(20);
const BANK_DAYS = [
  ['2027/2/19', 0.205, 0.201],
  ['2027/2/20', 0.21, 0.206]
];
const MEMBER_ROWS = 5;

function osakaSheets({ cash = 0.21 } = {}) {
  const sheets = ['消費紀錄', '付款紀錄', '分帳', '計算', '行程', '時刻表'].map(title => new FakeSheet(title, { rowCount: 400 }));
  const [, , settle, bank] = sheets;
  settle.type(1, 17, cash);
  settle.type(2, 17, 0.206);
  BANK_DAYS.forEach(([date, sell, card], i) => bank.type(3 + i, 33, date, '', '', sell, '', card));
  return sheets;
}

const openOsaka = (options = {}) =>
  openGroup({ kind: 'osaka-kyoto', sheets: osakaSheets(options), names: ['甲', '乙', '丙', '丁'], ...options });

const DINNER = { payer: '甲', share: ['甲', '乙'], amount: 3000 };

test('大阪：記一筆消費，寫在原本的格子；拿掉就清乾淨', async () => {
  const g = await openOsaka();
  await g.spend({ ...DINNER, pay: '刷卡', extra: { 乙: { amount: 500, currency: '日圓' } }, stop: '道頓堀' });
  const sheet = g.sheet('消費紀錄');
  const row = Array.from({ length: 20 }, (_, i) => sheet.get(4, i + 1));
  assert.deepEqual(row.slice(0, 7), ['2027-02-21', '晚餐', '餐飲', 3000, '日圓', '刷卡', 0.206]);
  assert.deepEqual(row.slice(9), ['甲', true, true, false, false, false, '', '', 500, '日圓', '', ''].slice(0, 11));
  assert.equal(sheet.get(4, 32), '道頓堀');
  const [spend] = (await g.load()).spends;
  assert.equal(spend.item, '晚餐');
  await g.write('webUndoExpense', {
    ...DINNER,
    type: '餐飲',
    pay: '刷卡',
    date: '2027-02-21',
    currency: '日圓',
    item: '晚餐',
    extra: { 乙: { amount: 500, currency: '日圓' } }
  });
  assert.deepEqual((await g.load()).spends, []);
  assert.deepEqual(new Set(Array.from(sheet.rows[3], cell => cell?.value ?? '')), new Set(['', false]));
});

test('大阪：付現金用台灣銀行最新的現金匯率，自己填了就用自己的', async () => {
  const bank = await openOsaka();
  await bank.spend({ ...DINNER, date: '2027-02-19' });
  assert.equal(bank.sheet('消費紀錄').get(4, 7), 0.205); // 那一天的
  const own = await openOsaka({ cash: 0.25 });
  await own.spend({ ...DINNER, date: '2027-02-19' });
  assert.equal(own.sheet('消費紀錄').get(4, 7), 0.25);
});

/** 搬過來以前就記在看得到的分頁的。 */
function filledSheets() {
  const sheets = osakaSheets();
  const [spent, paid, settle] = sheets;
  spent.type(4, 1, '2027/2/20', '拉麵', '餐飲', 900, '日圓', '刷卡', '', '', '', '甲', true, true, false, true, false);
  spent.type(4, 16, '', '', 100, '日圓');
  spent.type(4, 26, false);
  spent.type(4, 30, '好吃', '看圖', '道頓堀');
  spent.type(6, 1, '2027/2/20', '飯店', '住宿', 3000, '日圓', '現金', 0.21, '', '', '大家認領', true, true, false, false, false);
  spent.type(6, 26, true);
  paid.type(3, 1, '2027/2/20', '飯店', '乙', 1000, '日圓', '現金');
  settle.type(11, 1, '2027/2/20', '乙', '甲', 100, '台幣', 0.21, '', '', '', '', '', '現金', '2027/2/20 拉麵 300 日圓');
  return sheets;
}

/** 每一格看到的內容，右邊的空格不算。 */
const shownOn = sheets =>
  sheets.map(({ title, shownRows }) => [
    title,
    shownRows.map(row => JSON.stringify(row.map(cell => cell?.value ?? '')).replace(/(,?"")+\]$/, ']'))
  ]);

test('大阪：搬過來之後，看得到的分頁每一格都一樣，資料都在看不到的資料表', async () => {
  const before = filledSheets();
  before[2].fill(3, [['甲'], ['乙'], ['丙'], ['丁']]);
  before[0].type(4, 7, 0.206); // 只有沒填的匯率會補上
  const g = await openOsaka({ sheets: filledSheets() });
  const visible = g.file.sheets.filter(({ hidden }) => !hidden);
  assert.deepEqual(shownOn(visible), shownOn(before));
  assert.deepEqual(
    g.file.sheets.filter(({ hidden }) => hidden).map(({ title }) => title),
    ['資料_成員', '資料_消費', '資料_分攤', '資料_付款', '資料_還錢', '資料_結清']
  );
  const { spends, orders, repays } = await g.load();
  assert.deepEqual(
    spends.map(({ row, item, share, extra, stop }) => [row, item, share, extra, stop]),
    [
      [4, '拉麵', ['甲', '乙', '丁'], { 乙: { amount: 100, currency: '日圓' } }, '道頓堀'],
      [6, '飯店', ['甲', '乙'], {}, '']
    ]
  );
  assert.deepEqual([orders.find(({ row }) => row === 6).left, orders.find(({ row }) => row === 6).flag], [2000, true]);
  assert.deepEqual(repays[0].items, [{ date: '2027-02-20', item: '拉麵', amount: 300, currency: '日圓' }]);
});

test('大阪：搬過來之後，新的一筆放在最上面的空格；拿掉就空著，別列不會動', async () => {
  const g = await openOsaka({ sheets: filledSheets() });
  await g.spend({ ...DINNER, item: '門票' });
  const sheet = g.sheet('消費紀錄');
  assert.deepEqual(
    [4, 5, 6].map(row => sheet.get(row, 2)),
    ['拉麵', '門票', '飯店']
  );
  await g.write('webUndoExpense', { ...DINNER, type: '餐飲', pay: '現金', date: '2027-02-21', currency: '日圓', item: '門票' });
  assert.deepEqual(
    [4, 5, 6].map(row => sheet.get(row, 2)),
    ['拉麵', '', '飯店']
  );
});

test('大阪：AI 寫進資料表的，下次打開就放在最上面的空格，勾好誰要分', async () => {
  const g = await openOsaka();
  await g.spend(DINNER);
  const tea = { 日期: '2027/2/21', 項目: '茶', 類別: '餐飲', 金額: 300, 幣別: '日圓', 付款方式: '現金' };
  g.sheet('資料_消費').typeRecord(3, { ...tea, 代號: 101, 誰先付: 2 });
  [2, 3].forEach((member, i) => g.sheet('資料_分攤').typeRecord(4 + i, { 代號: 102 + i, 消費: 101, 成員: member }));
  await g.load();
  const shown = g.sheet('消費紀錄');
  assert.deepEqual(
    [2, 4, 7, 10, 11, 12, 13].map(column => shown.get(5, column)),
    ['茶', 300, 0.21, '乙', false, true, true]
  );
});

test('大阪：誰欠誰是試算表的公式算的，網站只讀結果；還錢寫在分帳下面', async () => {
  const g = await openOsaka();
  g.sheet('分帳').type(3, 8, '乙', '甲', 315, 1500);
  const { debts } = await g.load();
  assert.deepEqual(debts, [{ from: '乙', to: '甲', amounts: { 日圓: 1500, 台幣: 315 } }]);
  await g.give({ from: '乙', to: '甲', amount: 1500 });
  const cells = Array.from({ length: 6 }, (_, i) => g.sheet('分帳').get(11, i + 1));
  assert.deepEqual(cells.slice(0, 5), ['2027-02-21', '乙', '甲', 1500, '日圓']);
  assert.equal((await g.load()).repays.length, 1);
  await g.ungive({ ...(await g.load()).repays[0] });
  assert.equal((await g.load()).repays.length, 0);
});

test('大阪：大家認領的訂單，付款記在付款紀錄', async () => {
  const g = await openOsaka();
  await g.spend({ ...DINNER, item: '飯店', payer: '大家認領', open: true, paid: { amount: 1000, currency: '日圓' }, by: '甲' });
  const [order] = (await g.load()).orders;
  assert.deepEqual(
    order.payments.map(({ name, amount }) => [name, amount]),
    [['甲', 1000]]
  );
  const ref = { row: order.row, item: order.item, date: order.date, amount: order.amount };
  await g.write('webUndoPayment', ref, order.payments[0]);
  assert.deepEqual((await g.load()).orders[0].payments, []);
  await g.write('webClaimPayment', ref, { name: '乙', amount: 3000, currency: '日圓', pay: '現金', date: '2027-02-21' });
  assert.equal(g.sheet('付款紀錄').get(2, 2), '飯店');
});

test('大阪：加入、滿了、改名字連以前的紀錄一起改', async () => {
  const g = await openOsaka();
  const join = (id, details) => g.write('webJoin', { id, ...details });
  const [{ tag }] = (await g.load()).people;
  await join(MING, { tag });
  await join(HUA, { name: '戊' });
  await assert.rejects(() => join('x'.repeat(20), { name: '己' }), new RegExp(`最多 ${MEMBER_ROWS} 個人`));
  await g.spend({ ...DINNER, item: '甲' }); // 項目剛好跟名字一樣，不能跟著改
  await g.spend({ ...DINNER, payer: '乙' });
  await g.spend({ ...DINNER, item: '飯店', open: true, by: '甲', paid: { amount: 100, currency: '日圓' } });
  await g.give({ from: '乙', to: '甲', amount: 50 });
  await g.write('webRename', MING, '阿甲');
  const at = (title, row, column) => g.sheet(title).get(row, column);
  assert.deepEqual(
    [at('消費紀錄', 4, 10), at('消費紀錄', 4, 2), at('消費紀錄', 5, 10), at('付款紀錄', 2, 3), at('付款紀錄', 2, 2)],
    ['阿甲', '甲', '乙', '阿甲', '飯店']
  );
  assert.deepEqual([at('分帳', 3, 1), at('分帳', 11, 2), at('分帳', 11, 3)], ['阿甲', '乙', '阿甲']);
});

test('大阪：行程是一天一個區塊，帶著車站、時刻表和連結', async () => {
  const g = await openOsaka();
  g.sheet('行程').fill(1, [
    ['第1天 (02/22)'],
    ['預估抵達時間點', '地點'],
    ['上午 09:30', '難波飯店', 0, '步行', '', 5],
    ['上午 10:07', '本町 C16 (地鐵站)', 0, '地鐵/捷運', '', 12],
    ['上午 10:19', '大阪港 C11 (地鐵站)', 0, '步行', '', 9],
    ['下午 12:28', '海遊館', 3, '', '', '', '', '', '先買票'],
    ['下午 09:00', '難波飯店（回來）', '逗留至該天結束']
  ]);
  g.sheet('時刻表').fill(2, [["'2027-02-22", '本町 C16', '大阪港 C11', '中央線', '', 12, "'10:07 15|11:02"]]);
  const { plan, rides } = await g.load();
  assert.equal(plan[0].date, '2027-02-22');
  assert.deepEqual(
    plan[0].steps.map(({ time, name, kind, min, to }) => [time, name, kind, min, to]),
    [
      ['09:30', '難波飯店', 'home', 5, undefined],
      ['10:07', '本町 C16', 'via', 12, '大阪港 C11'],
      ['10:19', '大阪港 C11', 'via', 9, undefined],
      ['12:28', '海遊館', 'stop', null, undefined],
      ['21:00', '難波飯店（回來）', 'home', null, undefined]
    ]
  );
  assert.deepEqual(
    rides.map(({ from, to, times }) => [from, to, times]),
    [['本町 C16', '大阪港 C11', '10:07 15|11:02']]
  );
});
