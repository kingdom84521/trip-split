import { currentTrip } from '../../../../entities/trip/index.js';
import { syncText } from '../../../../features/connect-google/index.js';
import { canInstall, install, mustInstallByHand } from '../../../../features/install-app/index.js';
import { checkNotice, noticeState, NoticeState } from '../../../../entities/notice/index.js';
import { api } from '../../../../shared/api/index.js';
import { baseUrl, version } from '../../../../shared/config/index.js';
import { h } from '../../../../shared/lib/index.js';
import { confirmButton, icon, note, pageHeader, showToast, switchRow } from '../../../../shared/ui/index.js';

const TAPS_TO_REVEAL = 7;
const TAP_GAP_MS = 1500;
const NOTICE_TEXT = {
  [NoticeState.ON]: '開著',
  [NoticeState.ASK]: '關著',
  [NoticeState.READY]: '關著',
  [NoticeState.INSTALL]: '要先安裝',
  [NoticeState.BLOCKED]: '被關掉了',
  [NoticeState.NONE]: '不能用'
};

const group = (title, ...rows) => h('section', { class: 'group' }, h('h2', {}, title), h('div', { class: 'list' }, rows));
const setting = (name, value, onclick) =>
  h(
    'button',
    { type: 'button', class: 'setting', onclick },
    h('span', {}, name),
    h('span', { class: 'end muted' }, value, icon('next', 18))
  );

let taps = 0;
let tapTimer = 0;

/** 跟安卓一樣，連點「版本」7 下才會出現開發人員選項。不是 contributor 的話，點了什麼都不會發生。 */
function tapVersion(page) {
  clearTimeout(tapTimer);
  tapTimer = setTimeout(() => {
    taps = 0;
  }, TAP_GAP_MS);
  taps += 1;
  if (taps < TAPS_TO_REVEAL) return;
  taps = 0;
  if (!api.developer.reveal()) return;
  page.redraw();
  showToast('你現在是開發人員了。');
}

/** 那趟旅行的程式還沒更新，就只能看。 */
function nameRow(page) {
  const { me } = currentTrip.info;
  if (api.members.canJoinByName(currentTrip.id)) return setting('我的名字', me, () => page.open('my-name'));
  return h('div', { class: 'setting' }, h('span', {}, '我的名字'), h('span', { class: 'end muted' }, me));
}

function tripGroup(page) {
  if (!currentTrip.isOpen) return null;
  const { info } = currentTrip;
  return group(
    info.title,
    !info.solo && nameRow(page),
    setting(info.solo ? '找朋友一起' : '分享這團', '', () => page.open('share-trip')),
    !info.solo && setting('收錢通知', NOTICE_TEXT[noticeState(currentTrip.id)], () => page.open('notice')),
    setting('我的試算表', syncText(), () => page.open('my-sheet')),
    api.sheetLinks.itinerary(info) && setting('用 AI 幫忙', '', () => page.open('skills')),
    setting('把這團拿掉', '', () => page.open('remove-trip'))
  );
}

async function installNow(page) {
  if (mustInstallByHand()) return page.open('install');
  await install();
  return page.redraw();
}

const appGroup = page =>
  group(
    '這個 app',
    (canInstall() || mustInstallByHand()) && setting('安裝到主畫面', '', () => installNow(page)),
    h(
      'a',
      { class: 'setting', href: `${baseUrl}privacy.html`, target: '_blank', rel: 'noopener' },
      h('span', {}, '隱私權說明'),
      h('span', { class: 'end muted' }, icon('next', 18))
    ),
    h(
      'button',
      { type: 'button', class: 'setting', onclick: () => tapVersion(page) },
      h('span', {}, '版本'),
      h('span', { class: 'end muted' }, version)
    )
  );

/** 清空這台裝置，回到第一次打開的樣子。先同步，存不上去的會先提醒。 */
async function prepareWipe(page) {
  await page.run(async () => {
    page.state.isSaved = await api.connection.isEverythingSaved(currentTrip.isOpen ? currentTrip.info : null);
  });
  page.set({ isConfirming: true });
}

async function wipe(page) {
  await page.run(async () => {
    await api.sync.waitUntilIdle();
    await api.wipe();
    sessionStorage.clear();
    await window.caches?.delete('split-url').catch(() => {});
    location.replace(location.pathname);
  });
}

function wipeRows(page) {
  const { isConfirming, isSaved } = page.state;
  if (!isConfirming)
    return h(
      'button',
      { type: 'button', class: 'setting', disabled: page.isBusy, onclick: () => prepareWipe(page) },
      page.isBusy ? '處理中' : '清空紀錄，從頭開始'
    );
  return h(
    'div',
    { class: 'setting-detail' },
    note(isSaved ? '只清這台裝置，Google 試算表不會動。' : '有紀錄還沒存到試算表，清空就救不回來了。'),
    confirmButton(page, { text: '確定清空', confirm: '確定清空', onConfirm: () => wipe(page) })
  );
}

/** 打勾另外存，關掉之後不會混進真的行程；記的帳是真的。 */
const developerGroup = page =>
  api.developer.isVisible &&
  group(
    '開發人員',
    h(
      'div',
      { class: 'setting-detail' },
      switchRow('解除時間限制', {
        checked: api.developer.isUnlocked,
        onChange: isOn => {
          api.developer.setUnlocked(isOn);
          page.redraw();
        }
      })
    ),
    wipeRows(page)
  );

export const settingsPage = {
  name: 'settings',
  isLive: true,
  onShow: async page => {
    if (noticeState(currentTrip.id) !== NoticeState.UNKNOWN) return;
    await checkNotice(currentTrip.id);
    page.redraw();
  },
  render: page => ({ header: pageHeader(page, '設定'), main: [tripGroup(page), appGroup(page), developerGroup(page)] })
};
