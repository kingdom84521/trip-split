import { calculate } from './formulas.js';

/**
 * 假的 Google 雲端硬碟和試算表，行為照著真的 API：標記、分頁、一格一格寫入。
 * 測試只能證明網站自己的邏輯對，不能證明真的 Google 會接受，所以格式錯誤的請求會直接丟錯誤。
 */
const MAX_PROPERTY_BYTES = 124;
const A_CODE = 64;

const columnIndex = letters => [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - A_CODE, 0) - 1;
const SERIAL_START = Date.UTC(1899, 11, 30);
const MS_PER_DAY = 86_400_000;
const SLASHED_DATE = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/;
const plain = value => (typeof value === 'string' && value.startsWith("'") ? value.slice(1) : value);
const clone = value => JSON.parse(JSON.stringify(value));

/** 日期在假的試算表裡存成「2027/2/23」，真的 API 給的是從 1899 年算起的天數。 */
function serialOf(text) {
  const [, year, month, day] = SLASHED_DATE.exec(text);
  return (Date.UTC(Number(year), Number(month) - 1, Number(day)) - SERIAL_START) / MS_PER_DAY;
}

const slashed = serial => {
  const date = new Date(SERIAL_START + serial * MS_PER_DAY);
  return [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()].join('/');
};

/** 後端讀到的一格。 */
function typedCell(value) {
  if (value === '' || value === undefined || value === null) return {};
  const formattedValue = typeof value === 'boolean' ? String(value).toUpperCase() : String(value);
  if (typeof value === 'number') return { formattedValue, effectiveValue: { numberValue: value } };
  if (typeof value === 'boolean') return { formattedValue, effectiveValue: { boolValue: value } };
  if (SLASHED_DATE.test(value)) return { formattedValue, effectiveValue: { numberValue: serialOf(value) } };
  return { formattedValue, effectiveValue: { stringValue: value } };
}

/** 寫進去的一格，存成看到的樣子。 */
function contentOf({ userEnteredValue = {}, userEnteredFormat }) {
  const { numberValue, stringValue, boolValue, formulaValue } = userEnteredValue;
  if (formulaValue) return formulaValue.includes("'資料_") ? { formula: formulaValue } : 0.2; // 查資料表的才算，其他的不重要
  const isDate = userEnteredFormat?.numberFormat?.type === 'DATE';
  return isDate ? slashed(numberValue) : (numberValue ?? boolValue ?? stringValue ?? '');
}

class FakeTab {
  constructor({ id, title, height = 1000 }) {
    Object.assign(this, { id, title, height, rows: [], marks: [], formats: 0 });
  }

  /** 跟在試算表打字一樣，單引號開頭的是文字。 */
  put(row, column, value) {
    this.set(row, column, plain(value));
  }

  set(row, column, content) {
    while (this.rows.length <= row) this.rows.push([]);
    while (this.rows[row].length <= column) this.rows[row].push('');
    this.rows[row][column] = content;
  }

  get about() {
    return this.marks.length ? JSON.parse(this.marks[0].metadataValue) : null;
  }

