---
name: "expense-split-sheet"
description: "Record shared expenses of a trip in the spreadsheet of the travel app 旅遊錢錢助手: turn receipts, orders or a chat into expenses with who paid and who shares. Use for 分帳, 記帳分攤, or adding group expenses to a trip that was opened in that app."
---

# Shared expenses for 旅遊錢錢助手

The app (https://kingdom84521.github.io/trip-money-helper/) records the expenses of a group, works out who owes whom and handles repayments. This skill adds expenses to a trip that already exists in the app.

**The app creates the spreadsheet. Never create one, copy one or use another file**, even when asked: the app would not read it.

Keep the text in Traditional Chinese. Before writing, read the instructions of your own Google Sheets tool or skill, if you have one.

## Which spreadsheet

This skill is the same for every trip. The user says which trip it is by pasting the prompt from the app (「設定」 > 「用 AI 幫忙」 > 「這一團的提示詞」), which holds the link.

- No link in the conversation: ask for that prompt. Only the person who set up the trip can see it.
- No trip yet: ask the user to open one in the app first, then to paste the prompt.
- Ask at the same time for every permission the job needs: 「編輯者」 access to that spreadsheet for the Google account you are connected to.

Open the link and read the tab names, hidden tabs included.

- It cannot be opened or edited: say which permission is missing.
- It has no 「資料_消費」: it is a trip of one person, which has nothing to split. The user records those expenses in the app, or presses 「找朋友一起」 in its settings if others join.
- You have no way to write to Google Sheets at all: list the expenses one by one (date, item, category, amount, currency, payment method, who paid, who shares) so that the user can enter them in the app. Pasted rows would not count.

## How the spreadsheet works

**A shared trip is a small database.** Every record is one row in a hidden tab whose name starts with 「資料_」. The tabs people see (「分帳消費」, 「分帳付款」, 「分帳還錢」, 「分帳結果」, the members in 「分帳設定」, and in an older file 「消費紀錄」, 「付款紀錄」 and 「分帳」) only show those records through formulas. Never type into them: it breaks the formulas and is not counted. Write to the hidden tabs instead, and keep them hidden.

## Tables

Row 1 holds the column names. Find each column by its name, not by its position.

| Table | Columns to fill |
|---|---|
| 資料_消費 | 代號, 日期, 項目, 類別, 金額, 幣別, 付款方式, 誰先付, 怎麼結, 哪一站 |
| 資料_分攤 | 代號, 消費, 成員, 多出, 多出的幣別 |
| 資料_付款 | 代號, 消費, 誰付, 日期, 金額, 幣別, 付款方式 |
| 資料_還錢 | 代號, 日期, 誰給, 給誰, 金額, 幣別, 怎麼給 |

- **代號** is the number of a record. Records point to each other with it: 誰先付, 成員, 誰付, 誰給 and 給誰 hold the 代號 of a person in 「資料_成員」, never a name; 消費 holds the 代號 of the expense.
- **New 代號**: in each table, take the largest 代號 in it, add 100, and count up from there. The gap keeps your numbers apart from records that people are adding in the app at the same moment.
- **Leave every other column empty**, above all 列 (the app puts the record into the visible tab and fills it in), 匯率 and 匯率來源 (the app looks up the rate of that date), 有人要多出 and 誰說有人要多出.
- 代號 and 金額 are plain numbers, 日期 is a date such as `2027/2/21`, and everything else is text exactly as listed below.
- 類別 and 怎麼給 must be one of 「消費類別」 and 「還錢方式」 in 「分帳設定」. 幣別 is the currency name there without the code, such as 日圓 or 台幣. 付款方式 is 現金 or 刷卡. In an older file without 「分帳設定」, use the values of the existing records.
- 哪一站 is the 地點 of the itinerary row where the money was spent, or empty.

## One expense

1. One row in 「資料_消費」. How it was paid decides two columns:
   - One person paid: 誰先付 = that person, 怎麼結 empty.
   - Everybody paid their own part on the spot: 誰先付 empty, 怎麼結 = 「當場結清」.
   - Several people paid, or people will say later what they paid: 誰先付 empty, 怎麼結 = 「大家認領」, and one row in 「資料_付款」 for each payment that is known. Give it a 項目 that no other 「大家認領」 expense has.
2. One row in 「資料_分攤」 for every person who shares it, the payer too if they take part. Without these rows the expense is not counted. 多出 and 多出的幣別 are only for someone who agreed to pay more than the others: how much more, and in which currency. What is left is split equally.

Write the 「資料_分攤」 and 「資料_付款」 rows first and the 「資料_消費」 row last, so that the app never sees half an expense. Add rows at the end of a table, with an append function if your tool has one; never insert, sort or move rows.

Example, with 小明 = 1 and 小華 = 2 in 「資料_成員」 and 12 as the largest 代號 in 「資料_消費」 (30 in 「資料_分攤」): dinner for 3,000 yen in cash, paid by 小明 and shared by both.

| Table | Row |
|---|---|
| 資料_分攤 | 代號 130, 消費 112, 成員 1 |
| 資料_分攤 | 代號 131, 消費 112, 成員 2 |
| 資料_消費 | 代號 112, 日期 2027/2/21, 項目 晚餐, 類別 餐飲, 金額 3000, 幣別 日圓, 付款方式 現金, 誰先付 1 |

## Check

Ask the user to open the trip in the app; it reads the spreadsheet about every minute while it is open. Then read your rows again. **列 filled in means the record is accepted** and now shows in the visible tab. Still empty means that something is missing or does not match; in a file with 「分帳結果」, that tab also names it, such as 「資料_消費 代號 112」. Correct your own row, nothing else.

## Limits

- Never guess who paid or who shares. Do not write those expenses; list them for the user and ask.
- Before writing, compare date, item and amount with the existing records, so that nothing is recorded twice.
- Never change or delete a record whose 列 is filled in. Corrections, deletions and paying off particular expenses are done in the app.
- Never add, rename or remove people. Everybody joins through the link of the trip and changes their own name in the app. If a person is missing from 「資料_成員」, they have to join first.
- Never touch 「資料_成員」, 「資料_結清」 or 「資料_結果」, and never rename, show, delete or rearrange a 「資料_」 tab or its columns.
- These are still typed by people, so they may be edited when asked: 消費類別, 還錢方式 and the currency and rate settings in 「分帳設定」, and the itinerary tabs.
- Do not add tabs, charts or scripts for expenses, and do not calculate who owes whom in the spreadsheet: the app does that.
- The file whose name ends with 「我的花費」 is a private copy written by the phone. Changes made there do not go back to the phone, so new personal expenses must be entered in the app.
- Never delete, rename or rearrange the app's own tabs, and never touch the hidden columns 「網站代號」 and 「網站備份」.
