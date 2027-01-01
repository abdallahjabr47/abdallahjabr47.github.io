/* Anonymous visit counter (GoatCounter): no cookies, no personal data, nothing shown to visitors.
   ?to=name on a link tags visits from that link, so the admin can see when a shared link was opened. */
(function () {
  var GC = 'https://abdallahjabr.goatcounter.com/count';
  try {
    var ls = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } };
    var u = new URL(location.href), P = u.searchParams;
    if (P.get('notrack') === '1') ls('aj-notrack', '1');
    if (P.get('notrack') === '0') ls('aj-notrack', null);
    if (P.has('notrack')) { P.delete('notrack'); clean(); }
    var raw = (P.get('to') || '').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    if (P.has('to')) { P.delete('to'); clean(); }
    if (raw) ls('aj-to', raw);
    if (ls('aj-notrack') || navigator.webdriver || /bot|crawl|spider|slurp|headless|lighthouse|preview/i.test(navigator.userAgent)) return;
    var to = raw || ls('aj-to') || '';
    var slug = /project\.html$/.test(u.pathname) ? decodeURIComponent((u.hash || '').slice(1) || P.get('p') || '') : '';
    var path = slug ? '/project/' + slug : (u.pathname.replace(/index\.html$/, '').replace(/\.html$/, '') || '/');
    var ref = '';
    try { if (document.referrer && new URL(document.referrer).host !== location.host) ref = document.referrer; } catch (e) {}
    hit({ p: path, t: document.title, r: ref });
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      var h = a.getAttribute('href') || '';
      if (/\.pdf(\?|#|$)/i.test(h)) hit({ p: 'cv-download', t: 'Downloaded the CV', e: 1 });
      else if (/^mailto:/i.test(h)) hit({ p: 'email-click', t: 'Clicked the email link', e: 1 });
      else if (/linkedin\.com/i.test(h)) hit({ p: 'linkedin-click', t: 'Opened LinkedIn', e: 1 });
    }, true);
    function hit(o) {
      var q = { p: o.p, t: o.t || '', e: o.e ? 'true' : 'false', s: [screen.width, screen.height, window.devicePixelRatio || 1].join(','), b: '0', rnd: Math.random().toString(36).slice(2) };
      if (to) q.q = '?ref=to-' + to; else if (o.r) q.r = o.r;
      var src = GC + '?' + new URLSearchParams(q).toString();
      if (o.e && navigator.sendBeacon) { try { if (navigator.sendBeacon(src)) return; } catch (e) {} }
      var img = new Image(); img.referrerPolicy = 'no-referrer-when-downgrade'; img.src = src;
    }
  } catch (e) {}
  function clean() { try { var s = P.toString(); history.replaceState(history.state, '', u.pathname + (s ? '?' + s : '') + u.hash); } catch (e) {} }
})();
