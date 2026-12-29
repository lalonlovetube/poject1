/**
 * GAMESHOP — Google Apps Script Backend (Phase 1A: Hardened Payment & TrxID Protection)
 *
 * Script Properties REQUIRED (Project Settings -> Script Properties):
 *   - ADMIN_PASS       : Admin password (min 8 chars recommended)
 *   - SMS_SECRET       : Secret shared with SMS forwarder app
 *   - ALLOWED_SENDERS  : Comma-separated exact SMS sender names (e.g. "NAGAD,16167")
 *
 * Never hardcode passwords, secrets, or tokens in this file.
 * After updating this file, always deploy a new version:
 *   Deploy > Manage deployments > Edit > New version
 */

var SHEET_ORDERS = 'Orders';
var SHEET_PAYMENTS = 'Payments';
var SHEET_STORE = 'StoreData';

var MAX_FAILED_PER_PHONE = 5;
var MAX_FAILED_GLOBAL = 60;
var RATE_LIMIT_SECONDS = 600; // 10 minutes

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getProps() {
  return PropertiesService.getScriptProperties();
}

function getRequiredProp(key) {
  var val = getProps().getProperty(key);
  return val ? String(val).trim() : '';
}

function hasRequiredConfig() {
  return Boolean(
    getRequiredProp('ADMIN_PASS') &&
    getRequiredProp('SMS_SECRET') &&
    getRequiredProp('ALLOWED_SENDERS')
  );
}

function safeCell(val) {
  var s = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@]/.test(s)) {
    return "'" + s;
  }
  return s;
}

function normalizeTrx(trx) {
  return String(trx || '').trim().toUpperCase();
}

function isValidTrxFormat(trx) {
  return /^[A-Z0-9]{6,15}$/.test(trx);
}

function isValidPhone(phone) {
  return /^01\d{9}$/.test(String(phone || '').trim());
}

function isValidEmail(email) {
  var e = String(email || '').trim();
  if (!e) return true; // optional if blank
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
}

function getAllowedSenders() {
  var raw = getRequiredProp('ALLOWED_SENDERS');
  if (!raw) return [];
  return raw.split(',').map(function(s) { return s.trim().toUpperCase(); }).filter(Boolean);
}

function isRateLimited(phone) {
  var cache = CacheService.getScriptCache();
  var gCount = parseInt(cache.get('fail_global') || '0', 10);
  if (gCount >= MAX_FAILED_GLOBAL) {
    return { limited: true, error: 'Too many failed attempts globally. Please try again later.' };
  }
  if (phone) {
    var pCount = parseInt(cache.get('fail_phone_' + phone) || '0', 10);
    if (pCount >= MAX_FAILED_PER_PHONE) {
      return { limited: true, error: 'Too many failed TrxID attempts for this phone. Blocked for 10 minutes.' };
    }
  }
  return { limited: false };
}

function recordFailedAttempt(phone) {
  var cache = CacheService.getScriptCache();
  var gCount = parseInt(cache.get('fail_global') || '0', 10) + 1;
  cache.put('fail_global', String(gCount), RATE_LIMIT_SECONDS);
  if (phone) {
    var pKey = 'fail_phone_' + phone;
    var pCount = parseInt(cache.get(pKey) || '0', 10) + 1;
    cache.put(pKey, String(pCount), RATE_LIMIT_SECONDS);
  }
}

function getStoreDataObject(ss) {
  var sh = ss.getSheetByName(SHEET_STORE);
  if (!sh) return null;
  var raw = sh.getRange(1, 1).getValue();
  if (!raw) return null;
  try {
    return JSON.parse(String(raw));
  } catch (err) {
    return null;
  }
}

