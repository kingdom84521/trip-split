import { currentTrip } from '../entities/trip/index.js';
import { api } from '../shared/api/index.js';
import { h } from '../shared/lib/index.js';

const offlineBar = () =>
  !navigator.onLine &&
  h('p', { class: 'offline', role: 'status' }, currentTrip.isOpen ? '現在沒有網路，看到的是上次的資料。' : '現在沒有網路。');

/** 解除時間限制的時候，上面一直有一條，才不會忘記關。 */
const developerBar = onTurnOff =>
  api.developer.isUnlocked &&
  h(
    'div',
    { class: 'developer' },
    h('b', {}, '時間限制已解除，記的帳是真的'),
    h('button', { type: 'button', onclick: onTurnOff }, '關掉')
  );

/** 大家共用的試算表被刪掉了。自己的花費還能記，所以只提醒，不擋住整個畫面。 */
const lostBar = onExplain =>
  currentTrip.isOpen &&
  currentTrip.info.isLost &&
  h(
    'div',
    { class: 'developer', role: 'status' },
    h('b', {}, '這一團的試算表被刪掉了'),
    h('button', { type: 'button', onclick: onExplain }, '怎麼辦')
  );

/** 每一頁最上面的提醒。 */
export const createBanner = (redraw, explainLost) => () => {
  const turnOff = () => {
    api.developer.setUnlocked(false);
    redraw();
  };
  return h('div', { class: 'banner' }, offlineBar(), lostBar(explainLost), developerBar(turnOff));
};