  /** 畫面上看到的內容，有公式的格子換成算出來的。 */
  get shownRows() {
    return this.rows.map(row => row.map(cell => (cell?.formula ? this.#result(cell.formula) : cell)));
  }

  #result(formula) {
    const rowsOf = title => this.file.tabs.find(tab => tab.title === title).rows;
    const valueOf = cell => (SLASHED_DATE.test(cell) ? serialOf(cell) : (cell ?? null));
    const value = calculate(formula, {
      read: (title, row, column) => valueOf(rowsOf(title)[row - 1]?.[column - 1]),
      readColumn: (title, column) => rowsOf(title).map(row => valueOf(row[column - 1]))
    });
    return value ?? '';
  }

  /** 照欄位名稱讀出每一列。 */
  table() {
    const [names = [], ...rows] = this.shownRows;
    return rows
      .filter(row => row.some(cell => cell !== ''))
      .map(row => Object.fromEntries(names.map((name, i) => [name, row[i] ?? ''])));
  }
}

export class FakeGoogle {
  constructor({ email = 'danny@example.com', name = 'Danny Huang' } = {}) {
    this.email = email;
    this.name = name;
    this.files = new Map();
    this.nextId = 1;
    this.requests = [];
    this.isDown = false;
  }

  /** 給 fetch 用。 */
  fetch = async (url, options = {}) => {
    const { status, json } = this.handle(
      String(url),
      options.method || 'GET',
      typeof options.body === 'string' ? options.body : null
    );
    return new Response(status === 204 ? null : JSON.stringify(json), { status });
  };

  handles(url) {
    return /^https:\/\/(www|sheets)\.googleapis\.com\//.test(url);
  }

  handle(url, method, body) {
    this.requests.push(`${method} ${url}`);
    if (this.isDown) return { status: 503, json: {} };
    const { pathname, searchParams } = new URL(url);
    const input = body && body.startsWith('{') ? JSON.parse(body) : {};
    if (pathname.endsWith('/about')) return ok({ user: { emailAddress: this.email, displayName: this.name } });
    if (pathname.endsWith('/files')) return method === 'POST' ? ok(this.#create(input)) : ok(this.#list(searchParams.get('q')));
    const file = /\/files\/([^/]+)$/.exec(pathname);
    if (file) return this.#file(file[1], method, input);
    const ranges = searchParams.getAll('ranges');
    const sheet = /\/spreadsheets\/([^/:]+)(.*)$/.exec(decodeURIComponent(pathname));
    if (sheet) return this.#spreadsheet(sheet[1], sheet[2], { ...input, ranges });
    throw new Error(`假的 Google 沒有這個網址：${method} ${url}`);
  }

  /** 沒有丟掉的檔案，不包含別人的。 */
  get active() {
    return [...this.files.values()].filter(file => !file.trashed && !file.isOthers);
  }

  /** 別人雲端硬碟裡的一份空白試算表。 */
  addOthers(name) {
    const { id } = this.#create({ name });
    return Object.assign(this.files.get(id), { isOthers: true });
  }

  tab(fileName, title) {
    return this.active.find(file => file.name === fileName)?.tabs.find(tab => tab.title === title);
  }

  #create({ name, mimeType, appProperties = {} }) {
    const id = `file${this.nextId++}`;
    if (!name) return { id }; // 圖片用 multipart 上傳
    this.files.set(id, {
      id,
      name,
      mimeType,
      appProperties: {},
      trashed: false,
      tabs: [new FakeTab({ id: 0, title: '工作表1' })]
    });
    this.#setProperties(this.files.get(id), appProperties);
    return { id };
  }

  #setProperties(file, properties) {
    Object.entries(properties).forEach(([key, value]) => {
      if (value === null) return delete file.appProperties[key];
      if (new TextEncoder().encode(key + value).length > MAX_PROPERTY_BYTES) throw new Error(`標記太長：${key}`);
      file.appProperties[key] = value;
      return true;
    });
  }

  #list(query) {
    const [, key, value] = /key='([^']+)' and value='([^']+)'/.exec(query);
    return {
      files: this.active
        .filter(file => file.appProperties[key] === value)
        .map(({ id, name, appProperties }) => clone({ id, name, appProperties }))
    };
  }

  #file(id, method, { appProperties = {}, name, trashed }) {
    const file = this.files.get(id);
    if (!file) return { status: 404, json: {} };
    if (method === 'PATCH') {
      this.#setProperties(file, appProperties);
      if (name) file.name = name;
      if (trashed !== undefined) file.trashed = trashed;
    }
    return ok({ id, trashed: file.trashed });
  }

  #spreadsheet(id, action, input) {
    const file = this.files.get(id);
    if (!file) return { status: 404, json: {} };
    if (action === '') return input.ranges.length ? this.#readTyped(file, input.ranges) : ok(this.#describe(file));
    if (action === ':batchUpdate') input.requests.forEach(request => this.#apply(file, request));
    else if (action === '/values:batchGetByDataFilter') return ok(this.#readMarked(file));
    else if (action === '/values:batchUpdate') input.data.forEach(({ range, values }) => this.#write(file, range, values));
    else if (action.startsWith('/values/'))
      return ok({ values: clone(this.#tabNamed(file, /^\/values\/'(.*)'!/.exec(action)[1]).rows) });
    else throw new Error(`假的試算表沒有這個動作：${action}`);
    return ok({});
  }

  #describe({ tabs }) {
    const sheets = tabs.map(({ id, title, height, marks }) => ({
      properties: { sheetId: id, title, gridProperties: { rowCount: height } },
      developerMetadata: clone(marks)
    }));
    return { sheets };
  }

  /** 一起的團的後端一次把需要的分頁全部讀走。 */
  #readTyped(file, ranges) {
    const tabs = ranges.map(range => file.tabs.find(({ title }) => range.startsWith(`'${title}'`)));
    const isHeader = i => ranges[i].endsWith('!1:1');
    if (tabs.includes(undefined)) return { status: 400, json: { error: 'Unable to parse range' } };
    const sheets = tabs.map(({ id, title, height, shownRows }, i) => ({
      properties: { sheetId: id, title, gridProperties: { rowCount: height } },
      data: [{ rowData: shownRows.slice(0, isHeader(i) ? 1 : undefined).map(row => ({ values: row.map(typedCell) })) }]
    }));
    return ok({ properties: { title: file.name }, developerMetadata: clone(file.marks ?? []), sheets });
  }

  #readMarked({ tabs }) {
    const marked = tabs.filter(tab => tab.marks.length);
    return {
      valueRanges: marked.map(({ title, height, rows, marks }) => ({
        valueRange: { range: `'${title}'!A1:AZ${height}`, values: clone(rows) },
        dataFilters: marks.map(({ metadataId }) => ({ developerMetadataLookup: { metadataId } }))
      }))
    };
  }

  #write(file, range, values) {
    const [, title, letters, row] = /^'(.*)'!([A-Z]+)(\d+)$/.exec(range);
    this.#tabNamed(file, title.replace(/''/g, "'")).put(Number(row) - 1, columnIndex(letters), values[0][0]);
  }

  #tabNamed({ tabs }, title) {
    const tab = tabs.find(item => item.title === title);
    if (!tab) throw new Error(`沒有「${title}」分頁`);
    return tab;
  }

  #apply(file, request) {
    const [[name, value]] = Object.entries(request);
    const tabOf = id => {
      const tab = file.tabs.find(item => item.id === id);
      if (!tab) throw new Error(`${name} 找不到分頁 ${id}`);
      return tab;
    };
    const actions = {
      addSheet: ({ properties }) => this.#addSheet(file, properties),
      deleteSheet: ({ sheetId }) => file.tabs.splice(file.tabs.indexOf(tabOf(sheetId)), 1),
      updateSheetProperties: ({ properties, fields }) => {
        if (fields.includes('title')) tabOf(properties.sheetId).title = properties.title;
      },
      createDeveloperMetadata: ({ developerMetadata: { metadataKey, metadataValue, location } }) => {
        const place = location.spreadsheet ? file : tabOf(location.sheetId);
        place.marks = [...(place.marks ?? []), { metadataId: this.nextId++, metadataKey, metadataValue }];
      },
      updateDeveloperMetadata: ({ dataFilters, developerMetadata }) => {
        const { metadataKey } = dataFilters[0].developerMetadataLookup;
        const ofFile = file.marks?.find(mark => mark.metadataKey === metadataKey);
        if (ofFile) return Object.assign(ofFile, developerMetadata);
        return Object.assign(tabOf(dataFilters[0].developerMetadataLookup.metadataLocation.sheetId).marks[0], {
          metadataValue: developerMetadata.metadataValue
        });
      },
      deleteDeveloperMetadata: ({ dataFilter }) => {
        const { metadataId } = dataFilter.developerMetadataLookup;
        file.tabs.forEach(tab => Object.assign(tab, { marks: tab.marks.filter(mark => mark.metadataId !== metadataId) }));
      },
      updateCells: ({ start, rows }) =>
        rows.forEach((row, y) =>
          row.values.forEach((cell, x) =>
            tabOf(start.sheetId).set((start.rowIndex || 0) + y, (start.columnIndex || 0) + x, contentOf(cell))
          )
        ),
      insertDimension: ({ range }) => this.#insert(tabOf(range.sheetId), range),
      deleteDimension: ({ range }) => tabOf(range.sheetId).rows.splice(range.startIndex, range.endIndex - range.startIndex),
      appendDimension: ({ sheetId, length }) => Object.assign(tabOf(sheetId), { height: tabOf(sheetId).height + length })
    };
    const isLook = [
      'repeatCell',
      'updateBorders',
      'updateDimensionProperties',
      'addConditionalFormatRule',
      'mergeCells',
      'addChart',
      'setDataValidation',
      'updateChartSpec'
    ].includes(name);
    if (!actions[name] && !isLook) throw new Error(`假的試算表不認得 ${name}`);
    actions[name]?.(value);
  }

  #addSheet(file, { sheetId, title, index, hidden = false, gridProperties = {} }) {
    if (file.tabs.some(tab => tab.title === title)) throw new Error(`「${title}」分頁重複了`);
    const tab = new FakeTab({ id: sheetId, title, height: gridProperties.rowCount });
    Object.assign(tab, { file, hidden });
    file.tabs.splice(index ?? file.tabs.length, 0, tab);
  }

  #insert(tab, { dimension, startIndex }) {
    if (dimension === 'ROWS') tab.rows.splice(startIndex, 0, []);
    else
      tab.rows.forEach(row => {
        while (row.length < startIndex) row.push('');
        row.splice(startIndex, 0, '');
      });
  }
}

const ok = json => ({ status: 200, json });
