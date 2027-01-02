import { RequestError, SHEET_GONE } from '../errors.js';
import { MARK_KEY, Workbook } from '../sheets/workbook.js';

const TIMEOUT_MS = 20_000;
const WAITS_MS = [1000, 3000]; // Google 說太快的時候，等一下再試
const TOO_FAST = 429;
const LIST_FIELDS = 'sheets.properties.title';
const READ_FIELDS = [
  'properties.title',
  'developerMetadata(metadataKey,metadataValue)',
  'sheets(properties(sheetId,title,gridProperties.rowCount),data(startRow,startColumn,rowData.values(effectiveValue,formattedValue,hyperlink)))'
].join();

const PROBLEMS = {
  401: ['開團的人要重新連接 Google，才能繼續同步。', 409],
  403: ['開團的人的 Google 帳號打不開這份試算表了。', 409],
  404: SHEET_GONE
};

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const columnOffset = (data, cells) => [...new Array(data.startColumn || 0), ...cells];

function readCell({ effectiveValue = {}, formattedValue = '', hyperlink = '' }) {
  const { numberValue, stringValue, boolValue } = effectiveValue;
  return { value: numberValue ?? boolValue ?? stringValue ?? '', text: formattedValue, link: hyperlink };
}

function readSheet({ properties, data: [data = {}] = [] }) {
  const rows = (data.rowData || []).map(({ values = [] }) => columnOffset(data, values.map(readCell)));
  return {
    id: properties.sheetId,
    title: properties.title,
    rowCount: properties.gridProperties.rowCount,
    rows: [...new Array(data.startRow || 0), ...rows]
  };
}

/** 讀寫 Google 試算表。每次讀和寫都只送一次，才不會太快用完額度。 */
export class SheetsGateway {
  #fetch;
  #url;

  constructor({ fetch, url }) {
    this.#fetch = fetch;
    this.#url = url;
  }

  async listTabs(token, id) {
    const { sheets } = await this.#send(token, `/${id}?fields=${encodeURIComponent(LIST_FIELDS)}`);
    return sheets.map(({ properties }) => properties.title);
  }

  /** ranges 是 { 分頁名稱: 只要讀的範圍 }，要整個分頁的話寫空的。 */
  async read(token, id, ranges) {
    const query = new URLSearchParams({ fields: READ_FIELDS });
    Object.entries(ranges).forEach(([title, area]) =>
      query.append('ranges', `'${title.replaceAll("'", "''")}'${area ? `!${area}` : ''}`)
    );
    const { properties, sheets, developerMetadata = [] } = await this.#send(token, `/${id}?${query}`);
    const mark = developerMetadata.find(({ metadataKey }) => metadataKey === MARK_KEY)?.metadataValue ?? null;
    return new Workbook({ title: properties.title, sheets: sheets.map(readSheet), mark });
  }

  /** 全部一起成功，或是全部都沒有寫。 */
  async write(token, id, requests) {
    return this.#send(token, `/${id}:batchUpdate`, { requests });
  }

  async #send(token, path, body) {
    for (let attempt = 0; ; attempt++) {
      const response = await this.#fetch(this.#url + path, {
        method: body ? 'POST' : 'GET',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
      if (response.ok) return response.json();
      const problem = await response.text();
      if (response.status === TOO_FAST && attempt < WAITS_MS.length) {
        await pause(WAITS_MS[attempt]);
        continue;
      }
      console.error('sheets', response.status, problem.slice(0, 500));
      const [message, status] = PROBLEMS[response.status] || ['現在連不上試算表，請再試一次。', 502];
      throw new RequestError(message, status, response.status);
    }
  }
}
