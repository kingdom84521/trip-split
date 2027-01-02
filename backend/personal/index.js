import { newId, newSecret } from '../common/ids.js';
import { BuyerController } from './controllers/buyer-controller.js';
import { DebtController } from './controllers/debt-controller.js';
import { ExpenseController } from './controllers/expense-controller.js';
import { MemberController } from './controllers/member-controller.js';
import { PurchaseController } from './controllers/purchase-controller.js';
import { RefundController } from './controllers/refund-controller.js';
import { TripController } from './controllers/trip-controller.js';
import { CollectionRepository } from './repositories/collection-repository.js';
import { ContributorGateway } from './repositories/contributor-gateway.js';
import { DeveloperRepository } from './repositories/developer-repository.js';
import { ExchangeRateGateway } from './repositories/exchange-rate-gateway.js';
import { GrantGateway } from './repositories/grant-gateway.js';
import { GoogleAccountRepository } from './repositories/google-account-repository.js';
import { DriveRepository } from './repositories/google/drive-repository.js';
import { GoogleClient } from './repositories/google/google-client.js';
import { GoogleSignIn } from './repositories/google/google-sign-in.js';
import { OverviewWriter } from './repositories/google/overview-writer.js';
import { SpreadsheetRepository } from './repositories/google/spreadsheet-repository.js';
import { TabWriter } from './repositories/google/tab-writer.js';
import { LedgerGateway } from './repositories/ledger-gateway.js';
import { LocalDatabase } from './repositories/local-database.js';
import { LockRepository } from './repositories/lock-repository.js';
import { MarkRepository } from './repositories/mark-repository.js';
import { PhotoRepository } from './repositories/photo-repository.js';
import { PlaceGateway } from './repositories/place-gateway.js';
import { PlaceRepository } from './repositories/place-repository.js';
import { PreferenceRepository } from './repositories/preference-repository.js';
import { SeatGateway } from './repositories/seat-gateway.js';
import { ServerClient } from './repositories/server-client.js';
import { TripRepository } from './repositories/trip-repository.js';
import { AccountService } from './services/account-service.js';
import { BuyerService } from './services/buyer-service.js';
import { Clock } from './services/clock.js';
import { ConnectionService } from './services/connection-service.js';
import { DebtService } from './services/debt-service.js';
import { DeveloperService } from './services/developer-service.js';
import { ExpenseService } from './services/expense-service.js';
import { ExpenseSharing } from './services/expense-sharing.js';
import { ItineraryService } from './services/itinerary-service.js';
import { LedgerService } from './services/ledger-service.js';
import { MemberService } from './services/member-service.js';
import { Membership } from './services/membership.js';
import { PlaceService } from './services/place-service.js';
import { PlanLockService } from './services/plan-lock-service.js';
import { PhotoService } from './services/photo-service.js';
import { PurchaseService } from './services/purchase-service.js';
import { RefundService } from './services/refund-service.js';
import { SeatService } from './services/seat-service.js';
import { SheetLinks } from './services/sheet-links.js';
import { SyncService } from './services/sync/sync-service.js';
import { TripFiles } from './services/sync/trip-files.js';
import { TripContexts } from './services/trip-contexts.js';
import { TripService } from './services/trip-service.js';
import { TripTurning } from './services/trip-turning.js';

function createRepositories(window, { serverUrl, now }) {
  const fetch = window.fetch.bind(window);
  const server = new ServerClient(fetch, serverUrl);
  const database = new LocalDatabase(window.localStorage);
  const developer = new DeveloperRepository(database);
  const account = new GoogleAccountRepository(database);
  const client = new GoogleClient(fetch, account);
  const sheets = new SpreadsheetRepository(client);
  return {
    database,
    developer,
    account,
    sheets,
    drive: new DriveRepository(client),
    tabs: new TabWriter(sheets),
    overview: new OverviewWriter(sheets),
    signIn: new GoogleSignIn(window),
    trips: new TripRepository(database),
    records: new CollectionRepository(database, 'solo'),
    purchases: new CollectionRepository(database, 'buys'),
    locks: new LockRepository(database),
    marks: new MarkRepository(database, () => Boolean(developer.get().on)),
    preferences: new PreferenceRepository(database),
    photos: new PhotoRepository(window.indexedDB),
    gateway: new LedgerGateway({ fetch, server, now }),
    seats: new SeatGateway(server),
    grants: new GrantGateway(server),
    places: new PlaceRepository(database),
    placeGateway: new PlaceGateway(server),
    rates: new ExchangeRateGateway(fetch),
    contributors: new ContributorGateway(fetch)
  };
}

