// 一起的團的後端：用假的 Google 試算表測「新的旅行」的帳本。
import assert from 'node:assert';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { it as test } from 'node:test';
import { HEADERS } from '../../backend/server/src/database/sources/new-trip-layout.js';
import { FakeSheet, openGroup } from '../support/fake-group.js';

const SKILL = new URL('../../frontend/public/skills/expense-split-sheet/SKILL.md', import.meta.url);
const TEMPLATE = new URL('../../frontend/public/templates/new-trip.json', import.meta.url);

const tw = amount => ({ amount, currency: '台幣' }),
  jp = amount => ({ amount, currency: '日圓' });
// 丁多出 5,000 日圓（1,000 元），戊多出 2,500 元
const fakeMixed = async () => {
  const all = [...'甲乙丙丁戊'],
    g = await openGroup({ names: all });
  return await g.spend({
    amount: 32000,
    currency: '台幣',
    payer: '甲',
    share: all,
    extra: { 丁: jp(5000), 戊: tw(2500) },
    item: '飯店'
  });
};
const near = (a, b) => assert(Math.abs(a - b) < 0.01, a + ' 應該是 ' + b);

test('空白試算表會建好六個分頁，重複執行不會再建', async () => {
  const g = await openGroup({ names: [] });
  assert.deepEqual(
    g.file.sheets.filter(s => !s.title.startsWith('資料_')).map(s => s.title),
    ['分帳設定', '分帳消費', '分帳付款', '分帳還錢', '分帳行程', '時刻表', '分帳結果']
  );
  await assert.rejects(() => g.create(), /已經開好了/);
  assert.equal(g.file.sheets.length, 14);
  assert(g.file.sheets.filter(s => s.title.startsWith('資料_')).every(s => s.hidden)); // 資料表大家看不到
  const s = await g.load();
  assert.deepEqual([...s.names], []);
  assert.equal(s.currencies[0].name, '日圓');
  assert.equal(s.rates['現金'], 0.2);
  assert.equal(s.rates['刷卡'], 0.198);
  assert(s.pushKey);
});

test('範本裡有程式會用到的每一個欄位，選單都找得到內容', async () => {
  const t = JSON.parse(fs.readFileSync(TEMPLATE, 'utf8'));
  const names = n => t.sheets.find(s => s.name === n).columns.map(c => c.name);
  Object.entries(HEADERS).forEach(([sheet, columns]) =>
    columns.forEach(c => assert(names(sheet).includes(c), sheet + ' 少了 ' + c))
  );
  t.sheets
    .flatMap(s => s.columns)
    .flatMap(c => [c, ...(c.rows || [])])
    .map(x => x && x.choices)
    .filter(Boolean)
    .forEach(c => assert(typeof c === 'string' ? t.lists[c] : names(c.sheet).includes(c.column), JSON.stringify(c)));
});

test('八個人記帳、部分還錢、還清、取消', async () => {
  const all = [...'甲乙丙丁戊己庚辛'],
    g = await openGroup({ names: all });
  let r = await g.spend({ amount: 8000, payer: '甲', share: all });
  assert.equal(r.each, 1000);
  assert.equal(r.state.debts.length, 7);
  near(r.state.debts[0].amounts['日圓'], 1000);
  near(r.state.debts[0].amounts['台幣'], 200);
  r = await g.give({ from: '乙', to: '甲', amount: 400, by: '乙' });
  assert.equal(r.notice, 'none');
  near(r.state.debts.find(d => d.from === '乙').amounts['日圓'], 600);
  await g.spend({ amount: 1000, currency: '台幣', pay: '刷卡', payer: '乙', share: ['乙', '丙'], item: '門票' });
  const owe = (await g.load()).debts.find(d => d.from === '丙');
  r = await g.give({ from: '丙', to: owe.to, amount: Math.round(owe.amounts['日圓']), method: '銀行轉帳', by: '丙' });
  assert.equal(r.notice, 'none');
  assert(!r.state.debts.some(d => d.from === '丙' && d.to === owe.to));
  const before = JSON.stringify((await g.load()).debts),
    x = { amount: 55.5, currency: '台幣', payer: '', share: ['甲', '丁'], item: '=1+1' };
  await g.spend(x);
  assert.equal(JSON.stringify((await g.load()).debts), before); // 當場結清不影響欠款
  assert.equal(g.sheet('分帳消費').get(4, 2), '=1+1');
  await g.post('webUndoExpense', 'u1', { type: '餐飲', pay: '現金', date: '2027-02-21', ...x });
  assert.equal(g.sheet('分帳消費').lastRow, 3);
});

