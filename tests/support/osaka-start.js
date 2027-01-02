import { RequestError } from '../../backend/server/src/errors.js';
import { Expense, Member, Payment, Repayment, Settlement, Share } from '../../backend/server/src/models/records.js';
import { readDay } from '../../backend/server/src/sheets/day.js';
import { EXPENSE, MEMBER_COUNT, PAID, REPAY, SETTLE } from '../../backend/server/src/database/sources/osaka-layout.js';
import { readItems } from '../../backend/server/src/ledger/settled-items.js';
import { EVERYONE, NOBODY } from '../../backend/server/src/ledger/terms.js';
import { KINDS } from '../../backend/server/src/trips/kinds.js';

const isNumber = value => typeof value === 'number';

/** 大阪京都那一份原本直接記在看得到的分頁。搬過來的時候一筆一筆存進資料表，位置不變。 */
class OsakaImport {
  #workbook;
  #em;
  #createId;
  #members = [];

  constructor({ workbook, em, createId }) {
    this.#workbook = workbook;
    this.#em = em;
    this.#createId = createId;
  }

  run() {
    this.#members = Array.from({ length: MEMBER_COUNT }, (_, slot) => this.#importMember(SETTLE.FIRST_ROW + slot));
    const expenses = this.#rows(EXPENSE).map(row => this.#importExpense(row));
    this.#rows(PAID).forEach(row => this.#importPayment(row, expenses));
    this.#rows(REPAY).forEach(row => this.#importRepayment(row));
  }

  #at(area, row, column) {
    return this.#workbook.sheet(area.TAB).value(row, column);
  }

  #rows(area) {
    const { rowCount } = this.#workbook.sheet(area.TAB);
    return Array.from({ length: rowCount - area.FIRST_ROW + 1 }, (_, i) => area.FIRST_ROW + i).filter(row => {
      const amount = this.#at(area, row, area.AMOUNT);
      return isNumber(amount) && amount > 0;
    });
  }

  /** 對不起來的先停下來說清楚，不要搬一半。 */
  #member(name, { TAB }, row) {
    const member = this.#members.find(each => each?.name === name);
    if (!member) throw new RequestError(`「${TAB}」第 ${row} 列的「${name}」不在名單，請先改好再搬。`);
    return member;
  }

  #date(area, row) {
    const date = readDay(this.#at(area, row, area.DATE));
    if (!date) throw new RequestError(`「${area.TAB}」第 ${row} 列還沒填日期，請先填好再搬。`);
    return date;
  }

  #texts(area, row, columns) {
    return Object.fromEntries(Object.entries(columns).map(([name, column]) => [name, String(this.#at(area, row, column))]));
  }

  #importMember(row) {
    const name = String(this.#at(SETTLE, row, SETTLE.NAME));
    return name ? this.#em.create(Member, { name, tag: this.#createId().slice(0, 12), place: row }) : null;
  }

  #importExpense(row) {
    const { type, item, currency, pay, payer, stop } = this.#texts(EXPENSE, row, {
      type: EXPENSE.TYPE,
      item: EXPENSE.ITEM,
      currency: EXPENSE.CURRENCY,
      pay: EXPENSE.PAY,
      payer: EXPENSE.PAYER,
      stop: EXPENSE.STOP
    });
    const isSettling = [EVERYONE, NOBODY].includes(payer);
    const expense = this.#em.create(Expense, {
      ...{ place: row, type, item, currency, pay, stop },
      date: this.#date(EXPENSE, row),
      amount: this.#at(EXPENSE, row, EXPENSE.AMOUNT),
      rate: Number(this.#at(EXPENSE, row, EXPENSE.RATE)) || null,
      payer: isSettling ? null : this.#member(payer, EXPENSE, row),
      settling: isSettling ? payer : '',
      flag: this.#at(EXPENSE, row, EXPENSE.FLAG) === true
    });
    this.#members.forEach((member, slot) => {
      if (!member || this.#at(EXPENSE, row, EXPENSE.MEMBER + slot) !== true) return;
      const [extra, extraCurrency] = [0, 1].map(i => this.#at(EXPENSE, row, EXPENSE.EXTRA + slot * 2 + i));
      this.#em.create(Share, { expense, member, extra: isNumber(extra) ? extra : null, extraCurrency });
    });
    return expense;
  }

  #importPayment(row, expenses) {
    const { order, name, currency, pay } = this.#texts(PAID, row, {
      order: PAID.ORDER,
      name: PAID.NAME,
      currency: PAID.CURRENCY,
      pay: PAID.PAY
    });
    const expense = expenses.find(({ item, settling }) => item === order && settling === EVERYONE);
    if (!expense) throw new RequestError(`「${PAID.TAB}」第 ${row} 列找不到「${order}」這筆消費，請先改好再搬。`);
    this.#em.create(Payment, {
      ...{ place: row, expense, currency, pay },
      member: this.#member(name, PAID, row),
      date: this.#date(PAID, row),
      amount: this.#at(PAID, row, PAID.AMOUNT)
    });
  }

  #importRepayment(row) {
    const { from, to, currency, method, items } = this.#texts(REPAY, row, {
      from: REPAY.FROM,
      to: REPAY.TO,
      currency: REPAY.CURRENCY,
      method: REPAY.METHOD,
      items: REPAY.ITEMS
    });
    const repayment = this.#em.create(Repayment, {
      ...{ place: row, currency, method },
      from: this.#member(from, REPAY, row),
      to: this.#member(to, REPAY, row),
      date: this.#date(REPAY, row),
      amount: this.#at(REPAY, row, REPAY.AMOUNT),
      rate: Number(this.#at(REPAY, row, REPAY.RATE)) || null
    });
    readItems(items).forEach(each => this.#em.create(Settlement, { repayment, ...each }));
  }
}

async function start(details) {
  new OsakaImport(details).run();
  await details.em.flush();
}

/** 大阪那一團早就開好了，網站不會再開這一種。測試要先有一團，才從原本的試算表做出來。 */
export async function startOsaka(create) {
  const kind = KINDS['osaka-kyoto'];
  const { tabs } = kind;
  const whole = Object.fromEntries([EXPENSE.TAB, PAID.TAB, REPAY.TAB].map(title => [title, '']));
  Object.assign(kind, { start, tabs: { ...tabs, ...whole } });
  try {
    return await create();
  } finally {
    kind.tabs = tabs;
    delete kind.start;
  }
}
