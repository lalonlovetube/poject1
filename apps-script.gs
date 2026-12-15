const ORDER_SHEET = 'Orders';
const PAY_SHEET = 'Payments';
const STORE_SHEET = 'StoreData';
const SMS_SECRET = 'GAMETOPUP2026'; // এটি ফোনের SMS Forwarder অ্যাপে বসাতে হবে
const ADMIN_PASS = 'admin123'; // অ্যাডমিন প্যানেলের পাসওয়ার্ড (প্রয়োজনে পরিবর্তন করুন)

const ORDER_HEADERS = [
  'Order ID', 'Time', 'Type', 'Game', 'Package', 'Price',
  'Player ID', 'Name', 'Phone', 'Email', 'Payment', 'TrxID', 'Status', 'Note'
];

function getSheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName(name);
  if (!s) {
    s = ss.insertSheet(name);
    if (headers && headers.length) {
      s.appendRow(headers);
      s.setFrozenRows(1);
    }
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

// কাস্টমারকে ইমেইল পাঠানোর হেল্পার ফাংশন
function sendCustomerEmail_(toEmail, subject, body) {
  if (!toEmail || String(toEmail).indexOf('@') === -1) return;
  try {
    MailApp.sendEmail({
      to: String(toEmail).trim(),
      subject: subject,
      body: body
    });
  } catch (err) {}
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

  // ২. অ্যাডমিন প্যানেল থেকে অর্ডার স্ট্যাটাস আপডেট করা (Completed হলে কাস্টমারকে ইমেইল যাবে)
  if (d.action === 'updateOrder') {
    if (d.pass !== ADMIN_PASS) return jsonOut_({ ok: false, error: 'Unauthorized' });
    const ordSh = getSheet_(ORDER_SHEET, ORDER_HEADERS);
    const rows = ordSh.getDataRange().getValues();
    const targetId = String(d.id || '').trim().toUpperCase();

    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]).trim().toUpperCase() === targetId) {
        const prevStatus = String(rows[i][12] || '');
        const newStatus = String(d.status || prevStatus);
        const note = String(d.note || '');

        ordSh.getRange(i + 1, 13).setValue(newStatus);
        ordSh.getRange(i + 1, 14).setValue(note);

        // যদি স্ট্যাটাস Completed করা হয় তবে কাস্টমারকে "Order Complete" ইমেইল পাঠানো
        if (newStatus === 'Completed' && prevStatus !== 'Completed') {
          const customerEmail = rows[i][9];
          const completeBody =
            `আসসালামু আলাইকুম ${rows[i][7]},\n\n` +
            `আপনার অর্ডারটি সফলভাবে কমপ্লিট (Order Complete) করা হয়েছে! আমাদের সাথে থাকার জন্য ধন্যবাদ।\n\n` +
            `--- অর্ডারের সাধারণ তথ্য ---\n` +
            `Order ID: ${rows[i][0]}\n` +
            `Game: ${rows[i][3]}\n` +
            `Package: ${rows[i][4]}\n` +
            `Player UID / ID: ${rows[i][6]}\n` +
            `Phone Number: ${rows[i][8]}\n` +
            `Payment Method: ${rows[i][10]}\n` +
            `Transaction ID (TrxID): ${rows[i][11]}\n` +
            `Amount: ৳${rows[i][5]}\n` +
            `Status: Completed\n` +
            (note ? `Note: ${note}\n` : '');

          sendCustomerEmail_(customerEmail, 'Order Complete', completeBody);
        }
        return jsonOut_({ ok: true });
      }
    }
    return jsonOut_({ ok: false, error: 'Order not found' });
  }

  // ৩. অ্যাডমিন প্যানেল থেকে গেম, প্রাইস ও সেটিংস সেভ করা
  if (d.action === 'saveStore') {
    if (d.pass !== ADMIN_PASS) return jsonOut_({ ok: false, error: 'Unauthorized' });
    const stSh = getSheet_(STORE_SHEET, ['Key', 'Value']);
    const data = stSh.getDataRange().getValues();
    const upsert = (key, val) => {
      if (val === undefined) return;
      const str = JSON.stringify(val);
      for (let i = 1; i < data.length; i++) {
        if (data[i][0] === key) {
          stSh.getRange(i + 1, 2).setValue(str);
          return;
        }
      }
      stSh.appendRow([key, str]);
    };
    upsert('categories', d.categories);
    upsert('sections', d.sections);
    upsert('settings', d.settings);
    return jsonOut_({ ok: true });
  }

  // ৪. Used PC Game বিক্রির রিকোয়েস্ট
  const ordSh = getSheet_(ORDER_SHEET, ORDER_HEADERS);
  if (d.type === 'SELL') {
    ordSh.appendRow([
      d.id, new Date(), d.type, d.game, d.pkg, d.price,
      d.playerId, d.name, d.phone, d.email || '', d.method, d.trx, 'Pending', 'Sell Request'
    ]);
    return jsonOut_({ ok: true });
  }

  // ৫. কাস্টমার অর্ডার ভেরিফিকেশন ও প্লেস করা
  const inputTrx = String(d.trx || '').trim().toUpperCase();
  const reqPrice = parseFloat(d.price) || 0;
  const customerEmail = String(d.email || '').trim();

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

  ordSh.appendRow([
    d.id, new Date(), d.type, d.game, d.pkg, reqPrice,
    d.playerId, d.name, d.phone, customerEmail, d.method, inputTrx, 'Pending', `Paid: ৳${paidAmount}`
  ]);

  // কাস্টমারের কাছে "Order Place Complete" হেডারে ইমেইল পাঠানো
  const placeEmailBody =
    `আসসালামু আলাইকুম ${d.name},\n\n` +
    `আপনার অর্ডার প্লেস কমপ্লিট হয়েছে! অনুগ্রহ করে অর্ডারটি কমপ্লিট হওয়া পর্যন্ত অপেক্ষা করুন। অর্ডার কমপ্লিট হলে আপনাকে আরেকটি ইমেইলের মাধ্যমে জানিয়ে দেওয়া হবে।\n\n` +
    `--- আপনার অর্ডারের বিস্তারিত তথ্য ---\n` +
    `Order ID: ${d.id}\n` +
    `Game: ${d.game}\n` +
    `Package: ${d.pkg}\n` +
    `Player UID / ID: ${d.playerId}\n` +
    `Name: ${d.name}\n` +
    `Phone Number: ${d.phone}\n` +
    `Email: ${customerEmail}\n` +
    `Payment Method: ${d.method}\n` +
    `Transaction ID (TrxID): ${inputTrx}\n` +
    `Amount Paid: ৳${paidAmount}\n` +
    `Status: Pending (অপেক্ষা করুন)\n`;

  sendCustomerEmail_(customerEmail, 'Order Place Complete', placeEmailBody);

  // অ্যাডমিনকে নোটিফিকেশন ইমেইল
  try {
    MailApp.sendEmail(
      Session.getEffectiveUser().getEmail(),
      `✅ New Order Placed: ${d.id} (${d.game})`,
      `Order ID: ${d.id}\nGame: ${d.game}\nPackage: ${d.pkg}\nPrice: ৳${reqPrice} (Paid: ৳${paidAmount})\nPlayer ID: ${d.playerId}\nName: ${d.name}\nPhone: ${d.phone}\nEmail: ${customerEmail}\nMethod: ${d.method}\nTrxID: ${inputTrx}`
    );
  } catch (err) {}

  return jsonOut_({ ok: true, status: 'Pending' });
}