test('說好多出一點的人先多出，剩下的平分', async () => {
  const all = [...'甲乙丙丁戊'],
    g = await openGroup({ names: all }),
    x = { amount: 32000, currency: '台幣', payer: '甲', share: all, extra: { 丁: tw(3000) }, item: '飯店' };
  const owe = (s, n, c = '台幣') => s.debts.filter(d => d.from === n).reduce((t, d) => t + d.amounts[c], 0);
  let r = await g.spend(x);
  assert.equal(r.each, 5800);
  near(owe(r.state, '丁'), 8800);
  near(owe(r.state, '乙'), 5800);
  near(owe(r.state, '丁', '日圓'), 44000);
  await g.post('webUndoExpense', 'u2', { type: '餐飲', pay: '現金', date: '2027-02-21', ...x });
  assert.equal((await g.load()).debts.length, 0);
  r = await g.spend({ ...x, extra: { 丁: tw(3000), 丙: tw(1000) } });
  assert.equal(r.each, 5600);
  near(owe(r.state, '丙'), 6600);
  near(owe(r.state, '丁'), 8600);
  assert.equal(g.sheet('分帳消費').get(2, g.sheet('分帳消費').column('誰多出多少')), '丙 1000 台幣、丁 3000 台幣');
  r = await g.spend({ ...x, payer: '丁' });
  near(owe(r.state, '乙'), 11400); // 多出的人自己先付
  await assert.rejects(() => g.spend({ ...x, extra: { 丁: tw(32001) } }), /超過總金額/);
  await assert.rejects(() => g.spend({ ...x, share: ['甲', '乙'] }), /名單裡/);
  await assert.rejects(() => g.spend({ ...x, extra: { 丁: 3000 } }), /太舊/);
  await assert.rejects(() => g.spend({ ...x, extra: { 丁: { amount: 1, currency: '披索' } } }), /對不上/);
  r = await fakeMixed();
  assert.equal(r.each, 5700);
  near(owe(r.state, '丁'), 6700);
  near(owe(r.state, '戊'), 8200);
  near(owe(r.state, '乙', '日圓'), 28500);
  await assert.rejects(() => g.spend({ ...x, extra: { 丁: tw(-5) } }), /大於 0/);
});

