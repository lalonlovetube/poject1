/**
 * Mocked Sheets unit tests for Phase 1A (apps-script.gs).
 * Run in Node.js:  node tests/apps-script.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function createMockEnv(propsInit, storeObj, initialPayments = [], initialOrders = []) {
  const props = { ...propsInit };
  const cache = {};
  const sheets = {
    StoreData: {
      rows: [[JSON.stringify(storeObj)]],
      getRange(r, c) {
        return {
          getValue: () => (this.rows[r - 1] ? this.rows[r - 1][c - 1] : ''),
          setValue: (v) => {
            if (!this.rows[r - 1]) this.rows[r - 1] = [];
            this.rows[r - 1][c - 1] = v;
          }
        };
      },
      getDataRange() { return { getValues: () => this.rows }; }
    },
    Payments: {
      rows: [['TrxID', 'Method', 'Amount', 'SenderPhone', 'Used', 'OrderID', 'Time'], ...initialPayments],
      appendRow(row) { this.rows.push(row); },
      getRange(r, c) {
        return {
          getValue: () => this.rows[r - 1][c - 1],
          setValue: (v) => { this.rows[r - 1][c - 1] = v; }
        };
      },
      getDataRange() { return { getValues: () => this.rows }; }
    },
    Orders: {
      rows: [['ID', 'Type', 'Game', 'Pkg', 'Price', 'PlayerID', 'Name', 'Phone', 'Email', 'Method', 'TrxID', 'Status', 'Note', 'Time'], ...initialOrders],
      appendRow(row) { this.rows.push(row); },
      getRange(r, c) {
        return {
          getValue: () => this.rows[r - 1][c - 1],
          setValue: (v) => { this.rows[r - 1][c - 1] = v; }
        };
      },
      getDataRange() { return { getValues: () => this.rows }; }
    }
  };

  let locked = false;
  const sandbox = {
    console,
    Date,
    Number,
    String,
    Boolean,
    Array,
    JSON,
    RegExp,
    parseInt,
    isFinite,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => props[k] || null,
        setProperty: (k, v) => { props[k] = String(v); }
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => cache[k] || null,
        put: (k, v) => { cache[k] = String(v); }
      })
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => { locked = true; },
        releaseLock: () => { locked = false; }
      })
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (name) => sheets[name] || null,
        insertSheet: (name) => {
          sheets[name] = { rows: [], appendRow(r) { this.rows.push(r); }, getDataRange() { return { getValues: () => this.rows }; }, getRange(r, c) { return { getValue: () => this.rows[r-1][c-1], setValue: (v) => { this.rows[r-1][c-1] = v; } }; } };
          return sheets[name];
        }
      }),
      flush: () => {}
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        _txt: txt,
        setMimeType() { return { getContent: () => txt }; }
      })
    }
  };

  const code = fs.readFileSync(path.join(__dirname, '..', 'apps-script.gs'), 'utf8');
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return { sandbox, sheets, props, cache };
}

const sampleStore = {
  categories: [
    {
      active: true,
      items: [
        {
          title: 'Free Fire',
          stock: 'in_stock',
          packages: [{ name: '115 Diamonds', price: 100, stock: 'in_stock' }]
        }
      ]
    }
  ]
};

const baseProps = {
  ADMIN_PASS: 'AdminPass123',
  SMS_SECRET: 'SmsSecret456',
  ALLOWED_SENDERS: 'NAGAD'
};

function post(env, body) {
  const res = env.sandbox.doPost({ postData: { contents: JSON.stringify(body) } });
  return JSON.parse(res.getContent());
}

// 1. Fake TrxID
{
  const env = createMockEnv(baseProps, sampleStore);
  const res = post(env, { id: 'O1', game: 'Free Fire', pkg: '115 Diamonds', price: 100, playerId: '123', name: 'Test', phone: '01711111111', email: 'a@b.com', method: 'Nagad', trx: 'FAKE1234' });
  assert.strictEqual(res.ok, false);
  assert.match(res.error, /not found/i);
}

// 2. Reused TrxID
{
  const env = createMockEnv(baseProps, sampleStore, [['ABCD1234', 'Nagad', 100, '01711111111', 'YES', 'O0', '']]);
  const res = post(env, { id: 'O2', game: 'Free Fire', pkg: '115 Diamonds', price: 100, playerId: '123', name: 'Test', phone: '01711111111', email: 'a@b.com', method: 'Nagad', trx: 'ABCD1234' });
  assert.strictEqual(res.ok, false);
  assert.match(res.error, /already been used/i);
}

// 3. Two requests with one TrxID (first wins, second rejected; same ID+TrxID is idempotent)
{
  const env = createMockEnv(baseProps, sampleStore, [['ABCD1234', 'Nagad', 100, '01711111111', 'NO', '', '']]);
  const r1 = post(env, { id: 'O3', game: 'Free Fire', pkg: '115 Diamonds', price: 100, playerId: '123', name: 'Test', phone: '01711111111', email: 'a@b.com', method: 'Nagad', trx: 'ABCD1234' });
  assert.strictEqual(r1.ok, true);
  const rRetry = post(env, { id: 'O3', game: 'Free Fire', pkg: '115 Diamonds', price: 100, playerId: '123', name: 'Test', phone: '01711111111', email: 'a@b.com', method: 'Nagad', trx: 'ABCD1234' });
  assert.strictEqual(rRetry.ok, true);
  assert.strictEqual(rRetry.duplicate, true);
  const r2 = post(env, { id: 'O4', game: 'Free Fire', pkg: '115 Diamonds', price: 100, playerId: '123', name: 'Test', phone: '01711111111', email: 'a@b.com', method: 'Nagad', trx: 'ABCD1234' });
  assert.strictEqual(r2.ok, false);
}

// 4. Changed price (client sends 1, server uses 100 and rejects underpayment)
{
  const env = createMockEnv(baseProps, sampleStore, [['LOW12345', 'Nagad', 10, '01711111111', 'NO', '', '']]);
  const res = post(env, { id: 'O5', game: 'Free Fire', pkg: '115 Diamonds', price: 1, playerId: '123', name: 'Test', phone: '01711111111', email: 'a@b.com', method: 'Nagad', trx: 'LOW12345' });
  assert.strictEqual(res.ok, false);
  assert.match(res.error, /Underpayment/i);
}

// 5. Fake SMS sender
{
  const env = createMockEnv(baseProps, sampleStore);
  const res = post(env, {
    action: 'sms',
    secret: 'SmsSecret456',
    sender: 'UNKNOWN',
    message: 'Money Received.\nAmount: Tk 950.00\nSender: 01711111111\nRef: N/A\nTxnID: AB12CD34\nBalance: Tk 999.00'
  });
  assert.strictEqual(res.ok, false);
  assert.match(res.error, /Unauthorized SMS sender/i);
}

// 6. Outgoing SMS rejected
{
  const env = createMockEnv(baseProps, sampleStore);
  const res = post(env, {
    action: 'sms',
    secret: 'SmsSecret456',
    sender: 'NAGAD',
    message: 'Cash Out Tk 500.00 successful.'
  });
  assert.strictEqual(res.ok, false);
}

// 7. Valid Nagad incoming SMS accepted
{
  const env = createMockEnv(baseProps, sampleStore);
  const res = post(env, {
    action: 'sms',
    secret: 'SmsSecret456',
    sender: 'NAGAD',
    message: 'Money Received.\nAmount: Tk 950.00\nSender: 01711111111\nRef: N/A\nTxnID: AB12CD34\nBalance: Tk 999.00\n20/09/2026 22:10'
  });
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.trx, 'AB12CD34');
  assert.strictEqual(res.amount, 950);
}

console.log('All Phase 1A mocked-Sheets tests passed!');
