/**
 * Phase 1B Helper: Sync StoreData cache (localStorage first, then refresh)
 * and apply admin settings (theme, notice, popup, maintenanceMode, pages,
 * active payment methods, stock status, mailSent check).
 */
(function() {
  var CACHE_KEY = 'gameshop_store_cache_v1';

  window.StoreSync = {
    getCached: function() {
      try {
        var raw = localStorage.getItem(CACHE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    },
    setCached: function(data) {
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(data || {}));
      } catch (e) {}
    },
    applySettings: function(store) {
      if (!store || typeof store !== 'object') return;
      var s = store.settings || {};

      // 1. Theme colours
      if (s.theme && typeof s.theme === 'object') {
        var r = document.documentElement.style;
        if (s.theme.bg) r.setProperty('--bg', s.theme.bg);
        if (s.theme.primary) r.setProperty('--primary', s.theme.primary);
        if (s.theme.card) r.setProperty('--card', s.theme.card);
        if (s.theme.text) r.setProperty('--text', s.theme.text);
      }

      // 2. Maintenance mode
      if (s.maintenanceMode === true) {
        var existing = document.getElementById('maintenance-overlay');
        if (!existing) {
          var div = document.createElement('div');
          div.id = 'maintenance-overlay';
          div.style.cssText = 'position:fixed;inset:0;background:#0f172a;color:#fff;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;';
          div.innerHTML = '<h1 style="margin-bottom:12px;">সাময়িক রক্ষণাবেক্ষণ চলছে</h1><p style="color:#94a3b8;max-width:460px;">আমরা ওয়েবসাইটটি আপডেট করছি। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।</p>';
          document.body.appendChild(div);
        }
      }

      // 3. Running notice bar
      var noticeEl = document.getElementById('site-notice') || document.querySelector('.notice-bar');
      if (noticeEl) {
        if (s.noticeEnabled === false) {
          noticeEl.style.display = 'none';
        } else if (s.noticeText) {
          noticeEl.textContent = s.noticeText;
          noticeEl.style.display = '';
        }
      }

      // 4. Info pages (about, terms, privacy, refund)
      if (s.pages && typeof s.pages === 'object') {
        window.INFO = window.INFO || {};
        ['about', 'terms', 'privacy', 'refund'].forEach(function(k) {
          if (s.pages[k]) {
            window.INFO[k] = window.INFO[k] || {};
            window.INFO[k].body = s.pages[k];
          }
        });
      }

      // 5. Popup notice
      if (s.popup && s.popup.enabled && s.popup.text && !sessionStorage.getItem('popup_closed')) {
        if (!document.getElementById('site-popup-banner')) {
          var pop = document.createElement('div');
          pop.id = 'site-popup-banner';
          pop.style.cssText = 'position:fixed;bottom:16px;right:16px;background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:12px;padding:16px 20px;max-width:340px;z-index:9999;box-shadow:0 12px 30px rgba(0,0,0,0.45);';
          pop.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:start;gap:12px;">' +
            '<p style="margin:0;font-size:14px;line-height:1.5;">' + String(s.popup.text).replace(/</g, '&lt;') + '</p>' +
            '<button onclick="this.parentElement.parentElement.remove();sessionStorage.setItem(\'popup_closed\',\'1\');" style="background:none;border:none;color:#94a3b8;font-size:18px;cursor:pointer;">&times;</button>' +
            '</div>';
          document.body.appendChild(pop);
        }
      }
    },
    getActivePaymentMethods: function(store) {
      var list = (store && store.settings && Array.isArray(store.settings.paymentMethods))
        ? store.settings.paymentMethods
        : [];
      return list.filter(function(m) {
        return m && m.active !== false && !(window.CONFIG && window.CONFIG.isPlaceholder(m.number));
      });
    },
    orderEmailMessage: function(apiRes) {
      if (apiRes && apiRes.mailSent === true) {
        return 'অর্ডার সফল হয়েছে এবং কনফার্মেশন ইমেইল পাঠানো হয়েছে।';
      }
      return 'অর্ডার সফলভাবে গ্রহণ করা হয়েছে।';
    }
  };

  // Apply cached store immediately on page load so pages are not blank while fetching
  var cached = window.StoreSync.getCached();
  if (cached) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function() { window.StoreSync.applySettings(cached); });
    } else {
      window.StoreSync.applySettings(cached);
    }
  }
})();