test('開放訂單：各自認領付款和多出，都好了才分攤', async () => {
  const all = [...'甲乙丙丁戊'],
    g = await openGroup({ names: all });
  const go = g.write;
  const x = { amount: 30000, share: all, item: '飯店', open: true, by: '甲', paid: jp(20000), flag: true };
  let r = await g.spend(x),
    o = r.state.orders[0];
  const ref = { row: o.row, item: o.item, date: o.date, amount: o.amount },
    pay = (name, amount, c = '日圓') => ({ name, amount, currency: c, pay: '現金', date: '2027-02-22' });
  assert(r.open);
  assert.equal(o.left, 10000);
  assert(o.open && o.flag);
  assert.equal(r.state.debts.length, 0);
  assert.equal(o.payer, '大家認領');
  assert(g.sheet('分帳結果').texts.some(v => String(v).includes('飯店（還差 10,000 日圓，多出待認領）')));
  await assert.rejects(() => g.spend(x), /已經有一筆/);
  await assert.rejects(() => go('webClaimPayment', ref, pay('乙', 10010)), /超過還差/);
  r = await go('webClaimPayment', ref, pay('乙', 4000));
  assert.equal(r.state.orders[0].left, 6000);
  r = await go('webClaimPayment', ref, pay('乙', 1200, '台幣'));
  assert.equal(r.state.orders[0].left, 0);
  assert(r.state.orders[0].open);
  assert.equal(r.state.debts.length, 0);
  await assert.rejects(() => go('webClaimPayment', ref, pay('丙', 1)), /付完/);
  await assert.rejects(() => go('webRemoveOrder', ref, '甲'), /別人認領/);
  r = await go('webClaimExtra', ref, { name: '丁', ...jp(3000), more: true });
  assert(r.state.orders[0].open);
  await assert.rejects(() => go('webDropExtra', ref, '乙'), /只有甲/);
  r = await go('webDropExtra', ref, '甲');
  assert(!r.state.orders[0].open);
  // 甲付 20,000、乙付 10,000，丁分擔 8,400，其他人 5,400
  const net = (s, who) => s.debts.reduce((t, d) => t + (d.to === who ? 1 : d.from === who ? -1 : 0) * d.amounts['日圓'], 0);
  near(net(r.state, '甲'), 14600);
  near(net(r.state, '乙'), 4600);
  near(net(r.state, '丁'), -8400);
  near(net(r.state, '戊'), -5400);
  await assert.rejects(() => go('webClaimExtra', ref, { name: '丙', ...jp(1) }), /沒有人要多出/);
  r = await go('webUndoExtra', ref, '丁');
  assert(r.state.orders[0].open);
  assert.equal(r.state.debts.length, 0);
  await go('webDropExtra', ref, '甲');
  o = (await g.load()).orders[0];
  r = await go(
    'webUndoPayment',
    ref,
    o.payments.find(p => p.amount === 4000)
  );
  assert.equal(r.state.orders[0].left, 4000);
  assert.equal(r.state.debts.length, 0);
});

test('開放訂單：自己全付只標記多出、還沒付、拿回來改', async () => {
  const g = await openGroup(),
    both = ['小明', '小華'],
    ref = o => ({ row: o.row, item: o.item, date: o.date, amount: o.amount });
  let r = await g.spend({ amount: 1000, share: both, item: '房間', payer: '小明', flag: true });
  assert(r.open);
  assert.equal(r.state.debts.length, 0);
  assert.equal(r.state.orders[0].left, 0);
  r = await g.post('webClaimExtra', 'a', ref(r.state.orders[0]), { name: '小華', ...jp(200) });
  near(r.state.debts[0].amounts['日圓'], 600);
  r = await g.spend({ amount: 500, share: both, item: '船票', open: true, by: '小明', paid: jp(500) });
  assert(!r.open); // 其實付滿了
  r = await g.spend({ amount: 500, share: both, item: '車票', open: true, by: '小明' });
  assert(r.open);
  assert.equal(r.state.orders[1].left, 500);
  r = await g.post('webClaimPayment', 'b', ref(r.state.orders[1]), {
    name: '小明',
    amount: 100,
    currency: '日圓',
    pay: '刷卡',
    date: '2027-02-21'
  });
  r = await g.post('webRemoveOrder', 'c', ref(r.state.orders[1]), '小明');
  assert.equal(r.state.orders.length, 1);
  assert.equal(g.sheet('分帳付款').lastRow, 1);
  await assert.rejects(
    () => g.spend({ amount: 500, share: both, item: '車票', open: true, by: '小明', paid: jp(510) }),
    /超過總金額/
  );
});

test('每一筆消費都會回傳，還沒分攤的有標記', async () => {
  const g = await openGroup(),
    both = ['小明', '小華'];
  await g.spend({ amount: 100, share: both, item: '水', payer: '小明' });
  await g.spend({ amount: 60, share: ['小華'], item: '茶', payer: '' });
  const s = (await g.spend({ amount: 500, share: both, item: '車票', open: true, by: '小明', paid: jp(100) })).state.spends;
  assert.deepEqual([...s.map(o => o.item + o.open)], ['水false', '茶false', '車票true']);
  assert.equal(s[0].rate, 0.2);
  assert.equal(s[2].payments[0].amount, 100);
});

