import { currentTrip } from '../../../../entities/trip/index.js';
import { api } from '../../../../shared/api/index.js';
import { baseUrl } from '../../../../shared/config/index.js';
import { copyText, flag, h } from '../../../../shared/lib/index.js';
import { box, button, heading, pageHeader, showToast } from '../../../../shared/ui/index.js';
import { createPrompt } from '../model/prompt.js';

/**
 * 給 AI 用的有兩種，不限哪一家：
 *   提示詞是這一團的，寫著是哪一份試算表，每次開始聊就貼一次。
 *   說明書每個人都一樣，可以存在自己的 AI 裡。內容放在 public/skills，一個資料夾一個，這裡只負責顯示和複製。
 * 試算表都是這個 app 建立的，有試算表的人才看得到這一頁。
 */
const SKILLS = [
  {
    id: 'travel-itinerary-sheet',
    name: '排行程',
    about: '問你想怎麼玩，查好景點、餐廳、飯店和班次，把每天經過的每一站寫進試算表，在這裡的「行程」就看得到。'
  },
  {
    id: 'expense-split-sheet',
    name: '分帳表',
    about: '把收據、訂單整理成一筆一筆的消費，記進這一團的帳。',
    isForGroup: true
  }
];
const texts = new Map(); // 打開這一頁就先讀好，按複製的時候才來得及

async function load(page) {
  const missing = SKILLS.filter(({ id }) => !texts.has(id));
  await Promise.all(
    missing.map(async ({ id }) => {
      const response = await fetch(`${baseUrl}skills/${id}/SKILL.md`).catch(() => null);
      if (response?.ok) texts.set(id, await response.text());
    })
  );
  page.redraw();
}

const copy = text => async () => showToast((await copyText(text)) ? '已經複製了。' : '沒有複製到，請點開內容自己選取。');

/** 一次只開一個。按的那一塊留在畫面上，不然收起來之後會跳到別的地方。 */
function toggle(page, id) {
  page.set({ shown: page.state.shown === id ? '' : id });
  document.getElementById(`skill-${id}`).scrollIntoView({ block: 'nearest' });
}

function skillBox(page, { id, name, about }) {
  const isShown = page.state.shown === id;
  return h(
    'section',
    { class: 'box skill', id: `skill-${id}` },
    heading(name),
    h('p', {}, about),
    button('複製', copy(texts.get(id)), { kind: 'go', disabled: !texts.has(id) }),
    h(
      'button',
      { type: 'button', class: 'fold', 'aria-expanded': flag(isShown), onclick: () => toggle(page, id) },
      isShown ? '收起來' : '看內容'
    ),
    isShown && h('pre', {}, texts.get(id) || '現在讀不到，請看一下網路。')
  );
}

function promptBox({ info }) {
  const prompt = createPrompt({ title: info.title, link: api.sheetLinks.itinerary(info), isSolo: info.solo });
  return box(
    heading('這一團的提示詞'),
    h('p', {}, '每次開始聊的時候先貼這一段，AI 就知道要改哪一份試算表。'),
    h('pre', {}, prompt),
    button('複製', copy(prompt), { kind: 'go' })
  );
}

const skillsFor = ({ solo }) => SKILLS.filter(({ isForGroup }) => !(isForGroup && solo));

export const skillsPage = {
  name: 'skills',
  start: () => ({ shown: '' }),
  onShow: load,
  render: page => ({
    header: pageHeader(page, '用 AI 幫忙'),
    main: [
      promptBox(currentTrip),
      h('p', {}, '下面是說明書，存進你的 AI 一次就好，每一團都能用。'),
      skillsFor(currentTrip.info).map(skill => skillBox(page, skill))
    ]
  })
};