/** 我的花費、代購、退稅、行程：只看手機裡的資料和那一團的帳。 */
function createTripServices(repositories, { clock, createId }) {
  const { account, trips, records, purchases, marks, preferences, drive, photos: photoStore, gateway, rates } = repositories;
  const contexts = new TripContexts({ trips, records, purchases });
  const ledger = new LedgerService({ gateway, trips, membership: new Membership({ trips, records }), createId });
  const places = new PlaceService({ gateway: repositories.placeGateway, places: repositories.places, account, clock });
  const locks = new PlanLockService({ contexts, locks: repositories.locks, ledger, places, clock });
  const members = new MemberService({ trips, ledger, createSecret: newSecret });
  const photos = new PhotoService({ photos: photoStore, drive, account, purchases, trips, createId, clock });
  const sharing = new ExpenseSharing({ contexts, records, ledger, createId });
  const expenses = new ExpenseService({ contexts, records, purchases, ledger, account, sharing, createId });
  const goods = new PurchaseService({ contexts, purchases, records, photos, account, createId });
  return {
    contexts,
    ledger,
    locks,
    members,
    photos,
    expenses,
    refunds: new RefundService({ contexts, records, expenses }),
    purchases: goods,
    buyers: new BuyerService({ contexts, purchases, goods, createId }),
    turning: new TripTurning({ trips, contexts, records, purchases, marks, account }),
    debts: new DebtService({ contexts, ledger, preferences, createId }),
    itinerary: new ItineraryService({ contexts, locks, marks, clock }),
    trips: new TripService({ trips, contexts, records, purchases, marks, ledger, account, rates, members, createId })
  };
}

/** 跟使用者自己的 Google 帳號有關的。 */
function createGoogleServices(repositories, { services, clock, createId, isOnline }) {
  const { account, sheets, drive, tabs, overview, trips, records, purchases, signIn, grants } = repositories;
  const { contexts, photos } = services;
  const accounts = new AccountService({ signIn, grants, account, clock, createId });
  const files = new TripFiles({ drive, sheets, account, library: services.trips });
  const sync = new SyncService({
    contexts,
    trips,
    records,
    purchases,
    account,
    files,
    sheets,
    tabs,
    overview,
    photos,
    clock,
    isOnline
  });
  const { trips: library, members, turning, locks } = services;
  const connection = new ConnectionService({
    accounts,
    account,
    grants,
    trips: library,
    members,
    turning,
    sync,
    files,
    photos,
    locks
  });
  return { accounts, sync, connection };
}

/**
 * 私人的後端：我的花費、代購和自己的試算表，跑在使用者的瀏覽器裡。
 * 前端只能用這裡回傳的東西，不知道資料存在哪裡。
 */
export function createBackend({ window, serverUrl, isDeveloperBuild = false, now = Date.now }) {
  const createId = () => newId(now());
  const repositories = createRepositories(window, { serverUrl, now });
  const { developer, account, database, contributors, preferences, records, purchases } = repositories;
  const clock = new Clock({ now, isUnlocked: () => Boolean(developer.get().on) });
  const services = createTripServices(repositories, { clock, createId });
  const { accounts, sync, connection } = createGoogleServices(repositories, {
    services,
    clock,
    createId,
    isOnline: () => window.navigator.onLine
  });
  const { contexts } = services;
  const developerMode = new DeveloperService({ developer, contributors, account: accounts, isAlwaysOn: isDeveloperBuild });

  return {
    clock,
    preferences,
    sync,
    connection,
    account: accounts,
    ledger: services.ledger,
    photos: services.photos,
    seats: new SeatService({ gateway: repositories.seats, database, account, now, createId: newSecret }),
    itinerary: services.itinerary,
    planLocks: services.locks,
    sheetLinks: new SheetLinks(account),
    developer: developerMode,
    trips: new TripController({ trips: services.trips, connection, contexts }),
    members: new MemberController({ members: services.members }),
    expenses: new ExpenseController({ expenses: services.expenses, itinerary: services.itinerary, contexts, clock }),
    purchases: new PurchaseController({ purchases: services.purchases }),
    buyers: new BuyerController({ buyers: services.buyers, clock }),
    refunds: new RefundController({ refunds: services.refunds }),
    debts: new DebtController({ debts: services.debts, clock }),
    /** 以前沒有分團的紀錄，算在第一團。 */
    adoptOldRecords() {
      const [first] = repositories.trips.all();
      if (first) [records, purchases].forEach(collection => collection.assignMissingTrip(first.id));
    },
    async wipe() {
      database.clear();
      await repositories.photos.clear();
    }
  };
}

export { ApiError, ErrorKind } from '../common/api-error.js';
export { CASH, PAY_METHODS } from '../common/currency-book.js';
export { formatDuration, longDate, shortDate, toClock, weekdayOf } from '../common/dates.js';
export { formatTyped, roundToCents, toNumber } from '../common/numbers.js';
export { newId } from '../common/ids.js';
export { OrderState } from './domain/debts.js';
export { PaidState, spentOn } from './domain/expense-ledger.js';
export { StepKind } from './domain/itinerary.js';
export { PlaceSource } from './domain/location-match.js';
export { AccountState, FeeRule } from './domain/purchase-accounts.js';
export {
  activeWishIndex,
  activeWishLabel,
  isBought,
  isPending,
  MAX_WISHES,
  photosOf,
  PurchaseKind,
  quantityOf,
  wishesOf,
  wishLabel
} from './domain/purchase.js';
export { PROXY_CATEGORY } from './domain/spending-analysis.js';
export { isAwaitingRefund, RefundState, TAX_CURRENCY, TAX_RATES, TaxRate } from './domain/tax-refund.js';
export { SyncState } from './services/sync/sync-service.js';