test('先結特定幾筆：剛好結清、只給一部分、取消', async () => {
  const all = [...'甲乙丙'],
    g = await openGroup({ names: all });
  await g.spend({ amount: 3000, currency: '台幣', payer: '甲', share: all, item: '飯店', date: '2027-01-05' });
  await g.spend({ amount: 1000, payer: '甲', share: all, item: '拉麵、餃子' });
  const s = (await g.spend({ amount: 600, payer: '甲', share: all, item: '計程車' })).state;
  const left = (s, who) =>
    Object.fromEntries(s.owing.filter(l => l.from === who).map(l => [l.item, Math.round(l.left * 100) / 100]));
  const ref = n => s.owing.filter(l => l.from === '乙' && n.includes(l.item)).map(({ row, item, date }) => ({ row, item, date }));
  assert.deepEqual(left(s, '乙'), { 飯店: 1000, '拉麵、餃子': 333.33, 計程車: 200 });
  let r = await g.give({ from: '乙', to: '甲', amount: 533, items: ref(['拉麵、餃子', '計程車']) });
  assert.deepEqual([...r.done], ['拉麵、餃子', '計程車']);
  near(r.amount, 533.3333);
  assert.deepEqual(left(r.state, '乙'), { 飯店: 1000, '拉麵、餃子': 0, 計程車: 0 });
  assert.deepEqual(left(r.state, '丙'), left(s, '丙'));
  near(r.state.debts.find(d => d.from === '乙').amounts['台幣'], 1000);
  await assert.rejects(() => g.give({ from: '乙', to: '甲', amount: 1, items: ref(['計程車']) }), /已經結清/);
  await assert.rejects(() => g.ungive({ ...r.state.repays[0], by: '甲' }), /只有給錢的人/);
  assert.deepEqual(left((await g.ungive(r.state.repays[0])).state, '乙'), left(s, '乙'));
  // 用日圓給一部分：先結清計程車，飯店留著還差的
  r = await g.give({ from: '乙', to: '甲', amount: 2200, items: ref(['計程車']).concat(ref(['飯店'])) });
  assert.deepEqual([...r.done], ['計程車']);
  assert.deepEqual(left(r.state, '乙'), { 飯店: 600, '拉麵、餃子': 333.33, 計程車: 0 });
  // 沒有寫哪一筆，從最舊的開始扣
  r = await g.give({ from: '乙', to: '甲', amount: 500, currency: '台幣' });
  assert.deepEqual(left(r.state, '乙'), { 飯店: 100, '拉麵、餃子': 333.33, 計程車: 0 });
  // 給得比選的多，多的也從總欠款扣
  r = await g.give({ from: '乙', to: '甲', amount: 433, items: ref(['拉麵、餃子']) });
  assert.deepEqual(left(r.state, '乙'), { 飯店: 80.07, '拉麵、餃子': 0, 計程車: 0 });
  await assert.rejects(() => g.give({ from: '丙', to: '甲', amount: 5, by: '甲' }), /只能記自己/);
});

test('每一筆還沒結清的加起來，等於每個人的欠款', async () => {
  for (let k = 0; k < 30; k++) {
    const all = [...'甲乙丙丁戊'],
      g = await openGroup({ names: all }),
      pick = a => a[Math.floor(Math.random() * a.length)],
      some = () =>
        all
          .filter(() => Math.random() < 0.7)
          .concat(all[0])
          .filter((n, i, a) => a.indexOf(n) === i);
    let s;
    for (let i = 0; i < 6; i++)
      s = (
        await g.spend({
          amount: 500 + Math.floor(Math.random() * 9999),
          currency: pick(['日圓', '台幣']),
          payer: pick(all),
          share: some(),
          item: '第' + i,
          date: '2027-02-2' + i
        })
      ).state;
    for (let i = 0; i < 8; i++) {
      const l = pick(s.owing.filter(v => v.left));
      if (!l) break;
      const same = s.owing.filter(v => v.left && v.from === l.from && v.to === l.to),
        c = pick(['日圓', '台幣']);
      s = (
        await g.give({
          from: l.from,
          to: l.to,
          currency: c,
          amount: 1 + Math.floor(Math.random() * 2000),
          items: Math.random() < 0.7 ? same.slice(0, 2) : []
        })
      ).state;
      s.owing.forEach(v => assert(v.left >= 0 && v.left <= v.due + 0.01));
      all.forEach(n => {
        const value = v => (v.currency === '台幣' ? v.left : v.left * v.rate),
          sum = s.owing.filter(v => v.from === n).reduce((t, v) => t + value(v), 0),
          debt = s.debts.filter(d => d.from === n).reduce((t, d) => t + d.amounts['台幣'], 0);
        assert(sum <= debt + 0.6, n + ' 的每一筆加起來 ' + sum + ' 比欠款 ' + debt + ' 多');
      });
    }
  }
});