function findServerPackagePrice(storeObj, gameTitle, pkgName) {
  if (!storeObj || !Array.isArray(storeObj.categories)) {
    return { ok: false, error: 'StoreData has no prices configured. Please press Publish Live in the admin app.' };
  }
  var gTarget = String(gameTitle || '').trim().toLowerCase();
  var pTarget = String(pkgName || '').trim().toLowerCase();
  var foundAnyPrice = false;

  for (var i = 0; i < storeObj.categories.length; i++) {
    var cat = storeObj.categories[i];
    if (!cat || cat.active === false) continue;
    var items = cat.items || cat.games || [];
    for (var j = 0; j < items.length; j++) {
      var item = items[j];
      if (!item) continue;
      var itemTitle = String(item.title || item.name || '').trim().toLowerCase();
      if (itemTitle === gTarget) {
        if (item.stock === 'out_of_stock' || item.inStock === false) {
          return { ok: false, error: 'This game/item is currently out of stock.' };
        }
        var pkgs = item.packages || item.options || [];
        for (var k = 0; k < pkgs.length; k++) {
          var pkg = pkgs[k];
          if (!pkg) continue;
          if (pkg.price !== undefined && pkg.price !== null && pkg.price !== '') {
            foundAnyPrice = true;
          }
          var pName = String(pkg.name || pkg.title || '').trim().toLowerCase();
          if (pName === pTarget) {
            if (pkg.stock === 'out_of_stock' || pkg.inStock === false) {
              return { ok: false, error: 'Selected package is out of stock.' };
            }
            var serverPrice = Number(pkg.price);
            if (!isFinite(serverPrice) || serverPrice <= 0) {
              return { ok: false, error: 'Invalid server price for selected package.' };
            }
            return { ok: true, price: serverPrice };
          }
        }
        return { ok: false, error: 'Package not found for the selected game.' };
      }
      if (Array.isArray(item.packages)) {
        for (var m = 0; m < item.packages.length; m++) {
          if (item.packages[m] && item.packages[m].price > 0) foundAnyPrice = true;
        }
      }
    }
  }

  if (!foundAnyPrice) {
    return { ok: false, error: 'StoreData has no prices configured. Please press Publish Live in the admin app.' };
  }
  return { ok: false, error: 'Unknown game or package.' };
}

/**
 * Parses incoming payment SMS.
 * Currently ONLY Nagad is enabled (per user-provided sample).
 * Other methods (bKash, Rocket) remain disabled until samples are provided.
 */
function parseIncomingPaymentSms(senderName, smsText) {
  var allowed = getAllowedSenders();
  var normalizedSender = String(senderName || '').trim().toUpperCase();
  if (!normalizedSender || allowed.indexOf(normalizedSender) === -1) {
    return { ok: false, error: 'Unauthorized SMS sender.' };
  }

  var text = String(smsText || '').replace(/\r\n/g, '\n').trim();
  if (!text) {
    return { ok: false, error: 'Empty SMS body.' };
  }

  // Reject outgoing / promo messages immediately
  if (/(Send Money|Cash Out|Payment successful|You have sent|Recharge|Offer|Bonus|Discount)/i.test(text) &&
      !/^Money Received\./i.test(text)) {
    return { ok: false, error: 'SMS is not an incoming received-money message.' };
  }

  // Nagad "Money Received." multiline format:
  // Money Received.
  // Amount: Tk 950.00
  // Sender: 01XXXXXXXXX
  // Ref: N/A
  // TxnID: XXXXXXXX
  // Balance: Tk XXX.XX
  // 20/09/2026 22:10
  var isNagadReceived = /^Money Received\./i.test(text);
  if (isNagadReceived) {
    var amtMatch = text.match(/^Amount:\s*Tk\s*([0-9]+(?:\.[0-9]{1,2})?)/im);
    var senderMatch = text.match(/^Sender:\s*(01\d{9})/im);
    var trxMatch = text.match(/^TxnID:\s*([A-Za-z0-9]{8})\b/im);

    if (!amtMatch || !trxMatch) {
      return { ok: false, error: 'Nagad SMS missing Amount or valid 8-char TxnID.' };
    }

    var amount = Number(amtMatch[1]);
    var trx = normalizeTrx(trxMatch[1]);
    if (!isFinite(amount) || amount <= 0 || !isValidTrxFormat(trx)) {
      return { ok: false, error: 'Invalid amount or TxnID parsed from Nagad SMS.' };
    }

    return {
      ok: true,
      method: 'Nagad',
      amount: amount,
      senderPhone: senderMatch ? senderMatch[1] : '',
      trx: trx,
      raw: text
    };
  }

  return { ok: false, error: 'Unsupported SMS format. Only Nagad Money Received is currently enabled.' };
}

