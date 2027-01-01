/* Admin › Visitors: reads the anonymous visit log from GoatCounter and makes tracked links (?to=name). */
(function () {
  'use strict';
  var API = 'https://abdallahjabr.goatcounter.com/api/v0';
  var SITE = 'https://abdallahjabr.com/';
  var K_KEY = 'aj-gc-key', K_ROWS = 'aj-gc-rows', K_LINKS = 'aj-links', K_SYNC = 'aj-gc-sync';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ls = { get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }, del: function (k) { try { localStorage.removeItem(k); } catch (e) {} } };
  try { localStorage.setItem('aj-notrack', '1'); } catch (e) {} // the owner's own browser is never counted

  var view = $('#v-visitors'), btn = $('#visitorsBtn');
  if (!view || !btn) return;
  var back = null, busy = false;

  btn.addEventListener('click', open);
  $('#vzBack').addEventListener('click', close);
  function open() {
    back = ['v-list', 'v-edit'].filter(function (id) { var el = document.getElementById(id); return el && !el.classList.contains('hidden'); })[0] || 'v-list';
    ['v-list', 'v-edit'].forEach(function (id) { var el = document.getElementById(id); if (el) el.classList.add('hidden'); });
    view.classList.remove('hidden'); btn.classList.add('on'); btn.setAttribute('aria-pressed', 'true');
    scrollTo({ top: 0, behavior: 'instant' });
    render(); if (key()) sync();
  }
  function close() {
    view.classList.add('hidden'); btn.classList.remove('on'); btn.setAttribute('aria-pressed', 'false');
    var el = document.getElementById(back || 'v-list'); if (el) el.classList.remove('hidden');
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !view.classList.contains('hidden') && !document.querySelector('dialog[open]')) { e.preventDefault(); close(); } });

  function key() { return ls.get(K_KEY, '') || ''; }

  /* ---------- links ---------- */
  var slugify = function (s) { return String(s || '').trim().toLowerCase().replace(/[^a-z0-9\u0600-\u06ff._-]+/g, '-').replace(/[\u0600-\u06ff]+/g, '').replace(/-+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); };
  var links = function () { return ls.get(K_LINKS, []); };
  $('#vzLinkForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('#vzLinkName').value.trim(), s = slugify(name);
    if (!s) { $('#vzLinkMsg').textContent = 'Use English letters or numbers in the name.'; return; }
    var L = links().filter(function (x) { return x.slug !== s; });
    L.unshift({ name: name, slug: s, at: Date.now() }); ls.set(K_LINKS, L);
    $('#vzLinkName').value = ''; $('#vzLinkMsg').textContent = '';
    render(); copy(SITE + '?to=' + s, $('[data-copy="' + s + '"]'));
  });
  view.addEventListener('click', function (e) {
    var c = e.target.closest('[data-copy]'); if (c) { copy(SITE + '?to=' + c.dataset.copy, c); return; }
    var d = e.target.closest('[data-unlink]'); if (d) { ls.set(K_LINKS, links().filter(function (x) { return x.slug !== d.dataset.unlink; })); render(); return; }
    if (e.target.closest('#vzRefresh')) sync();
    if (e.target.closest('#vzForget')) { ls.del(K_KEY); ls.del(K_ROWS); ls.del(K_SYNC); render(); }
  });
  function copy(text, el) {
    var done = function () { if (!el) return; var t = el.textContent; el.textContent = 'Copied ✓'; setTimeout(function () { el.textContent = t; }, 1400); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () { prompt('Copy this link', text); }); else prompt('Copy this link', text);
  }

  /* ---------- key ---------- */
  $('#vzKeyForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var k = $('#vzKey').value.trim(); if (!k) return;
    $('#vzKeyMsg').textContent = 'Checking…';
    req('/me', { key: k }).then(function () { ls.set(K_KEY, k); $('#vzKey').value = ''; $('#vzKeyMsg').textContent = ''; render(); sync(true); })
      .catch(function (er) { $('#vzKeyMsg').textContent = er.status === 401 ? 'That key didn’t work. Copy it again from GoatCounter.' : er.status === 403 ? 'The key needs “Read statistics” and “Export” permissions.' : 'Couldn’t reach GoatCounter. Try again.'; });
  });

  /* ---------- data ---------- */
  function req(path, o) {
    o = o || {};
    return fetch(API + path, { method: o.method || 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (o.key || key()) }, body: o.body ? JSON.stringify(o.body) : undefined })
      .then(function (r) { if (!r.ok) { var er = new Error('HTTP ' + r.status); er.status = r.status; return r.text().then(function (t) { er.body = t; throw er; }); } return o.raw ? r : r.json(); });
  }
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var HOUR = 3600000;
  function sync(force) {
    if (busy || !key()) return;
    var st = ls.get(K_SYNC, {});
    if (!st.pending && st.at && Date.now() - st.at < HOUR) { render(); return; } // GoatCounter allows one export an hour
    if (!st.pending && st.wait && Date.now() < st.wait) { render(); return; }
    busy = true; status('Loading visits…');
    var start = st.pending ? Promise.resolve({ id: st.pending }) : req('/export', { method: 'POST', body: st.last ? { start_from_hit_id: st.last } : {} }).then(function (ex) { st.pending = ex.id; ls.set(K_SYNC, st); return ex; });
    start.then(function (ex) {
      var tries = 0;
      return (function poll() {
        return req('/export/' + ex.id).then(function (x) {
          if (x.finished_at) return x;
          if (++tries > 90) { var er = new Error('slow'); er.slow = true; throw er; }
          return wait(2000).then(poll);
        });
      })();
    }).then(function (x) {
      if (!x.num_rows) return { x: x, rows: [] };
      return req('/export/' + x.id + '/download', { raw: true }).then(function (r) { return r.arrayBuffer(); }).then(gunzip).then(function (t) { return { x: x, rows: parse(t) }; });
    }).then(function (res) {
      var old = ls.get(K_ROWS, []), seen = {};
      old.forEach(function (r) { seen[r.d + r.p + r.s] = 1; });
      var add = res.rows.filter(function (r) { return !seen[r.d + r.p + r.s]; });
      ls.set(K_ROWS, old.concat(add).sort(function (a, b) { return a.d < b.d ? 1 : -1; }).slice(0, 6000));
      ls.set(K_SYNC, { at: Date.now(), last: res.x.last_hit_id || st.last || 0 });
      busy = false; render();
    }).catch(function (er) {
      busy = false;
      var cur = ls.get(K_SYNC, {});
      if (er.status === 401) { ls.del(K_KEY); render(); status('The GoatCounter key stopped working. Add it again below.', true); return; }
      if (er.slow) { render(); status('GoatCounter is still preparing the visits. Open this page again in a few minutes.'); return; }
      if (cur.pending && er.status === 404) { delete cur.pending; ls.set(K_SYNC, cur); }
      if (!cur.pending) { var m = /(\d+)m/.exec(er.body || ''); cur.wait = Date.now() + (m ? (+m[1] + 1) * 60000 : 20 * 60000); ls.set(K_SYNC, cur); }
      render();
    });
  }
  function gunzip(buf) {
    var b = new Uint8Array(buf);
    if (b[0] === 0x1f && b[1] === 0x8b && window.DecompressionStream) return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    return new TextDecoder().decode(b);
  }
  function csv(text) {
    var rows = [], row = [], f = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; if (row.length > 1 || row[0]) rows.push(row); row = []; }
      else f += c;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  function parse(text) {
    var R = csv(text); if (!R.length) return [];
    var h = R[0].map(function (x) { return x.replace(/^\d+,?/, '').trim().toLowerCase(); });
    h[0] = 'path';
    var ix = function (n) { return h.indexOf(n); };
    var I = { p: ix('path'), t: ix('title'), e: ix('event'), b: ix('browser'), o: ix('system'), s: ix('session'), bot: ix('bot'), r: ix('referrer'), rs: ix('referrer scheme'), sz: ix('screen size'), l: ix('location'), d: ix('date') };
    return R.slice(1).filter(function (r) { return r.length > 3 && (!I.bot || r[I.bot] === '0' || r[I.bot] === ''); }).map(function (r) {
      return { p: r[I.p] || '', t: r[I.t] || '', e: r[I.e] === 'true', b: r[I.b] || '', o: r[I.o] || '', s: r[I.s] || '', r: r[I.r] || '', rs: r[I.rs] || '', z: r[I.sz] || '', l: r[I.l] || '', d: r[I.d] || '' };
    });
  }

  /* ---------- view ---------- */
  function status(t, bad) { var s = $('#vzStatus'); if (s) { s.textContent = t || ''; s.classList.toggle('bad', !!bad); } }
  var region = (function () { try { var dn = new Intl.DisplayNames(['en'], { type: 'region' }); return function (c) { try { return dn.of(c); } catch (e) { return c; } }; } catch (e) { return function (c) { return c; }; } })();
  function place(l) { if (!l) return 'Unknown place'; return region(l.split('-')[0]); }
  function device(r) { var w = +(r.z.split(',')[0] || 0); var kind = /iOS|Android/i.test(r.o) || (w && w < 760) ? 'Phone' : w && w < 1100 ? 'Tablet' : 'Computer'; return kind + (r.b ? ' · ' + r.b.replace(/\s[\d.]+$/, '') : '') + (r.o ? ' on ' + r.o.replace(/\s[\d.]+$/, '') : ''); }
  function toOf(r) { var m = /^to-([\w.-]+)$/i.exec(r.r || ''); return m ? m[1].toLowerCase() : ''; }
  function src(r) {
    var t = toOf(r); if (t) { var L = links().filter(function (x) { return x.slug === t; })[0]; return { tag: true, text: 'Your link: ' + (L ? L.name : t) }; }
    if (!r.r) return { text: 'Direct visit' };
    var h = r.r; try { h = new URL(/^https?:/.test(r.r) ? r.r : 'https://' + r.r).host.replace(/^www\./, ''); } catch (e) {}
    if (/linkedin|lnkd/i.test(h)) h = 'LinkedIn'; else if (/google\./i.test(h)) h = 'Google'; else if (/github/i.test(h)) h = 'GitHub'; else if (/^email$/i.test(r.r)) h = 'Email';
    return { text: 'From ' + h };
  }
  function nice(r) {
    if (r.e) return r.t || r.p;
    if (r.p === '/' || r.p === '') return 'Home';
    var m = /^\/project\/(.+)$/.exec(r.p); if (m) return (r.t || '').split(/\s[—|–-]\s/)[0] || m[1];
    return ({ '/work': 'Work', '/how-i-work': 'How I work', '/404': 'Page not found' })[r.p] || r.t || r.p;
  }
  var fmt = function (d, o) { return d.toLocaleString('en-GB', o); };
  function when(iso) {
    var d = new Date(iso), now = new Date(), y = new Date(now); y.setDate(now.getDate() - 1);
    var t = fmt(d, { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return 'Today, ' + t;
    if (d.toDateString() === y.toDateString()) return 'Yesterday, ' + t;
    return fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }) + (d.getFullYear() !== now.getFullYear() ? ' ' + d.getFullYear() : '') + ', ' + t;
  }
  function dur(ms) { var m = Math.round(ms / 60000); return m < 1 ? 'under a minute' : m + ' min'; }

  function render() {
    var has = !!key();
    $('#vzSetup').hidden = has;
    $('#vzData').hidden = !has;
    var rows = ls.get(K_ROWS, []);
    // visits = sessions
    var by = {}, order = [];
    rows.slice().reverse().forEach(function (r) { var k = r.s || r.d; if (!by[k]) { by[k] = []; order.push(k); } by[k].push(r); });
    var visits = order.map(function (k) { var h = by[k].sort(function (a, b) { return a.d < b.d ? -1 : 1; }); return { hits: h, first: h[0], last: h[h.length - 1] }; }).sort(function (a, b) { return a.first.d < b.first.d ? 1 : -1; });
    var now = Date.now(), day = 864e5, since = function (n) { return visits.filter(function (v) { return now - new Date(v.first.d) < n * day; }).length; };
    var today = visits.filter(function (v) { return new Date(v.first.d).toDateString() === new Date().toDateString(); }).length;
    var cv = rows.filter(function (r) { return r.p === 'cv-download' && now - new Date(r.d) < 30 * day; }).length;
    $('#vzStats').innerHTML = [['Today', today], ['Last 7 days', since(7)], ['Last 30 days', since(30)], ['CV downloads', cv]].map(function (x) { return '<div class="vz-stat"><b>' + x[1] + '</b><span>' + x[0] + '</span></div>'; }).join('');
    // links
    var L = links(), tags = {};
    rows.forEach(function (r) { var t = toOf(r); if (t) (tags[t] = tags[t] || []).push(r); });
    Object.keys(tags).forEach(function (t) { if (!L.some(function (x) { return x.slug === t; })) L.push({ name: t, slug: t, auto: true }); });
    $('#vzLinks').innerHTML = L.length ? L.map(function (x) {
      var h = (tags[x.slug] || []).slice().sort(function (a, b) { return a.d < b.d ? -1 : 1; });
      var ses = {}; h.forEach(function (r) { ses[r.s || r.d] = 1; });
      var n = Object.keys(ses).length, pages = [], cvd = h.some(function (r) { return r.p === 'cv-download'; });
      h.forEach(function (r) { if (!r.e) { var p = nice(r); if (pages.indexOf(p) < 0) pages.push(p); } });
      var st = n ? '<span class="vz-ok">Opened ' + (n === 1 ? 'once' : n + ' times') + '</span> · last ' + esc(when(h[h.length - 1].d)) + (cvd ? ' · <span class="vz-ok">downloaded the CV</span>' : '') : '<span class="vz-dim">Not opened yet</span>';
      return '<div class="vz-link"><div class="vz-lt"><b>' + esc(x.name) + '</b><code>' + esc(SITE.replace('https://', '') + '?to=' + x.slug) + '</code><p>' + st + '</p>' + (pages.length ? '<div class="vz-chips">' + pages.map(function (p) { return '<span>' + esc(p) + '</span>'; }).join('') + '</div>' : '') + '</div><div class="vz-la"><button type="button" class="btn btn-ghost btn-sm" data-copy="' + esc(x.slug) + '">Copy link</button>' + (x.auto ? '' : '<button type="button" class="ib vz-x" data-unlink="' + esc(x.slug) + '" aria-label="Remove ' + esc(x.name) + ' from this list" title="Remove from this list">✕</button>') + '</div></div>';
    }).join('') : '<p class="vz-dim">No links yet. Make one above for the next company you send your portfolio to.</p>';
    // visits
    $('#vzVisits').innerHTML = visits.length ? visits.slice(0, 80).map(function (v) {
      var s = src(v.first), pages = [], ev = [];
      v.hits.forEach(function (r) { var p = nice(r); if (r.e) { if (ev.indexOf(p) < 0) ev.push(p); } else if (pages.indexOf(p) < 0) pages.push(p); });
      var span = new Date(v.last.d) - new Date(v.first.d);
      return '<div class="vz-visit"><div class="vz-vh"><b>' + esc(when(v.first.d)) + '</b><span class="' + (s.tag ? 'vz-tag' : 'vz-src') + '">' + esc(s.text) + '</span></div><p class="vz-meta">' + esc(place(v.first.l)) + ' · ' + esc(device(v.first)) + ' · ' + (pages.length || 1) + (pages.length === 1 ? ' page' : ' pages') + ', ' + dur(span) + '</p><div class="vz-chips">' + pages.map(function (p) { return '<span>' + esc(p) + '</span>'; }).join('') + ev.map(function (p) { return '<span class="ev">' + esc(p) + '</span>'; }).join('') + '</div></div>';
    }).join('') : '<p class="vz-dim">No visits yet. New visits show here a minute or two after they happen.</p>';
    var st = ls.get(K_SYNC, {});
    if (!busy) {
      var nxt = st.pending ? 0 : Math.max(st.at ? st.at + HOUR : 0, st.wait || 0), mins = Math.ceil((nxt - Date.now()) / 60000);
      status((st.at ? 'Updated ' + when(new Date(st.at).toISOString()).replace(/^Today, /, 'at ') : 'Not loaded yet') + (mins > 0 ? ' · next update in ' + (mins >= 60 ? 'about an hour' : mins + ' min') : ''));
    }
  }
})();