test('每天的行程，包含車站和時刻表', async () => {
  const g = await openGroup(),
    s = g.sheet('分帳行程'),
    blank = ['', '', '', '', '', '', ''];
  s.fill(2, [
    ['2027/2/22', '10:07', '本町 C16 (地鐵站)', '', '地鐵/捷運', 12, '中央線', '', '', ''],
    ['2027/2/21', '', '瀑布', ...blank],
    ['2027/2/22', '10:19', '大阪港 C11 (地鐵站)', '', '步行', 9, '', '', '', ''],
    ['2027/2/22', '10:28', '海遊館（休息）', 2, '', '', '要先買票', '商場', 'https://a.example', '']
  ]);
  g.sheet('時刻表').fill(2, [['2027/2/22', '本町 C16', '大阪港 C11', '中央線', '', 12, "'10:07 15|11:02", '', '']]);
  assert.equal(g.sheet('時刻表').hidden, true);
  const { plan, rides } = await g.load(),
    [a, b, c] = plan[1].steps;
  assert.deepEqual([...plan.map(d => d.date)], ['2027-02-21', '2027-02-22']);
  assert.deepEqual([a.label, a.name, a.kind, a.to, a.min], ['本町 C16 (地鐵站)', '本町 C16', 'via', '大阪港 C11', 12]);
  assert.deepEqual([b.to, c.stay, c.min, c.rest, c.rain, c.note], [undefined, 2, null, true, '商場', '要先買票']);
  assert.equal(
    JSON.stringify(rides),
    JSON.stringify([
      { date: '2027-02-22', from: '本町 C16', to: '大阪港 C11', line: '中央線', type: '', min: 12, times: '10:07 15|11:02' }
    ])
  );
});

test('原本是只有我的團，沿用裡面的行程分頁', async () => {
  const own = new FakeSheet('行程');
  own.fill(1, [
    [...HEADERS['分帳行程'], '網站代號', '網站備份'],
    ['2027/2/22', '10:28', '海遊館']
  ]);
  const g = await openGroup({ sheets: [own] });
  assert.equal(g.sheet('分帳行程'), null);
  assert.equal((await g.load()).plan[0].steps[0].label, '海遊館');
});

test('消費記在哪一站花的，只有付錢的人可以改', async () => {
  const g = await openGroup(),
    at = { item: '晚餐', date: '2027-02-21', amount: 1000 },
    stop = async () => (await g.load()).spends[0].stop;
  await g.spend({ amount: 1000, payer: '小明', share: ['小明', '小華'], stop: '瀑布' });
  assert.equal(await stop(), '瀑布');
  await assert.rejects(() => g.post('webSetStop', 's1', at, '商場', '小華'), /只有付錢的人/);
  await g.post('webSetStop', 's2', at, '商場', '小明');
  assert.equal(await stop(), '商場');
  await g.post('webSetStop', 's3', at, '', '小明');
  assert.equal(await stop(), '');
});

test('同一筆送兩次只記一次', async () => {
  const g = await openGroup(),
    x = {
      amount: 100,
      payer: '小明',
      share: ['小明', '小華'],
      type: '餐飲',
      pay: '現金',
      date: '2027-02-21',
      currency: '日圓',
      item: '水'
    };
  await g.post('webSaveExpense', 'same', x);
  await g.post('webSaveExpense', 'same', x);
  assert.equal(g.sheet('分帳消費').lastRow, 2);
});

