import { currentTrip } from '../../../../entities/trip/index.js';
import { connect } from '../../../../features/connect-google/index.js';
import { openTrip } from '../../../../features/open-trip/index.js';
import { api } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { actions, button, muted, pageHeader, tag } from '../../../../shared/ui/index.js';

const fullText = trip => `現在${trip.solo ? '自己' : '一起'}記帳的人太多，請晚一點再打開`;

function describe(trip) {
  if (api.seats.isFull(trip)) return fullText(trip);
  if (trip.isLost) return '試算表被刪掉了';
  if (!trip.isLoaded) return '';
  const who = trip.solo ? '只有我' : `${trip.members.length} 個人`;
  return trip.spent ? `${who}，我花了 ${trip.spent}` : who;
}

const tripCard = (page, trip) =>
  h(
    'button',
    {
      type: 'button',
      class: `box trip${trip.id === currentTrip.id ? ' chosen' : ''}${api.seats.isFull(trip) ? ' full' : ''}`,
      disabled: page.isBusy,
      onclick: () => openTrip(page, trip.id)
    },
    h(
      'span',
      { class: 'line' },
      h('b', {}, trip.title || '還沒讀到名稱的旅行'),
      trip.waiting > 0 && tag(`${trip.waiting} 筆待認領`, { isHot: true })
    ),
    h('span', { class: 'muted' }, describe(trip))
  );

/** 換手機的人，可能原本的手機還沒同步完。 */
const emptyView = page =>
  api.account.isConnected && [
    muted('以前用過的話，先在原本的手機打開 app，等它同步好，再回來找。'),
    button(page.isBusy ? '尋找中' : '再找以前的團', () => connect(page), { disabled: page.isBusy })
  ];

/** 我的團：換一團、加入別人的、開新的。 */
export const tripsPage = {
  name: 'trips',
  isLive: true,
  onShow: async page => {
    await api.seats.take(currentTrip.isOpen ? currentTrip.info : null); // 哪一種滿了，要看最新的
    page.redraw();
  },
  render: page => {
    const trips = api.trips.list();
    return {
      header: pageHeader(page, '我的團', { canGoBack: Boolean(page.parentState) }),
      main: trips.length ? trips.map(trip => tripCard(page, trip)) : emptyView(page),
      footer: actions(
        button('加入別人的團', () => page.open('join-trip'), { kind: 'back' }),
        button('開新的團', () => page.open('new-trip'), { kind: 'go' })
      )
    };
  }
};