function doGet(e) {
  const p = (e && e.parameter) || {};

  // অ্যাডমিন প্যানেলের জন্য সব অর্ডার লিস্ট
  if (p.action === 'orders') {
    if (p.pass !== ADMIN_PASS) return jsonOut_({ ok: false, error: 'Unauthorized' });
    const rows = getSheet_(ORDER_SHEET, ORDER_HEADERS).getDataRange().getValues();
    const orders = [];
    for (let i = rows.length - 1; i >= 1; i--) {
      orders.push({
        id: rows[i][0],
        time: rows[i][1],
        type: rows[i][2],
        game: rows[i][3],
        pkg: rows[i][4],
        price: rows[i][5],
        playerId: rows[i][6],
        name: rows[i][7],
        phone: rows[i][8],
        email: rows[i][9],
        method: rows[i][10],
        trx: rows[i][11],
        status: rows[i][12],
        note: rows[i][13]
      });
    }
    return jsonOut_({ ok: true, orders: orders });
  }

  // স্টোর ডাটা (গেম, প্রাইস, সেটিংস) লোড করা
  if (p.action === 'store') {
    const rows = getSheet_(STORE_SHEET, ['Key', 'Value']).getDataRange().getValues();
    const store = {};
    for (let i = 1; i < rows.length; i++) {
      try { store[rows[i][0]] = JSON.parse(rows[i][1]); } catch (err) {}
    }
    return jsonOut_({ ok: true, store: store });
  }

  // ওয়েবসাইট থেকে অর্ডার প্লেস রিকোয়েস্ট এলে
  if (p.action === 'placeOrder' && p.data) {
    return doPost({ postData: { contents: p.data } });
  }

  // অর্ডার ট্র্যাকিং স্ট্যাটাস
  const id = String(p.id || '').trim().toUpperCase();
  const r = getSheet_(ORDER_SHEET, ORDER_HEADERS).getDataRange().getValues();
  let out = { found: false };
  for (let i = 1; i < r.length; i++) {
    if (String(r[i][0]).toUpperCase() === id) {
      out = { found: true, game: r[i][3], pkg: r[i][4], status: r[i][12], note: r[i][13] };
      break;
    }
  }
  return jsonOut_(out);
}