test('隨機記帳：照結果還完，兩種幣別都歸零', async () => {
  for (let k = 0; k < 40; k++) {
    const all = [...'甲乙丙丁戊己庚'].slice(0, 2 + (k % 6)),
      g = await openGroup({ names: all }),
      pick = a => a[Math.floor(Math.random() * a.length)];
    for (let i = 0; i < 6; i++)
      await g.spend({
        amount: 1 + Math.floor(Math.random() * 9999),
        currency: pick(['日圓', '台幣']),
        pay: pick(['現金', '刷卡']),
        payer: pick(all),
        share: all
          .filter(() => Math.random() < 0.6)
          .concat(all[0])
          .filter((n, i, a) => a.indexOf(n) === i)
      });
    for (let i = 0; i < 20; i++) {
      const d = (await g.load()).debts[0];
      if (!d) break;
      const c = pick(['日圓', '台幣'].filter(n => d.amounts[n] > 0));
      await g.give({ from: d.from, to: d.to, currency: c, amount: d.amounts[c] });
    }
    assert.equal((await g.load()).debts.length, 0);
  }
});

test('欄位換順序、多加欄位也找得到；改掉名稱會說清楚', async () => {
  const g = await openGroup(),
    s = g.sheet('分帳消費');
  s.rows[0].reverse();
  s.type(1, s.rows[0].length + 1, '我自己加的');
  near((await g.spend({ amount: 200, payer: '小明', share: ['小明', '小華'] })).state.debts[0].amounts['日圓'], 100);
  s.type(1, s.column('金額'), '多少錢');
  await assert.rejects(() => g.spend({ amount: 200, payer: '小明', share: ['小明'] }), /找不到「金額」/);
});

test('查不到匯率的先記著，查得到就補上；還沒補的會寫在結果', async () => {
  const g = await openGroup(),
    setting = g.sheet('分帳設定');
  setting.type(4, 5, '自己填');
  await g.spend({ amount: 1000, payer: '小明', share: ['小明', '小華'] });
  assert.deepEqual((await g.load()).debts, []);
  assert(g.sheet('分帳結果').texts.some(v => String(v).includes('分帳消費 第 2 列')));
  setting.type(5, 5, 0.21);
  near((await g.load()).debts[0].amounts['台幣'], 105);
  assert.equal(g.sheet('分帳消費').get(2, 7), 0.21);
});

test('看得到的分頁一列一筆，跟記的順序一樣；拿掉一筆，下面的往上移，備註跟著走', async () => {
  const g = await openGroup(),
    sheet = g.sheet('分帳消費'),
    items = () => [2, 3, 4].map(row => [sheet.get(row, 2), sheet.get(row, 14)]);
  for (const item of ['水', '茶', '飯']) await g.spend({ amount: 100, payer: '小明', share: ['小明', '小華'], item });
  sheet.type(3, 14, '無糖');
  const [water] = (await g.load()).spends;
  await g.write('webUndoExpense', water);
  assert.deepEqual(items(), [
    ['茶', '無糖'],
    ['飯', ''],
    ['', '']
  ]);
  await g.spend({ amount: 100, payer: '', share: ['小華'], item: '糖' });
  assert.deepEqual(items()[2], ['糖', '']);
  assert.deepEqual(
    [9, 10, 12].map(column => sheet.get(4, column)),
    ['當場結清', '小華', false]
  );
  assert.deepEqual(
    (await g.load()).spends.map(({ row, item }) => [row, item]),
    [
      [2, '茶'],
      [3, '飯'],
      [4, '糖']
    ]
  );
});

const TEA = { 日期: '2027/2/21', 類別: '餐飲', 金額: 300, 幣別: '日圓', 付款方式: '現金' };

