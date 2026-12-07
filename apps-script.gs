const ORDER_SHEET = 'Orders';
const PAY_SHEET = 'Payments';
const SMS_SECRET = 'GAMETOPUP2026'; // এটি ফোনের SMS Forwarder অ্যাপে বসাতে হবে

function getSheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName(name);
  if (!s) {
    s = ss.insertSheet(name);
    s.appendRow(headers);
    s.setFrozenRows(1);
  }
  return s;
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// bKash, Nagad, Rocket SMS থেকে Amount ও TrxID বের করার ফাংশন
function parsePaymentSMS_(text) {
  const clean = String(text || '').replace(/,/g, '');
  const amtMatch = clean.match(/(?:Tk|BDT|received)\s*[:.]?\s*(\d+(?:\.\d+)?)/i);
  const trxMatch = clean.match(/(?:TrxID|TxnId|Transaction ID)\s*[:.]?\s*([A-Z0-9]{6,15})/i);
  return {
    amount: amtMatch ? parseFloat(amtMatch[1]) : 0,
    trx: trxMatch ? trxMatch[1].toUpperCase() : ''
  };
}

function doPost(e) {
  if (!e || !e.postData) return jsonOut_({ ok: false, msg: 'No data received' });
  let d;
  try {
    d = JSON.parse(e.postData.contents);
  } catch (err) {
    return jsonOut_({ ok: false, msg: 'Invalid JSON' });
  }

  const paySh = getSheet_(PAY_SHEET, ['Time', 'Sender', 'TrxID', 'Amount', 'Used', 'Order ID', 'Raw SMS']);

  // ১. ফোন থেকে SMS এলে তা Payments শিটে সেভ করা
  if (d.action === 'sms') {
    if (d.secret !== SMS_SECRET) return jsonOut_({ ok: false, msg: 'Unauthorized' });
    const parsed = parsePaymentSMS_(d.message);
    if (!parsed.trx || parsed.amount <= 0) {
      return jsonOut_({ ok: false, msg: 'Valid TrxID or Amount not found in SMS' });
    }
    const rows = paySh.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][2]).toUpperCase() === parsed.trx) {
        return jsonOut_({ ok: true, msg: 'Already recorded' });
      }
    }
    paySh.appendRow([new Date(), d.sender || 'SMS', parsed.trx, parsed.amount, 'NO', '', d.message]);
    return jsonOut_({ ok: true, trx: parsed.trx, amount: parsed.amount });
  }

  // ২. Used PC Game বিক্রির রিকোয়েস্ট
  const ordSh = getSheet_(ORDER_SHEET, ['Order ID', 'Time', 'Type', 'Game', 'Package', 'Price', 'Player ID', 'Name', 'Phone', 'Payment', 'TrxID', 'Status', 'Note']);
  if (d.type === 'SELL') {
    ordSh.appendRow([d.id, new Date(), d.type, d.game, d.pkg, d.price, d.playerId, d.name, d.phone, d.method, d.trx, 'Pending', 'Sell Request']);
    return jsonOut_({ ok: true });
  }

  // ৩. কাস্টমার অর্ডার ভেরিফিকেশন (Strict Check)
  const inputTrx = String(d.trx || '').trim().toUpperCase();
  const reqPrice = parseFloat(d.price) || 0;

  if (!inputTrx) {
    return jsonOut_({ ok: false, msg: 'Transaction ID din!' });
  }

  const pRows = paySh.getDataRange().getValues();
  let matchRowIndex = -1;
  let paidAmount = 0;
  let isUsed = false;

  for (let i = 1; i < pRows.length; i++) {
    if (String(pRows[i][2]).trim().toUpperCase() === inputTrx) {
      matchRowIndex = i + 1;
      paidAmount = parseFloat(pRows[i][3]) || 0;
      isUsed = String(pRows[i][4]).toUpperCase() === 'YES';
      break;
    }
  }

  if (matchRowIndex === -1) {
    return jsonOut_({
      ok: false,
      msg: '❌ ভুল Transaction ID! এই TrxID-তে কোনো পেমেন্ট পাওয়া যায়নি। টাকা পাঠিয়ে থাকলে ১০ সেকেন্ড পর আবার চেষ্টা করুন।'
    });
  }

  if (isUsed) {
    return jsonOut_({
      ok: false,
      msg: '❌ এই Transaction ID আগেই একবার ব্যবহার করা হয়েছে!'
    });
  }

  if (paidAmount < reqPrice) {
    return jsonOut_({
      ok: false,
      msg: `❌ কম টাকা পাঠানো হয়েছে! প্যাকেজের দাম ৳${reqPrice}, কিন্তু আপনি পাঠিয়েছেন ৳${paidAmount}।`
    });
  }

  paySh.getRange(matchRowIndex, 5).setValue('YES');
  paySh.getRange(matchRowIndex, 6).setValue(d.id);

  ordSh.appendRow([d.id, new Date(), d.type, d.game, d.pkg, reqPrice, d.playerId, d.name, d.phone, d.method, inputTrx, 'Paid (Verified)', `Paid: ৳${paidAmount}`]);

  try {
    MailApp.sendEmail(
      Session.getEffectiveUser().getEmail(),
      `✅ Verified Order: ${d.id} (${d.game})`,
      `Order ID: ${d.id}\nGame: ${d.game}\nPackage: ${d.pkg}\nPrice: ৳${reqPrice} (Paid: ৳${paidAmount})\nPlayer ID: ${d.playerId}\nName: ${d.name}\nPhone: ${d.phone}\nMethod: ${d.method}\nTrxID: ${inputTrx}`
    );
  } catch (err) {}

  return jsonOut_({ ok: true, status: 'Paid (Verified)' });
}

function doGet(e) {
  const p = (e && e.parameter) || {};

  // ওয়েবসাইট থেকে অর্ডার ভেরিফিকেশন রিকোয়েস্ট এলে (CORS ছাড়া)
  if (p.action === 'placeOrder' && p.data) {
    return doPost({ postData: { contents: p.data } });
  }

  // অর্ডার ট্র্যাকিং স্ট্যাটাস
  const id = String(p.id || '').trim().toUpperCase();
  const r = getSheet_(ORDER_SHEET, []).getDataRange().getValues();
  let out = { found: false };
  for (let i = 1; i < r.length; i++) {
    if (String(r[i][0]).toUpperCase() === id) {
      out = { found: true, game: r[i][3], pkg: r[i][4], status: r[i][11], note: r[i][12] };
      break;
    }
  }
  return jsonOut_(out);
}