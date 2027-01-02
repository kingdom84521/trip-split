const ITINERARY = '排行程、找景點餐廳飯店、查班次，請照 travel-itinerary-sheet 這份說明書。';
const EXPENSES = '記大家分攤的帳，請照 expense-split-sheet 這份說明書。';

/** 告訴 AI 這次是哪一團。說明書的名稱要跟 public/skills 的資料夾一樣。 */
export const createPrompt = ({ title, link, isSolo }) =>
  [
    `我用「旅遊錢錢助手」開了「${title}」這一團，試算表是 app 建立的：`,
    link,
    '請直接改這一份，不要另外建立新的。',
    ITINERARY,
    ...(isSolo ? [] : [EXPENSES]),
    '你還沒有說明書的話，先跟我要。'
  ].join('\n');