test('AI 把消費寫進資料表，下次打開就會排到看得到的分頁、補匯率、算進分帳', async () => {
  const g = await openGroup();
  await g.spend({ amount: 1000, payer: '小明', share: ['小明', '小華'] });
  g.sheet('資料_消費').typeRecord(3, { ...TEA, 代號: 2, 項目: '茶', 誰先付: 2, 哪一站: '瀑布' });
  g.sheet('資料_消費').typeRecord(4, { ...TEA, 代號: 3, 項目: '車票', 怎麼結: '大家認領' });
  [
    [3, 2, 1],
    [4, 2, 2],
    [5, 3, 1],
    [6, 3, 2]
  ].forEach(([id, expense, member]) => g.sheet('資料_分攤').typeRecord(id + 1, { 代號: id, 消費: expense, 成員: member }));
  g.sheet('資料_分攤').typeRecord(5, { 多出: 50, 多出的幣別: '日圓' });
  g.sheet('資料_付款').typeRecord(2, { ...TEA, 代號: 1, 消費: 3, 誰付: 1, 金額: 100 });
  const { spends, orders } = await g.load();
  assert.deepEqual(
    spends.map(({ row, item, payer, rate, extra }) => [row, item, payer, rate, extra]),
    [
      [2, '晚餐', '小明', 0.2, {}],
      [3, '茶', '小華', 0.2, { 小華: { amount: 50, currency: '日圓' } }],
      [4, '車票', '大家認領', 0.2, {}]
    ]
  );
  assert.equal(orders.find(({ item }) => item === '車票').left, 200);
  const shown = g.sheet('分帳消費');
  assert.deepEqual(
    [2, 9, 10, 11, 13].map(column => shown.get(3, column)),
    ['茶', '小華', '小明、小華', '小華 50 日圓', '瀑布']
  );
  assert.deepEqual([g.sheet('分帳付款').get(2, 2), g.sheet('資料_消費').get(3, 2)], ['車票', 3]);
});

test('AI 寫的不完整就先不算，會寫在結果；中間空一列也不會寫錯地方', async () => {
  const g = await openGroup();
  g.sheet('資料_消費').typeRecord(3, { ...TEA, 代號: 1, 項目: '沒有人分', 誰先付: 1 });
  g.sheet('資料_消費').typeRecord(4, { ...TEA, 代號: 2, 項目: '沒有這個人', 誰先付: 9 });
  g.sheet('資料_分攤').typeRecord(2, { 代號: 1, 消費: 2, 成員: 1 });
  assert.deepEqual((await g.load()).spends, []);
  assert(g.sheet('分帳結果').texts.some(text => text.includes('資料_消費 代號 1、資料_消費 代號 2')));
  await g.spend({ amount: 100, payer: '小明', share: ['小明', '小華'], item: '水' });
  const table = g.sheet('資料_消費');
  assert.deepEqual(
    [2, 3, 4, 5].map(row => table.get(row, table.column('項目'))),
    ['', '沒有人分', '沒有這個人', '水']
  );
  const [water] = (await g.load()).spends;
  await g.write('webSetStop', water, '瀑布', '小明');
  await g.write('webUndoExpense', water);
  assert.deepEqual([(await g.load()).spends, table.lastRow], [[], 4]);
});

test('給 AI 的說明寫的資料表和欄位，跟程式用的一樣', async () => {
  const g = await openGroup();
  const guide = fs.readFileSync(SKILL, 'utf8');
  const tables = [...guide.matchAll(/^\| (資料_\S+) \| (代號, .+) \|$/gm)];
  assert.deepEqual(
    tables.map(([, title]) => title),
    ['資料_消費', '資料_分攤', '資料_付款', '資料_還錢']
  );
  tables.forEach(([, title, columns]) =>
    columns.split(', ').forEach(header => assert(g.sheet(title).column(header), `${title} 沒有 ${header}`))
  );
  const mentioned = new Set([...guide.matchAll(/「(資料_[^」 ]+)」/g)].map(([, title]) => title));
  mentioned.forEach(title => assert(g.sheet(title), title));
});