function handleGet(e) {
  if (!hasRequiredConfig()) {
    return jsonOut({ ok: false, error: 'Server is not configured. Missing Script Properties.' });
  }

  var params = (e && e.parameter) ? e.parameter : {};
  var action = String(params.action || '').trim();
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  if (action === 'store') {
    var store = getStoreDataObject(ss);
    return jsonOut({ ok: true, data: store || {} });
  }

  if (action === 'orders') {
    var pass = String(params.pass || '');
    if (pass !== getRequiredProp('ADMIN_PASS')) {
      return jsonOut({ ok: false, error: 'Unauthorized' });
    }
    var sh = ss.getSheetByName(SHEET_ORDERS);
    if (!sh) return jsonOut({ ok: true, orders: [] });
    var rows = sh.getDataRange().getValues();
    if (rows.length <= 1) return jsonOut({ ok: true, orders: [] });
    var headers = rows[0];
    var list = [];
    for (var i = 1; i < rows.length; i++) {
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        obj[String(headers[c])] = rows[i][c];
      }
      list.push(obj);
    }
    return jsonOut({ ok: true, orders: list });
  }

  if (params.id && !action) {
    var targetId = String(params.id).trim();
    var osh = ss.getSheetByName(SHEET_ORDERS);
    if (!osh) return jsonOut({ ok: false, error: 'Order not found' });
    var orows = osh.getDataRange().getValues();
    var oheaders = orows[0] || [];
    for (var r = 1; r < orows.length; r++) {
      if (String(orows[r][0]).trim() === targetId) {
        var found = {};
        for (var k = 0; k < oheaders.length; k++) {
          found[String(oheaders[k])] = orows[r][k];
        }
        return jsonOut({ ok: true, order: found });
      }
    }
    return jsonOut({ ok: false, error: 'Order not found' });
  }

  if (action === 'placeOrder' && params.data) {
    try {
      var payload = JSON.parse(params.data);
      return jsonOut(processOrderPlacement(ss, payload));
    } catch (err) {
      return jsonOut({ ok: false, error: 'Invalid order data JSON' });
    }
  }

  return jsonOut({ ok: false, error: 'Unknown GET action' });
}

function doGet(e) {
  return handleGet(e);
}

