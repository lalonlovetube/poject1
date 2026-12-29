(async function () {
  const S = window.SITE, B = document.body.dataset;
  const $ = id => document.getElementById(id);

  // Load live games, prices & settings from Admin Panel (Google Sheet)
  if (S.orderEndpoint) {
    try {
      const res = await (await fetch(S.orderEndpoint + "?action=store")).json();
      if (res.ok && res.store) {
        if (res.store.categories) window.CATEGORIES = res.store.categories;
        if (res.store.sections) window.SECTIONS = res.store.sections;
        if (res.store.settings) Object.assign(S, res.store.settings);
      }
    } catch (e) {}
  }

  const C = window.CATEGORIES;
  const wa = t => `https://wa.me/${S.whatsapp}?text=${encodeURIComponent(t)}`;
  const slugParam = new URLSearchParams(location.search).get("slug");
  const cat = C.find(c => c.slug === (B.cat || slugParam));
  const esc = s => String(s).replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
  const IMG = (src, fb) => src ? `<img src="${src}" alt="" onerror="this.remove()">${fb}` : fb;

  // Toast Notification & Clipboard Helper
  const toastEl = document.createElement("div");
  toastEl.className = "toast";
  document.body.appendChild(toastEl);
  let toastTimer;
  window.toast = msg => {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2800);
  };
  window.copyTxt = (txt, label = "Copied") => {
    navigator.clipboard?.writeText(txt).then(() => toast(`✅ ${label}: ${txt}`)).catch(() => toast("Copy failed"));
  };

  document.title = (cat ? cat.title + " | " : B.info ? window.INFO[B.info].title + " | " : "") + S.name;

  // ---------- HEADER ----------
  const logoHTML = `<img src="${S.logo || S.logoUrl || ''}" alt="${esc(S.name)}" onerror="this.outerHTML='<b>${esc(S.name)}</b>'">`;
  $("site-header").innerHTML = `
  <header><div class="wrap nav">
    <a href="index.html" class="logo">${logoHTML}</a>
    <div class="search-box top-search">
      <input id="gsearch" placeholder="Game khujun (e.g. Free Fire, PUBG)...">
    </div>
    <ul>
      <li><a href="index.html#games">Topup</a></li>
      <li><a href="track.html">My Orders</a></li>
      <li><a href="#contact">Contact Us</a></li>
      <li><a class="btn hd" href="${wa('Assalamu alaikum, ami ekta order korte chai.')}" target="_blank">${esc(S.loginText)}</a></li>
    </ul>
  </div></header>`;

  // ---------- FOOTER ----------
  $("site-footer").innerHTML = `
  <footer id="contact"><div class="wrap">
   <div class="fg">
    <div><a href="index.html" class="logo">${logoHTML}</a>
      <h4 style="margin-top:20px">${esc(S.footerTitle)}</h4><p style="margin:0;color:#fff">${esc(S.footerTagline)}</p>
      <h4>নোটিশ:</h4><p>${esc(S.footerNotice)}</p>
      <p><b style="color:#f87171">বিশেষ সতর্কতা:</b> ${esc(S.footerWarn)}</p></div>
    <div><h3>Contact Us</h3>
      <a class="ct" href="${wa('Assalamu alaikum')}" target="_blank"><div class="ci">✈</div><div><b>Support Helpline ✔</b><span>${esc(S.hours)}</span></div></a>
      <div class="ct"><div class="ci" style="background:#7c3aed">☎</div><div><b>${esc(S.phone)}</b><span>${esc(S.email)}</span></div></div>
      <div class="ct"><div class="ci" style="background:#059669">⌂</div><div><b>Address</b><span>${esc(S.address)}</span></div></div>
      <p style="margin-top:12px;font-size:.85rem">bKash: <b style="color:#fff">${esc(S.bkash)}</b> · Nagad: <b style="color:#fff">${esc(S.nagad)}</b> · Rocket: <b style="color:#fff">${esc(S.rocket)}</b></p>
      <p style="margin-top:8px"><a href="${S.facebook}" target="_blank" style="color:var(--accent)"><b>Facebook</b></a> · <a href="${S.youtube}" target="_blank" style="color:var(--accent)"><b>YouTube</b></a></p></div>
   </div>
   <div class="links"><a href="info-about.html">About Us</a><a href="info-terms.html">Terms &amp; Conditions</a><a href="info-privacy.html">Privacy Policy</a><a href="info-refund.html">Refund &amp; Return Policy</a></div>
   <div class="copy">All Rights Reserved © ${S.year} ${esc(S.name)}</div>
  </div></footer>
  <a class="help" href="${wa('Assalamu alaikum, amar ekta shahajjo lagbe.')}" target="_blank"><span class="pill">💬 সাহায্য লাগবে?</span><span class="rd">🎧</span></a>`;

  // ---------- GLOBAL LIVE SEARCH ----------
  const filterGames = val => {
    const q = val.trim().toLowerCase();
    document.querySelectorAll("#games .tile").forEach(t => {
      t.style.display = t.dataset.name.includes(q) ? "" : "none";
    });
    document.querySelectorAll("#games .sec").forEach(sec => {
      const visible = [...sec.querySelectorAll(".tile")].some(t => t.style.display !== "none");
      sec.style.display = visible ? "" : "none";
    });
  };
  $("gsearch").oninput = e => { if (B.page === "home") filterGames(e.target.value); };
  $("gsearch").onkeydown = e => {
    if (e.key === "Enter" && B.page !== "home") {
      location.href = "index.html?q=" + encodeURIComponent(e.target.value.trim()) + "#games";
    }
  };

  // ---------- HOME ----------
  if (B.page === "home") {
    const tgUrl = (S.telegram && typeof S.telegram === "object" ? S.telegram.url : S.telegram) || "#";
    const tgLabel = (S.telegram && typeof S.telegram === "object" ? S.telegram.label : "Telegram") || "Telegram";
    const grpUrl = (S.group && typeof S.group === "object" ? S.group.url : S.group) || "#";
    const grpLabel = (S.group && typeof S.group === "object" ? S.group.label : "Join Group") || "Join Group";
    const slides = (Array.isArray(S.slides) && S.slides.length ? S.slides : (Array.isArray(S.banners) ? S.banners : []));
    const hm = $("home");
    hm.innerHTML = `
    <div class="wrap">
     <div class="notice" id="notice"><div class="tag"><i></i>NOTICE</div><p>${esc(S.notice)}</p><button class="x" onclick="document.getElementById('notice').remove()">✕</button></div>
     <div class="slider" id="slider">
       <button class="snav prev" id="sprev" aria-label="Previous">‹</button>
       <button class="snav next" id="snext" aria-label="Next">›</button>
       ${slides.map((s, i) => `<div class="slide ${i ? '' : 'on'}"><div class="sfb"><h3>${esc(s.title || '')}</h3><p>${esc(s.text || '')}</p></div><img src="${s.imageUrl || s.image || ''}" alt="" onerror="this.remove()"></div>`).join("")}
     </div>
     <div class="dots" id="dots">${slides.map((_, i) => `<i data-i="${i}" class="${i ? '' : 'on'}"></i>`).join("")}</div>
     <div class="quick" style="margin-top:22px">
       <a class="q" href="${tgUrl}" target="_blank"><div class="ci">✈</div><div><small>Support</small><b>${esc(tgLabel)}</b></div></a>
       <a class="q" href="${grpUrl}" target="_blank"><div class="ci">👥</div><div><small>Community</small><b>${esc(grpLabel)}</b></div></a>
     </div>
    </div>
    <div id="games">${window.SECTIONS.map(sec => `
     <section class="sec"><div class="wrap"><h2>${esc(sec.title)}</h2><div class="tiles">
      ${sec.slugs.map(sl => {
        const c = C.find(x => x.slug === sl);
        if (!c) return "";
        return `<a class="tile" data-name="${esc(c.title.toLowerCase())}" href="${c.file || ('game.html?slug=' + encodeURIComponent(c.slug))}"><div class="im">${IMG(c.imageUrl || c.logo, c.icon)}</div><span>${esc(c.title)}</span><small>Instant Topup</small></a>`;
      }).join("")}
     </div></div></section>`).join("")}</div>
    <section class="sec"><div class="wrap"><h2>Customers Support</h2><div class="tiles">
      <a class="tile" href="${wa('Assalamu alaikum, amar Transaction ID khuje pacche na. TrxID: ')}" target="_blank"><div class="im sup">⚠️</div><span>TrxID সমস্যা</span></a>
      <a class="tile" href="${wa('Assalamu alaikum, amar ekta shahajjo lagbe.')}" target="_blank"><div class="im sup">🎧</div><span>Customer Helpline</span></a>
    </div></div></section>
    <section class="sec" id="recent" hidden><div class="wrap"><div class="recent">
      <div class="rhead"><div><h3>Recent Orders</h3><span class="live">● Live</span></div><button type="button" id="rref" aria-label="Refresh">⟳</button></div>
      <div id="rlist"></div></div></div></section>
    ${S.appLink ? `<section class="sec"><div class="wrap" style="text-align:center"><h2>Download Our Mobile App</h2><a class="btn" href="${S.appLink}" target="_blank">Download App</a></div></section>` : ""}`;

    const sl = [...document.querySelectorAll(".slide")], dots = [...document.querySelectorAll("#dots i")];
    let n = 0;
    const go = k => {
      n = (k + sl.length) % sl.length;
      sl.forEach((s, i) => s.classList.toggle("on", i === n));
      dots.forEach((d, i) => d.classList.toggle("on", i === n));
    };
    dots.forEach(d => d.onclick = () => go(+d.dataset.i));
    $("sprev").onclick = () => go(n - 1);
    $("snext").onclick = () => go(n + 1);
    setInterval(() => go(n + 1), 4500);

    // শুধু সত্যিকারের Completed অর্ডার দেখায়; সার্ভার থেকে কিছু না এলে সেকশনটাই লুকানো থাকে
    const loadRecent = async () => {
      if (!S.orderEndpoint) return;
      try {
        const r = await (await fetch(S.orderEndpoint + "?action=recent")).json();
        if (!r.ok || !Array.isArray(r.recent) || !r.recent.length) return;
        $("rlist").innerHTML = r.recent.map(o => `<div class="ro"><i>${esc(String(o.name || "?").charAt(0).toUpperCase())}</i><div><b>${esc(o.name)}</b><small>${esc(o.pkg)} - ৳${Number(o.price)}</small></div><em>✔ Done</em></div>`).join("");
        $("recent").hidden = false;
      } catch (e) {}
    };
    $("rref").onclick = loadRecent;
    loadRecent();

    const initQ = new URLSearchParams(location.search).get("q");
    if (initQ) { $("gsearch").value = initQ; filterGames(initQ); }
  }

  // ---------- INFO PAGES ----------
  if (B.info) {
    const I = window.INFO[B.info];
    $("main").innerHTML = `<div class="wrap"><div class="info card"><h1>${I.title}</h1>${I.html}</div></div>`;
  }

  // ---------- SHARED HELPERS ----------
  const getOrders = () => { try { return JSON.parse(localStorage.getItem("orders") || "[]"); } catch (e) { return []; } };
  const saveOrder = o => { try { const l = getOrders(); l.unshift(o); localStorage.setItem("orders", JSON.stringify(l.slice(0, 50))); } catch (e) {} };
  const newId = () => "GT" + Date.now().toString(36).toUpperCase().slice(-6) + Math.random().toString(36).toUpperCase().slice(2, 4);
  async function sendOrder(o) {
    if (!S.orderEndpoint) return { ok: false, msg: "Endpoint missing" };
    try {
      const url = S.orderEndpoint + "?action=placeOrder&data=" + encodeURIComponent(JSON.stringify(o));
      const res = await fetch(url);
      return await res.json();
    } catch (e) {
      return { ok: false, msg: "Network error" };
    }
  }

  // ---------- CATEGORY PAGE ----------
  if (cat) {
    const isPC = cat.type === "pcgames";
    let sel = null;
    $("main").innerHTML = `<div class="wrap">
     <div class="crumb"><a href="index.html">Home</a> / ${esc(cat.title)}</div>
     <div class="gh"><div class="im">${IMG(cat.imageUrl || cat.logo, cat.icon)}</div><div><h1>${esc(cat.title)}</h1><p>${esc(cat.desc)}</p></div></div>
     <div class="cols">
      <div>
       <div class="card"><h3><b>1</b>${isPC ? "Game select korun" : "Package select korun"}</h3>
        <div class="pk">${cat.items.map((it, i) => `
          <button class="pkg" data-i="${i}">
            ${it.badge ? `<span class="badge">${esc(it.badge)}</span>` : ""}
            <b>${esc(it.name)}</b>
            ${it.note ? `<small>${esc(it.note)}</small>` : ""}
            <em>৳${it.price}</em>
          </button>`).join("")}</div></div>
       ${isPC ? `<div class="card" style="margin-top:20px"><h3>💰 Apnar PC game amader kache bikri korun</h3>
         <label>Game er naam</label><input id="sg" placeholder="e.g. GTA V">
         <label>Condition / Platform</label><input id="sc" placeholder="e.g. Steam key, kono problem nai">
         <label>Apnar naam</label><input id="sn" placeholder="Apnar puro naam">
         <label>Phone number</label><input id="sph" placeholder="01XXXXXXXXX" inputmode="numeric">
         <label>Expected daam (৳)</label><input id="sp" type="number" placeholder="500">
         <button class="btn full" id="sell">Bikri request pathan</button><div id="sellmsg"></div></div>` : ""}
      </div>
      <div class="card sticky"><h3><b>2</b>${esc(cat.idLabel)}</h3>
        <input id="f-id" placeholder="${esc(cat.idLabel)} likhun">
        <div class="sum" id="sum">Ekta package select korun</div>
        <button class="btn full" id="ord">Buy Now →</button>
      </div>
     </div></div>`;

    document.querySelectorAll(".pkg").forEach(b => b.onclick = () => {
      document.querySelectorAll(".pkg").forEach(x => x.classList.remove("sel"));
      b.classList.add("sel");
      sel = cat.items[b.dataset.i];
      $("sum").innerHTML = `Selected: <b>${esc(sel.name)}</b><br>Total Payable: <b style="color:var(--accent);font-size:1.1rem">৳${sel.price}</b>`;
    });

    $("ord").onclick = () => {
      if (!sel) { toast("⚠ Age ekta package select korun"); return; }
      if (!$("f-id").value.trim()) { toast(`⚠ ${cat.idLabel} dite hobe`); $("f-id").focus(); return; }
      sessionStorage.setItem("draft", JSON.stringify({
        game: cat.title, file: cat.file || ('game.html?slug=' + encodeURIComponent(cat.slug)), pkg: sel.name, price: sel.price,
        idLabel: cat.idLabel, playerId: $("f-id").value.trim()
      }));
      location.href = "order.html";
    };

    const sell = $("sell");
    if (sell) sell.onclick = async () => {
      if (!$("sg").value.trim() || !$("sn").value.trim() || !/^01\d{9}$/.test($("sph").value.trim())) {
        toast("⚠ Game er naam, apnar naam ar shothik phone number din"); return;
      }
      const o = {
        id: newId(), type: "SELL", game: "Used PC Games",
        pkg: "SELL: " + $("sg").value.trim() + " (" + $("sc").value.trim() + ")",
        price: +$("sp").value || 0, playerId: "-", name: $("sn").value.trim(),
        phone: $("sph").value.trim(), email: "", method: "-", trx: "-"
      };
      sell.disabled = true;
      const res = await sendOrder(o);
      $("sellmsg").innerHTML = res.ok
        ? `<div class="sum">✅ Request pathano hoyeche. Reference: <b>${o.id}</b>. Amra apnake phone-e jogajog korbo.</div>`
        : `<div class="sum">Request automatic pathano jayni. <a href="${wa('Game bikri: ' + o.pkg + ' | daam ৳' + o.price + ' | ' + o.name + ' ' + o.phone)}" target="_blank" style="color:var(--accent)"><b>WhatsApp-e pathan</b></a></div>`;
      sell.disabled = false;
    };
  }

  // ---------- ORDER PAGE ----------
  if (B.page === "order") {
    let d = null;
    try { d = JSON.parse(sessionStorage.getItem("draft")); } catch (e) {}
    if (!d) { location.href = "index.html"; return; }
    const methods = [["bKash", S.bkash], ["Nagad", S.nagad], ["Rocket", S.rocket]];
    const orderNote = (S.orderSettings && S.orderSettings.orderNote)
      ? S.orderSettings.orderNote
      : "পেমেন্ট করার পর নিচে TrxID দিয়ে Place Order বাটনে ক্লিক করুন। ভেরিফাই হলেই টপ-আপ পাঠানো হবে।";
    $("main").innerHTML = `<div class="wrap">
     <div class="crumb"><a href="index.html">Home</a> / <a href="${esc(d.file || 'index.html')}">${esc(d.game)}</a> / Order</div>
     <div class="cols" id="oc">
      <div>
       <div class="card"><h3><b>1</b>আপনার তথ্য</h3>
         <label>আপনার নাম</label><input id="o-name" placeholder="আপনার নাম লিখুন">
         <label>ফোন নম্বর</label><input id="o-phone" placeholder="01XXXXXXXXX" inputmode="numeric">
         <label>ইমেইল ঠিকানা (অর্ডার আপডেট পাবেন)</label><input id="o-email" type="email" placeholder="example@gmail.com"></div>
       <div class="card" style="margin-top:20px"><h3><b>2</b>পেমেন্ট</h3>
         <div class="mth">${methods.map((m, i) => `<label class="mt"><input type="radio" name="m" value="${m[0]}" ${i ? '' : 'checked'}><span><b>${m[0]}</b><small>${esc(m[1])}</small></span></label>`).join("")}</div>
         <div class="sum" id="how"></div>
         <label>ট্রানজেকশন আইডি (TrxID)</label><input id="o-trx" placeholder="যেমন: 9K3L2M1N" style="text-transform:uppercase">
       </div>
      </div>
      <div class="card sticky"><h3>Order Summary</h3>
        <div class="rows">
          <div><span>Game</span><b>${esc(d.game)}</b></div>
          <div><span>Package</span><b>${esc(d.pkg)}</b></div>
          <div><span>${esc(d.idLabel)}</span><b>${esc(d.playerId)}</b></div>
          <div class="tot"><span>Total</span><b>৳${d.price}</b></div>
        </div>
        <button class="btn full" id="place">Confirm &amp; Place Order</button>
        <p style="font-size:.78rem;color:var(--muted);margin-top:10px">${esc(orderNote)}</p>
      </div></div></div>`;

    const how = () => {
      const m = document.querySelector("input[name=m]:checked").value;
      const pm = (Array.isArray(S.paymentMethods) ? S.paymentMethods : []).find(p => String(p.id || p.label || "").toLowerCase() === String(m).toLowerCase());
      const fullNum = (pm && pm.number) ? `${pm.number}${pm.type ? ' (' + pm.type + ')' : ''}` : methods.find(x => x[0] === m)[1];
      const pureNum = (String(fullNum).match(/01\d{9}/) || [fullNum])[0];
      const actionTxt = (pm && /agent/i.test(pm.type || "")) ? "ক্যাশ আউট (Cash Out)" : "সেন্ড মানি (Send Money)";
      const topLine = (pm && pm.topText) ? esc(pm.topText) : `<b>${esc(m)}</b> অ্যাপ থেকে <b>${actionTxt}</b> করুন:`;
      const bottomLine = (pm && pm.instruction) ? esc(pm.instruction) : "টাকা পাঠিয়ে নিচে আপনার TrxID দিন।";
      $("how").innerHTML = `
        ${topLine}
        <div class="copy-box">
          <span>নম্বর: <b style="color:var(--accent)">${esc(fullNum)}</b></span>
          <button type="button" class="btn sm line" onclick="copyTxt('${esc(pureNum)}','নম্বর কপি হয়েছে')">Copy</button>
        </div>
        পরিমাণ: <b>৳${d.price}</b> · ${bottomLine}`;
    };
    document.querySelectorAll("input[name=m]").forEach(r => r.onchange = how);
    how();

    $("place").onclick = async () => {
      const name = $("o-name").value.trim();
      const phone = $("o-phone").value.trim();
      const email = $("o-email").value.trim();
      const trx = $("o-trx").value.trim().toUpperCase();
      if (!name) { toast("⚠ আপনার নাম লিখুন"); $("o-name").focus(); return; }
      if (!/^01\d{9}$/.test(phone)) { toast("⚠ সঠিক ফোন নম্বর দিন (01XXXXXXXXX)"); $("o-phone").focus(); return; }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast("⚠ সঠিক ইমেইল ঠিকানা দিন"); $("o-email").focus(); return; }
      if (trx.length < 6) { toast("⚠ সঠিক Transaction ID (TrxID) দিন"); $("o-trx").focus(); return; }

      const o = {
        id: newId(), type: "ORDER", game: d.game, pkg: d.pkg, price: d.price,
        playerId: d.playerId, name, phone, email,
        method: document.querySelector("input[name=m]:checked").value, trx, time: Date.now()
      };
      $("place").disabled = true;
      $("place").textContent = "Order Verify ও Place হচ্ছে...";
      const res = await sendOrder(o);

      if (!res.ok) {
        toast(res.msg || "❌ Order verify hoyni, abar chesta korun");
        $("place").disabled = false;
        $("place").textContent = "Confirm & Place Order";
        return;
      }

      saveOrder(o);
      sessionStorage.removeItem("draft");

      const msg = `🛒 Order ${o.id}\n${o.game} - ${o.pkg}\n৳${o.price}\n${d.idLabel}: ${o.playerId}\nTrxID: ${o.trx}`;
      $("main").innerHTML = `<div class="wrap"><div class="card done"><div class="ok">✓</div><h1>Order Placed Complete!</h1>
        <p style="color:var(--muted)">আপনার অর্ডার প্লেস সম্পন্ন হয়েছে এবং <b>${esc(o.email)}</b> ঠিকানায় কনফার্মেশন ইমেইল পাঠানো হয়েছে। অর্ডার কমপ্লিট হওয়া পর্যন্ত অপেক্ষা করুন।</p>
        <div class="oid"><span>${o.id}</span><button class="btn sm line" onclick="copyTxt('${o.id}','Order ID copied')">Copy</button></div>
        <p>${esc(o.game)} — ${esc(o.pkg)} · <b style="color:var(--accent)">৳${o.price}</b><br>Status: <span class="st">Pending</span> (অর্ডার কমপ্লিট হলে ইমেইলে জানানো হবে)</p>
        <div class="row2"><a class="btn" href="track.html?id=${o.id}">Order Track korun</a>
        <a class="btn line" href="${wa(msg)}" target="_blank">WhatsApp-e janan</a></div></div></div>`;
    };
  }

  // ---------- TRACK PAGE ----------
  if (B.page === "track") {
    const q = new URLSearchParams(location.search).get("id") || "";
    const list = getOrders();
    $("main").innerHTML = `<div class="wrap"><div class="crumb"><a href="index.html">Home</a> / My Orders</div>
     <div class="card"><h3>Order Status dekhun</h3>
       <div class="trk"><input id="t-id" placeholder="Order ID (e.g. GT1A2B3C4D)" value="${esc(q)}"><button class="btn" id="t-go">Check</button></div>
       <div id="t-res"></div></div>
     <div class="card" style="margin-top:20px"><h3>Ei device theke kora order</h3>
       ${list.length ? list.map(o => `<div class="ol"><div><b>${esc(o.id)}</b><br><small style="color:var(--muted)">${esc(o.game)} — ${esc(o.pkg)} · ৳${o.price}</small></div><button class="btn line sm" data-id="${esc(o.id)}">Status</button></div>`).join("") : "<p style='color:var(--muted)'>Ekhono kono order kora hoyni.</p>"}</div></div>`;

    const check = async id => {
      id = id.trim().toUpperCase();
      if (!id) return;
      $("t-id").value = id;
      if (!S.orderEndpoint) { $("t-res").innerHTML = `<div class="sum">Status tracking ekhono chalu nei. Support-e jogajog korun.</div>`; return; }
      $("t-res").innerHTML = `<div class="sum">⏳ Status check kora hocche...</div>`;
      try {
        const r = await (await fetch(S.orderEndpoint + "?id=" + encodeURIComponent(id))).json();
        $("t-res").innerHTML = r.found
          ? `<div class="sum"><b>${esc(id)}</b><br>${esc(r.game)} — ${esc(r.pkg)}<br>Status: <span class="st ${esc(String(r.status).toLowerCase())}">${esc(r.status)}</span>${r.note ? `<br><small style="color:#cbd5e1">Note: ${esc(r.note)}</small>` : ""}</div>`
          : `<div class="sum">❌ Ei Order ID paoa jayni. Order ID thik ache kina check korun.</div>`;
      } catch (e) {
        $("t-res").innerHTML = `<div class="sum">⚠ Status ante problem hoyeche, abar chesta korun.</div>`;
      }
    };
    $("t-go").onclick = () => check($("t-id").value);
    document.querySelectorAll(".ol button").forEach(b => b.onclick = () => check(b.dataset.id));
    if (q) check(q);
  }
})();