test('AI 寫的付款和還錢也會排進去；亂寫的不算，也不會弄壞原本的帳', async () => {
  const g = await openGroup();
  await g.spend({ amount: 900, open: true, by: '小明', share: ['小明', '小華'], item: '車票' });
  g.sheet('資料_付款').typeRecord(2, { ...TEA, 代號: 101, 消費: 1, 誰付: 2 });
  g.sheet('資料_付款').typeRecord(3, { ...TEA, 代號: 102, 消費: 77, 誰付: 2 });
  const back = { 日期: '2027/2/21', 幣別: '台幣', 金額: 20, 怎麼給: '現金' };
  g.sheet('資料_還錢').typeRecord(2, { ...back, 代號: 101, 誰給: 2, 給誰: 1 });
  g.sheet('資料_還錢').typeRecord(3, { ...back, 代號: 102, 誰給: 2, 給誰: 2 });
  const { orders, repays } = await g.load();
  assert.equal(orders[0].left, 600);
  assert.deepEqual([repays.length, g.sheet('分帳還錢').get(2, 2)], [1, '小華']);

  const before = JSON.stringify((await g.load()).debts);
  const tables = ['資料_消費', '資料_分攤', '資料_付款', '資料_還錢', '資料_結清'];
  const junk = ['代號是文字', 1, 101, 501, 502, -3, 1.5];
  tables.forEach(title =>
    junk.forEach((id, i) => {
      const sheet = g.sheet(title);
      const headers = Array.from({ length: sheet.rows[0].length }, (_, at) => sheet.get(1, at + 1));
      const contents = headers.map((header, at) => [header, ['', '看不懂', 999, -1][(i + at) % 4]]);
      g.sheet(title).typeRecord(10 + i, { ...Object.fromEntries(contents), 代號: id, 列: '' });
    })
  );
  assert.equal(JSON.stringify((await g.load()).debts), before);
  await g.spend({ amount: 100, payer: '小明', share: ['小明', '小華'], item: '水' });
  assert.deepEqual(
    (await g.load()).spends.map(({ item }) => item),
    ['車票', '水']
  );
});

test('試算表丟到垃圾桶就不能再記，一分鐘內會發現；還原之後馬上可以用', async () => {
  const g = await openGroup();
  const dinner = { amount: 1000, payer: '小明', share: ['小明', '小華'] };
  g.answers.isTrashed = true;
  const isGone = ({ message, status }) => status === 410 && message.includes('被刪掉了');
  await assert.rejects(() => g.load(), isGone);
  await assert.rejects(() => g.spend(dinner), isGone);
  assert.deepEqual(g.sheet('資料_消費').get(2, 1), '');
  g.answers.isTrashed = false;
  await g.spend(dinner);
  assert.equal((await g.load()).spends.length, 1);
});

test('國內旅行只有一種錢；銀行連不上時改用 Google 財經；自己填匯率', async () => {
  const g = await openGroup({ bankRows: null });
  assert.equal((await g.load()).rateNames['現金'], 'Google 財經');
  g.sheet('分帳設定').type(4, 5, '自己填');
  g.sheet('分帳設定').type(5, 5, 0.21);
  g.sheet('分帳設定').type(6, 5, 0.22);
  assert.equal((await g.load()).rates['刷卡'], 0.22);
  g.sheet('分帳設定').type(2, 5, '台幣（TWD）');
  const s = (await g.spend({ amount: 100, currency: '台幣', payer: '小明', share: ['小明', '小華'] })).state;
  assert.equal(s.currencies.length, 1);
  assert.deepEqual({ ...s.debts[0].amounts }, { 台幣: 50 });
});

test('沒有即期匯率的幣別，刷卡改用現金匯率', async () => {
  const g = await openGroup({ bankRows: [{ date: '2027-02-19', cash_sell: 8.4, spot_sell: 0 }] });
  g.sheet('分帳設定').type(2, 5, '馬來幣（MYR）');
  const s = await g.load();
  assert.equal(s.rates['刷卡'], 8.4);
  assert.equal(s.currencies[0].digits, 2);
});

test('沒有通行碼、金額不對、名字不對都會被擋', async () => {
  const g = await openGroup();
  await assert.rejects(() => g.call('x', 'webLoad'), /網址不能用/);
  await assert.rejects(() => g.spend({ amount: -5, payer: '小明', share: ['小明'] }), /大於 0/);
  await assert.rejects(() => g.spend({ amount: 5, payer: '別人', share: ['小明'] }), /對不上/);
});

test('允許通知的人會收到通知', async () => {
  const g = await openGroup(),
    e = crypto.createECDH('prime256v1');
  e.generateKeys();
  await g.post('webSavePhone', '小明', {
    endpoint: 'https://fcm.googleapis.com/fcm/send/x',
    keys: { p256dh: e.getPublicKey('base64url'), auth: crypto.randomBytes(16).toString('base64url') }
  });
  assert.equal((await g.give({ from: '小華', to: '小明', amount: 100, by: '小華' })).notice, 'sent');
  assert(g.sent.some(({ url }) => url === 'https://fcm.googleapis.com/fcm/send/x'));
});