function doPost(e) {
  if (!hasRequiredConfig()) {
    return jsonOut({ ok: false, error: 'Server is not configured. Missing Script Properties.' });
  }

  var body = {};
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
  } catch (err) {
    return jsonOut({ ok: false, error: 'Invalid JSON body' });
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var action = String(body.action || '').trim();

  if (action === 'saveStore') {
    if (String(body.pass || '') !== getRequiredProp('ADMIN_PASS')) {
      return jsonOut({ ok: false, error: 'Unauthorized' });
    }
    var stSheet = ss.getSheetByName(SHEET_STORE);
    if (!stSheet) stSheet = ss.insertSheet(SHEET_STORE);
    stSheet.getRange(1, 1).setValue(JSON.stringify(body.data || body.store || {}));
    SpreadsheetApp.flush();
    return jsonOut({ ok: true, msg: 'Store data saved.' });
  }

  if (action === 'updateOrder') {
    if (String(body.pass || '') !== getRequiredProp('ADMIN_PASS')) {
      return jsonOut({ ok: false, error: 'Unauthorized' });
    }
    var ordSheet = ss.getSheetByName(SHEET_ORDERS);
    if (!ordSheet) return jsonOut({ ok: false, error: 'Orders sheet missing' });
    var rows = ordSheet.getDataRange().getValues();
    var targetId = String(body.id || '').trim();
    for (var i = 1; i < rows.length; i++) {
      if (String(rows[i][0]).trim() === targetId) {
        if (body.status !== undefined) ordSheet.getRange(i + 1, 12).setValue(safeCell(body.status));
        if (body.note !== undefined) ordSheet.getRange(i + 1, 13).setValue(safeCell(body.note));
        SpreadsheetApp.flush();
        return jsonOut({ ok: true, msg: 'Order updated.' });
      }
    }
    return jsonOut({ ok: false, error: 'Order not found.' });
  }

  if (action === 'changePassword') {
    var currentPass = String(body.pass || '');
    var newPass = String(body.newPass || '');
    if (currentPass !== getRequiredProp('ADMIN_PASS')) {
      return jsonOut({ ok: false, error: 'Current password is incorrect.' });
    }
    if (newPass.length < 8) {
      return jsonOut({ ok: false, error: 'New password must be at least 8 characters.' });
    }
    getProps().setProperty('ADMIN_PASS', newPass);
    return jsonOut({ ok: true, changed: true, msg: 'Password updated.' });
  }

  if (action === 'sms') {
    if (String(body.secret || '') !== getRequiredProp('SMS_SECRET')) {
      return jsonOut({ ok: false, error: 'Unauthorized SMS secret.' });
    }
    var parsed = parseIncomingPaymentSms(body.sender, body.message || body.text || body.sms);
    if (!parsed.ok) {
      return jsonOut({ ok: false, error: parsed.error });
    }
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var pSheet = ss.getSheetByName(SHEET_PAYMENTS);
      if (!pSheet) {
        pSheet = ss.insertSheet(SHEET_PAYMENTS);
        pSheet.appendRow(['TrxID', 'Method', 'Amount', 'SenderPhone', 'Used', 'OrderID', 'Time']);
      }
      var pRows = pSheet.getDataRange().getValues();
      for (var r = 1; r < pRows.length; r++) {
        if (normalizeTrx(pRows[r][0]) === parsed.trx) {
          return jsonOut({ ok: true, duplicate: true, msg: 'TrxID already recorded.' });
        }
      }
      pSheet.appendRow([
        safeCell(parsed.trx),
        safeCell(parsed.method),
        parsed.amount,
        safeCell(parsed.senderPhone),
        'NO',
        '',
        new Date().toISOString()
      ]);
      SpreadsheetApp.flush();
      return jsonOut({ ok: true, trx: parsed.trx, amount: parsed.amount, method: parsed.method });
    } finally {
      lock.releaseLock();
    }
  }

  // Default: order placement with no action
  return jsonOut(processOrderPlacement(ss, body));
}

function processOrderPlacement(ss, payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Invalid order payload.' };
  }

  var id = String(payload.id || '').trim();
  var type = String(payload.type || 'TOPUP').trim().toUpperCase();
  var game = String(payload.game || '').trim();
  var pkg = String(payload.pkg || '').trim();
  var playerId = String(payload.playerId || '').trim();
  var name = String(payload.name || '').trim();
  var phone = String(payload.phone || '').trim();
  var email = String(payload.email || '').trim();
  var method = String(payload.method || '').trim();
  var trx = normalizeTrx(payload.trx);
  var time = String(payload.time || new Date().toISOString()).trim();

  if (!id) return { ok: false, error: 'Order ID is required.' };
  if (!name) return { ok: false, error: 'Name is required.' };
  if (!isValidPhone(phone)) return { ok: false, error: 'Invalid phone number. Use 01XXXXXXXXX.' };
  if (!isValidEmail(email)) return { ok: false, error: 'Invalid email address.' };

  var isSell = (type === 'SELL');
  var finalPrice = Number(payload.price) || 0;

  if (!isSell) {
    // Rate limit check before TrxID lookup
    var rl = isRateLimited(phone);
    if (rl.limited) {
      return { ok: false, error: rl.error };
    }

    if (!isValidTrxFormat(trx)) {
      recordFailedAttempt(phone);
      return { ok: false, error: 'Invalid TrxID format. Use 6-15 letters/digits.' };
    }

    // Never trust client price: look up server price in StoreData
    var storeObj = getStoreDataObject(ss);
    var priceRes = findServerPackagePrice(storeObj, game, pkg);
    if (!priceRes.ok) {
      return { ok: false, error: priceRes.error };
    }
    finalPrice = priceRes.price;
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var oSheet = ss.getSheetByName(SHEET_ORDERS);
    if (!oSheet) {
      oSheet = ss.insertSheet(SHEET_ORDERS);
      oSheet.appendRow(['ID', 'Type', 'Game', 'Pkg', 'Price', 'PlayerID', 'Name', 'Phone', 'Email', 'Method', 'TrxID', 'Status', 'Note', 'Time']);
    }
    var oRows = oSheet.getDataRange().getValues();

    // Check duplicate Order ID (idempotent if same ID + same TrxID) and TrxID reuse in Orders
    for (var i = 1; i < oRows.length; i++) {
      var existingId = String(oRows[i][0] || '').trim();
      var existingTrx = normalizeTrx(oRows[i][10]);
      if (existingId === id) {
        if (!isSell && existingTrx === trx) {
          return { ok: true, id: id, duplicate: true, msg: 'Order already received.' };
        }
        if (isSell) {
          return { ok: true, id: id, duplicate: true, msg: 'Sell request already received.' };
        }
        return { ok: false, error: 'Duplicate Order ID.' };
      }
      if (!isSell && existingTrx && existingTrx === trx) {
        recordFailedAttempt(phone);
        return { ok: false, error: 'TrxID has already been used in another order.' };
      }
    }

    if (!isSell) {
      var pSheet = ss.getSheetByName(SHEET_PAYMENTS);
      if (!pSheet) {
        recordFailedAttempt(phone);
        return { ok: false, error: 'Payments sheet not found.' };
      }
      var pRows = pSheet.getDataRange().getValues();
      var matchRowIndex = -1;
      var paidAmount = 0;

      for (var r = 1; r < pRows.length; r++) {
        var rowTrx = normalizeTrx(pRows[r][0]);
        if (rowTrx === trx) {
          var isUsed = String(pRows[r][4] || '').trim().toUpperCase() === 'YES';
          if (isUsed) {
            recordFailedAttempt(phone);
            return { ok: false, error: 'TrxID has already been used.' };
          }
          matchRowIndex = r + 1;
          paidAmount = Number(pRows[r][2]) || 0;
          break;
        }
      }

      if (matchRowIndex === -1) {
        recordFailedAttempt(phone);
        return { ok: false, error: 'TrxID not found in Payments.' };
      }

      if (paidAmount < finalPrice) {
        recordFailedAttempt(phone);
        return { ok: false, error: 'Underpayment detected. Paid Tk ' + paidAmount + ', required Tk ' + finalPrice + '.' };
      }

      // Mark payment as used atomically inside lock
      pSheet.getRange(matchRowIndex, 5).setValue('YES');
      pSheet.getRange(matchRowIndex, 6).setValue(safeCell(id));
    }

    oSheet.appendRow([
      safeCell(id),
      safeCell(type),
      safeCell(game),
      safeCell(pkg),
      finalPrice,
      safeCell(playerId),
      safeCell(name),
      safeCell(phone),
      safeCell(email),
      safeCell(method),
      safeCell(trx),
      'Pending',
      '',
      safeCell(time)
    ]);

    SpreadsheetApp.flush();
    return { ok: true, id: id, price: finalPrice, msg: 'Order placed successfully.' };
  } finally {
    lock.releaseLock();
  }
}
