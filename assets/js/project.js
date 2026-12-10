/* Case study page — renders one project from data/projects.json, chosen by the #slug in the address */
(function () {
  const { $, $$, clamp, esc, scan, onScroll, loadProjects, reduce } = window.Site;
  const main = $('#case');
  let projects = [];

  /* empty, or still a placeholder like "[Platforms]" → treated as not filled in */
  const has = (v) => Array.isArray(v) ? v.filter(Boolean).length > 0 : !!(v && String(v).trim() && !/^\[.*\]$/.test(String(v).trim()));
  const getSlug = () => {
    const h = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (h) return h;
    return new URLSearchParams(location.search).get('p') || '';
  };
  const mockScreen = (tint) => `<div class="mock" style="--tint:${tint}"><div class="mh"><b>&nbsp;</b><i></i></div><div class="mhero"><s style="width:40%"></s><s style="width:70%"></s></div><span class="ln" style="width:45%"></span><div class="row"><i></i><i></i><i></i></div><div class="btn-m"></div></div>`;

  /* placeholder notes like "[Add 1–2 sentences…]" never show on the site */
  const clean = (v) => typeof v === 'string' ? v.replace(/\s*\[[^\]]*\]/g, '').trim()
    : Array.isArray(v) ? v.map(clean) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)])) : v;
  const DEV = {
    mobile: ['Phone', '<rect x="7" y="2.5" width="10" height="19" rx="2.6"/><path d="M11 18.5h2"/>'],
    tablet: ['Tablet', '<rect x="4" y="3" width="16" height="18" rx="2.6"/><path d="M11 18h2"/>'],
    desktop: ['Desktop', '<rect x="3.5" y="4.5" width="17" height="11.5" rx="1.8"/><path d="M2 19.5h20"/>'] };
  const devIc = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${DEV[k][1]}</svg>`;

  /* links to the live product: App Store, Google Play, website … */
  const LINK_IC = {
    appstore: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.6-1-2.6-3.9zM14 5.5c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z"/></svg>',
    googleplay: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#34A853" d="M3.6 2.3 13.3 12l-9.7 9.7c-.4-.2-.6-.6-.6-1.1V3.4c0-.5.2-.9.6-1.1z"/><path fill="#FBBC04" d="m16.6 15.3-3.3-3.3 3.3-3.3 3.8 2.2c1 .6 1 1.6 0 2.2z"/><path fill="#EA4335" d="M16.6 15.3 13.3 12l-9.7 9.7c.3.2.8.2 1.3-.1z"/><path fill="#4285F4" d="M16.6 8.7 4.9 2.4c-.5-.3-1-.3-1.3-.1L13.3 12z"/></svg>',
    web: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg>'
  };
  const LINK_NAME = { appstore: ['Download on the', 'App Store'], googleplay: ['Get it on', 'Google Play'], web: ['Visit', 'Website'] };
  const linkType = (l) => ['appstore', 'googleplay', 'web'].includes(l.type) ? l.type : /apps\.apple\.com|itunes\.apple/.test(l.url) ? 'appstore' : /play\.google\.com/.test(l.url) ? 'googleplay' : 'web';
  function linksHTML(p) {
    const list = (Array.isArray(p.links) ? p.links : []).filter((l) => l && has(l.url));
    if (!list.length && has(p.liveUrl)) list.push({ url: p.liveUrl, label: 'Visit live' });
    if (!list.length) return '';
    return `<div class="cs-links">${list.map((l) => { const t = linkType(l);
      const name = ({ appstore: 'App Store', googleplay: 'Google Play', web: 'Website' })[t];
      return `<a class="btn btn-ghost btn-sm cs-link" href="${esc(l.url)}" target="_blank" rel="noopener">${LINK_IC[t]}${esc(name)} <span class="arr" aria-hidden="true">↗</span></a>`; }).join('')}</div>`;
  }

  /* app demo: plays the flow like a recording — taps, loading, screen changes */
  function wireDemo(p) {
    const box = $('[data-demo]'); if (!box) return;
    const steps = p.demo, ss = $$('.demo-s', box), li = $$('.demo-steps li', box), tap = $('.demo-tap', box), load = $('.demo-load', box);
    let k = -1, timer = 0, alive = true, inView = false, seq = 0;
    const wait = (ms) => new Promise((r) => { timer = setTimeout(r, ms); });
    const show = (n, dir) => {
      ss.forEach((el, j) => { el.classList.toggle('on', j === n); el.classList.toggle('prev', j === k && j !== n && dir !== 'fade'); });
      li.forEach((el, j) => el.classList.toggle('on', j === n));
      k = n;
    };
    const tapAt = async (x, y, my) => {
      tap.style.left = (x * 100) + '%'; tap.style.top = (y * 100) + '%';
      tap.classList.add('show'); await wait(650); if (my !== seq) return;
      tap.classList.add('press'); await wait(380); tap.classList.remove('press');
    };
    async function run(from) {
      const my = ++seq; clearTimeout(timer);
      for (let n = from; alive && my === seq; n = (n + 1) % steps.length) {
        while (!inView && my === seq) await wait(400);
        if (my !== seq) return;
        const st = steps[n];
        show(n, n === 0 ? 'fade' : 'slide');
        if (st.loading) { load.classList.add('on'); await wait(st.loading); load.classList.remove('on'); }
        await wait(st.hold || 1100); if (my !== seq) return;
        for (const t of (st.taps || (st.tap ? [st.tap] : []))) { await tapAt(t[0], t[1], my); if (my !== seq) return; await wait(250); }
        tap.classList.remove('show');
        await wait(150);
      }
    }
    $$('[data-go]', box).forEach((b) => b.addEventListener('click', () => run(parseInt(b.dataset.go, 10))));
    if ('IntersectionObserver' in window) new IntersectionObserver((es) => { inView = es[0].isIntersecting; }, { threshold: .35 }).observe(box);
    else inView = true;
    if (reduce) { show(0, 'fade'); li.forEach((el) => el.querySelector('button').addEventListener('click', () => show(parseInt(el.dataset.k, 10), 'fade'))); return; }
    run(0);
  }

  /* live preview: gentle auto-scroll while on screen; any touch, wheel or key hands control to the visitor */
  function wirePreview() {
    const box = $('[data-lp-box]'); if (!box) return;
    const tabs = $$('[data-lp]');
    const tbox = $('.lp-tabs'), th = tbox && $('.thumb', tbox);
    const place = () => { if (!th) return; const on = $('button.on', tbox); th.style.width = on.offsetWidth + 'px'; th.style.transform = `translateX(${on.offsetLeft - 5}px)`; };
    requestAnimationFrame(place); if (document.fonts) document.fonts.ready.then(place);
    let raf = 0, user = false, inView = false, dir = 1, pauseUntil = 0;
    const view = () => $(`[data-lp-pane="${box.dataset.dev}"] .lp-view`, box);
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const step = (t) => {
      const v = view(); raf = 0;
      if (!v || user || !inView || reduce) return;
      if (t >= pauseUntil) {
        const max = v.scrollHeight - v.clientHeight;
        const speed = box.dataset.dev === 'mobile' ? 0.55 : 0.75;
        v.scrollTop = Math.max(0, Math.min(max, v.scrollTop + dir * speed * (dir > 0 ? 1 : 3)));
        if (dir > 0 && v.scrollTop >= max - 1) { dir = -1; pauseUntil = t + 1600; }
        else if (dir < 0 && v.scrollTop <= 0) { dir = 1; pauseUntil = t + 1800; }
      }
      raf = requestAnimationFrame(step);
    };
    const go = () => { if (!raf && !user && inView && !reduce) raf = requestAnimationFrame(step); };
    const foot = box.parentElement && $('.lp-foot', box.parentElement), playB = foot && $('[data-lp-play]', foot);
    const setUser = (on) => { box.classList.toggle('lp-user', on); if (foot) foot.classList.toggle('lp-user', on); if (playB) playB.tabIndex = on ? 0 : -1; };
    const takeOver = () => { if (user) return; user = true; stop(); setUser(true); };
    $$('.lp-view', box).forEach((v) => ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((ev) => v.addEventListener(ev, takeOver, { passive: true })));
    if (playB) playB.addEventListener('click', () => { const v = view(); user = false; dir = 1; setUser(false); if (v) v.scrollTo({ top: 0, behavior: 'smooth' }); pauseUntil = performance.now() + 900; go(); });
    tabs.forEach((b) => b.addEventListener('click', () => {
      if (box.dataset.dev === b.dataset.lp) return;
      tabs.forEach((x) => x.classList.toggle('on', x === b)); place();
      box.dataset.dev = b.dataset.lp; dir = 1; user = false; setUser(false);
      const v = view(); if (v) v.scrollTop = 0; pauseUntil = performance.now() + 900; stop(); go();
    }));
    if ('IntersectionObserver' in window) new IntersectionObserver((es) => { inView = es[0].isIntersecting; if (inView) { pauseUntil = Math.max(pauseUntil, performance.now() + 700); go(); } else stop(); }, { threshold: .45 }).observe(box);
  }

  /* video viewer: full-screen like the screen viewer; Esc closes it without leaving a full-screen browser window */
  function wireVideo(p) {
    const btns = $$('[data-vid-open]'); if (!btns.length) return;
    const src = String(p.video.src).trim();
    let box = $('#videobox');
    if (!box) {
      box = document.createElement('div');
      box.className = 'lightbox vbox'; box.id = 'videobox';
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Video'); box.setAttribute('aria-hidden', 'true');
      box.innerHTML = `<div class="vbox-frame"><div class="vbox-media"></div>${has(p.video.title) ? `<b class="lb-label">${esc(p.video.title)}</b>` : ''}</div><button class="lb-btn lb-close" type="button" aria-label="Close video">✕</button>`;
      document.body.appendChild(box);
    }
    const media = $('.vbox-media', box);
    let back = null;
    const open = (e) => {
      back = e && e.currentTarget;
      const yt = src.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([\w-]{6,})/);
      const vm = src.match(/vimeo\.com\/(?:video\/)?(\d+)/);
      media.innerHTML = yt ? `<iframe src="https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&rel=0" title="Video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`
        : vm ? `<iframe src="https://player.vimeo.com/video/${vm[1]}?autoplay=1" title="Video" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`
        : `<video src="${esc(src)}"${p.video.poster ? ` poster="${esc(p.video.poster)}"` : ''} controls autoplay playsinline preload="metadata"></video>`;
      box.classList.add('open'); box.setAttribute('aria-hidden', 'false'); document.documentElement.classList.add('vbox-on');
      $('.lb-close', box).focus({ preventScroll: true });
    };
    const close = () => {
      if (!box.classList.contains('open')) return;
      box.classList.remove('open'); box.setAttribute('aria-hidden', 'true'); document.documentElement.classList.remove('vbox-on');
      setTimeout(() => { if (!box.classList.contains('open')) media.innerHTML = ''; }, 350);
      if (back) back.focus({ preventScroll: true });
    };
    btns.forEach((b) => b.addEventListener('click', open));
    $('.lb-close', box).addEventListener('click', close);
    box.addEventListener('click', (e) => { if (e.target === box) close(); });
    addEventListener('keydown', (e) => {
      if (!box.classList.contains('open')) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); }
    }, true);
  }

  function render(p, idx) {
    p = clean(p);
    ['process', 'challenges', 'results'].forEach((k) => { if (Array.isArray(p[k])) p[k] = p[k].filter((x) => x && Object.values(x).some((v) => has(v))); });
    const tint = (p.cover && p.cover.tint) || '#2B3A8F';
    const type = p.type || 'mobile';
    document.title = `${p.title} — Case study · Abdallah Jabr`;
    const sections = [];
    const toc = [];
    const add = (id, label, html) => { toc.push([id, label]); sections.push(`<section class="cs-sec" id="${id}">${html.replace('%N%', String(toc.length).padStart(2, '0'))}</section>`); };

    if (has(p.overview) || has(p.problem)) {
      add('overview', 'Overview', `
        <span class="k" data-reveal>%N% · OVERVIEW</span>
        <h2 class="h-md" data-split>The <em class="serif">story</em></h2>
        ${has(p.overview) ? `<p class="cs-lead" data-reveal>${esc(p.overview)}</p>` : ''}
        ${has(p.problem) ? `<div class="quote glass" data-reveal><small>THE PROBLEM</small><p>${esc(p.problem)}</p></div>` : ''}`);
    }
    const resp = p.responsibilities || {};
    if (has(resp.product) || has(resp.design) || has(p.role)) {
      const cards = [];
      if (has(resp.product)) cards.push(`<div class="role glass" data-glow data-reveal><span class="ico" style="background:rgba(20,82,184,.14);color:var(--sky)">◎</span><h3>Product · PM / PO</h3><ul>${resp.product.filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`);
      if (has(resp.design)) cards.push(`<div class="role glass" data-glow data-reveal style="--d:120ms"><span class="ico" style="background:rgba(20,82,184,.18);color:#4F86E6">✦</span><h3>Design · UI/UX</h3><ul>${resp.design.filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`);
      add('role', 'My role', `
        <span class="k" data-reveal>%N% · MY ROLE</span>
        <h2 class="h-md" data-split>What I <em class="serif">owned</em></h2>
        ${has(p.role) ? `<p class="cs-text" data-reveal>${esc(p.role)}</p>` : ''}
        ${cards.length ? `<div class="roles">${cards.join('')}</div>` : ''}`);
    }
    /* video: a "Watch the video" button next to the In action / Live preview heading opens it in a viewer */
    const vsrc = p.video && has(p.video.src) ? String(p.video.src).trim() : '';
    const vidBtn = vsrc ? `<button type="button" class="btn btn-ghost vid-open" data-vid-open data-cursor="Play ▶"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>Watch the video</button>` : '';
    /* extra designs (e.g. social posts): a coloured button beside the video button opens them in the viewer */
    const soc = (p.social && Array.isArray(p.social.images) ? p.social.images : []).map((g) => typeof g === 'string' ? { image: g } : { image: g && (g.image || g.src), label: g && (g.label || g.caption) }).filter((g) => has(g.image));
    const socLabel = (p.social && has(p.social.label)) ? String(p.social.label).trim() : 'Social media designs';
    const socBtn = soc.length ? `<button type="button" class="btn soc-open" data-soc-open data-cursor="Open ↗" style="--soc:${esc((p.social && p.social.color) || tint)}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/></svg>${esc(socLabel)}</button>` : '';
    const acts = vidBtn + socBtn;
    let vidPlaced = false;
    /* live preview: full-length website screens scroll inside a browser and a phone frame */
    const lpDesk = (p.webScreens || []).filter(Boolean)[0];
    const lpPhone = (type !== 'mobile') ? (p.screens || []).filter(Boolean)[0] : '';
    if (p.preview !== false && type !== 'mobile' && (lpDesk || lpPhone)) {
      const both = lpDesk && lpPhone; vidPlaced = !!acts;
      add('preview', 'Live preview', `
        <div class="gal-head"><div style="display:flex;flex-direction:column;gap:16px"><span class="k" data-reveal>%N% · LIVE PREVIEW</span><h2 class="h-md" data-split>Scroll <em class="serif">through it</em></h2></div>
        <div class="sec-acts">${both ? `<div class="tabs glass dev-tabs lp-tabs" role="group" aria-label="Device"><span class="thumb"></span><button type="button" data-lp="desktop" class="on">${devIc('desktop')}Desktop</button><button type="button" data-lp="mobile">${devIc('mobile')}Phone</button></div>` : ''}${acts}</div></div>
        <div class="lp" data-lp-box data-reveal data-dev="${lpDesk ? 'desktop' : 'mobile'}">
          ${lpDesk ? `<div class="lp-desk" data-lp-pane="desktop"><div class="lp-bar"><i></i><i></i><i></i><span>${esc(p.title || '')}</span></div><div class="lp-view" tabindex="0" aria-label="Desktop page, scrollable"><img src="${esc(lpDesk)}" alt="${esc(p.title || '')} on desktop" loading="lazy"></div></div>` : ''}
          ${lpPhone ? `<div class="lp-phone" data-lp-pane="mobile"><div class="lp-view" tabindex="0" aria-label="Phone page, scrollable"><img src="${esc(lpPhone)}" alt="${esc(p.title || '')} on a phone" loading="lazy"></div></div>` : ''}
        </div>
        <div class="lp-foot" data-reveal><p class="lp-hint muted">Scroll inside the screen to explore it yourself.</p><button type="button" class="lp-play" data-lp-play aria-label="Play the scroll again" tabindex="-1"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg><span>Replay</span></button></div>`);
    }
    if (has(p.process)) {
      if (Array.isArray(p.demo) && p.demo.length && has(p.screens)) {
      add('demo', 'In action', `
        <div class="gal-head"><div style="display:flex;flex-direction:column;gap:16px"><span class="k" data-reveal>%N% · IN ACTION</span>
        <h2 class="h-md" data-split>See it <em class="serif">work</em></h2></div>${vidPlaced || !acts ? '' : `<div class="sec-acts">${acts}</div>`}</div>
        <div class="demo" data-demo data-reveal>
          <div class="demo-phone"><div class="demo-scr">${p.demo.map((st, k) => `<div class="demo-s" data-k="${k}"><img src="${esc(st.img || p.screens[st.s] || '')}" alt="${esc(st.label || '')}" loading="lazy"></div>`).join('')}<span class="demo-load" aria-hidden="true"><i></i></span><span class="demo-tap" aria-hidden="true"></span></div></div>
          <ol class="demo-steps">${p.demo.map((st, k) => `<li data-k="${k}"><button type="button" data-go="${k}"><span>${String(k + 1).padStart(2, '0')}</span><b>${esc(st.label || 'Step ' + (k + 1))}</b>${has(st.note) ? `<small>${esc(st.note)}</small>` : ''}</button></li>`).join('')}</ol>
        </div>`);
      vidPlaced = vidPlaced || !!acts;
    }
      add('process', 'Process', `
        <span class="k" data-reveal>%N% · PROCESS</span>
        <h2 class="h-md" data-split>How it <em class="serif">came together</em></h2>
        <div class="timeline">${p.process.map((s, i) => `<div class="tl glass" data-reveal style="--d:${i * 90}ms"><span class="n">${String(i + 1).padStart(2, '0')}</span><h3>${esc(s.title)}</h3><p>${esc(s.desc)}</p></div>`).join('')}</div>`);
    }
    if (has(p.challenges)) {
      add('challenges', 'Challenges', `
        <span class="k" data-reveal>%N% · CHALLENGES</span>
        <h2 class="h-md" data-split>Problems <em class="serif">&amp; solutions</em></h2>
        ${p.challenges.map((c, i) => `<div class="chal glass" data-reveal><div><small style="color:var(--red)">CHALLENGE ${String(i + 1).padStart(2, '0')}</small><p>${esc(c.challenge)}</p></div><div><small style="color:var(--green)">SOLUTION</small><p style="color:var(--ink2)">${esc(c.solution)}</p></div></div>`).join('')}`);
    }
    const dsC = (p.dsColors || []).filter((c) => c && /^#[0-9a-f]{3,8}$/i.test(String(c.hex || '').trim())), dsF = (p.dsFonts || []).filter((f) => f && f.name);
    if (dsC.length || dsF.length) {
      dsF.forEach((f) => { if (/^(Inter|Manrope|Alexandria|Cairo)$/i.test(f.name)) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(f.name.trim()).replace(/%20/g, '+')}:wght@400;600;700&display=swap`; document.head.appendChild(l); });
      add('system', 'Design system', `
        <span class="k" data-reveal>%N% · DESIGN SYSTEM</span>
        <h2 class="h-md" data-split>The <em class="serif">building blocks</em></h2>
        <div class="dsys" data-reveal>
          ${dsC.length ? `<div class="ds-block"><div class="ds-lab">Colours</div><div class="ds-sws">${dsC.map((c, i) => `<button type="button" class="ds-sw" data-copy="${esc(c.hex.trim().toUpperCase())}" data-cursor="Copy" style="--c:${esc(c.hex.trim())};--d:${i * 50}ms" aria-label="Copy ${esc(c.name || 'colour')} ${esc(c.hex.trim().toUpperCase())}"><span class="ds-chip"></span><b>${esc(c.name || '')}</b><small>${esc(c.hex.trim().toUpperCase())}</small></button>`).join('')}</div></div>` : ''}
          ${dsF.length ? `<div class="ds-block"><div class="ds-lab">Typography</div><div class="ds-fonts">${dsF.map((f) => `<div class="ds-font glass" style="--ff:'${esc(f.name.trim().replace(/'/g, ''))}'"><span class="ds-aa">Aa</span><div><b>${esc(f.name.trim())}</b>${f.role ? `<small>${esc(f.role)}</small>` : ''}<span class="ds-abc">ABCDEFGHIJKLM abcdefghijklm 0123456789</span></div></div>`).join('')}</div></div>` : ''}
        </div>`);
    }
    const gal = p.gallery || {};
    const before = (gal.before || []).filter((g) => g && (g.label || g.image));
    const after = (gal.after || []).filter((g) => g && (g.label || g.image));
    if (before.length || after.length) {
      const tabs = before.length && after.length
        ? `<div class="tabs glass" role="group" aria-label="Compare versions"><span class="thumb"></span><button type="button" data-g="before">Before</button><button type="button" class="on" data-g="after">After</button></div>` : '';
      add('designs', 'Designs', `
        <div class="gal-head"><div style="display:flex;flex-direction:column;gap:16px"><span class="k" data-reveal>%N% · DESIGNS</span><h2 class="h-md" data-split>The <em class="serif">screens</em></h2></div>${tabs}</div>
        <div class="gallery" id="gallery"></div>`);
    }
    const dvs = (p.devices && (p.devices.mobile || p.devices.tablet || p.devices.desktop)) ? p.devices : { mobile: type !== 'web', tablet: false, desktop: type !== 'mobile' };
    const sets = [['desktop', p.webScreens], ['tablet', p.tabletScreens], ['mobile', p.screens]].filter(([k, l]) => dvs[k] && Array.isArray(l) && l.filter(Boolean).length).map(([k, l]) => [k, l.filter(Boolean)]);
    if (sets.length) {
      add('screens', 'All screens', `
        <div class="gal-head"><div style="display:flex;flex-direction:column;gap:16px"><span class="k" data-reveal>%N% · EVERY SCREEN</span><h2 class="h-md" data-split>Across <em class="serif">devices</em></h2></div>
        <div class="sec-acts">${sets.length > 1 ? `<div class="tabs glass dev-tabs" role="group" aria-label="Device"><span class="thumb"></span>${sets.map(([k], i) => `<button type="button" data-dv="${k}"${i ? '' : ' class="on"'}>${devIc(k)}${DEV[k][0]}</button>`).join('')}</div>` : ''}${vidPlaced ? '' : acts}</div></div>
        ${sets.map(([k, l], i) => `<div class="dev-grid g-${k}" data-dv-pane="${k}"${i ? ' hidden' : ''}>${l.map((src, j) => `<button class="dshot" type="button" data-set="${k}" data-i="${j}" data-cursor="Open ↗" aria-label="Open ${DEV[k][0].toLowerCase()} screen ${j + 1}"><img src="${esc(src)}" alt="${esc(p.title)} ${DEV[k][0].toLowerCase()} screen ${j + 1}" loading="lazy"></button>`).join('')}</div>`).join('')}`);
    }
    if (has(p.results) || has(p.learnings)) {
      add('results', 'Results', `
        <span class="k" data-reveal>%N% · RESULTS</span>
        <h2 class="h-md" data-split>The <em class="serif">impact</em></h2>
        ${has(p.results) ? `<div class="results">${p.results.map((r, i) => `<div class="res glass" data-reveal style="--d:${i * 100}ms"><b>${esc(r.value)}</b><span>${esc(r.label)}</span></div>`).join('')}</div>` : ''}
        ${has(p.learnings) ? `<div class="quote glass" data-reveal><small>WHAT I LEARNED</small><p style="font-weight:500;color:var(--ink2)">${esc(p.learnings)}</p></div>` : ''}`);
    }

    const shots = (p.screens && p.screens.length) ? (p.coverShot && p.screens.includes(p.coverShot) ? [p.coverShot, ...p.screens.filter((x) => x !== p.coverShot)] : p.screens) : [];
    const dv = (p.devices && (p.devices.mobile || p.devices.tablet || p.devices.desktop)) ? p.devices : { mobile: type !== 'web', tablet: false, desktop: type !== 'mobile' };
    const coverInner = p.cover && p.cover.image
      ? `<img src="${esc(p.cover.image)}" alt="${esc(p.title)} cover">`
      : `${window.Scenes ? window.Scenes.html(p) : ''}<span class="ghost${/[\u0600-\u06FF]/.test(p.title || '') ? ' cs-rtl' : ''}" aria-hidden="true">${esc(p.title)}</span><div class="devices" style="gap:28px">
           ${dv.desktop ? `<div class="dev-desk">${p.webScreens && p.webScreens[0] ? `<img src="${esc(p.webScreens[0])}" alt="" style="width:100%;height:100%;object-fit:cover">` : 'Desktop'}</div>` : ''}
           ${dv.tablet ? `<div class="dev-tab">${p.tabletScreens && p.tabletScreens[0] ? `<img src="${esc(p.tabletScreens[0])}" alt="" style="width:100%;height:100%;object-fit:cover">` : 'Tablet'}</div>` : ''}
           ${dv.mobile ? (dv.desktop || dv.tablet ? [1] : [0, 1, 2]).map((k) => `<div class="dev-phone" style="${k !== 1 ? 'transform:translateY(-26px);opacity:.75' : 'border-color:var(--sky)'};overflow:hidden">${shots[k] || (k === 1 && shots[0]) ? `<img src="${esc(shots[k] || shots[0])}" alt="" style="width:100%;height:100%;object-fit:cover">` : mockScreen(tint)}</div>`).join('') : ''}
         </div>`;

    const snap = [['My role', p.role], ['Company', p.company], ['Category', p.category], ['Team', p.team], ['Timeline', p.timeline]].filter(([, v]) => has(v));

    let ref = ''; try { ref = document.referrer && new URL(document.referrer).origin === location.origin ? new URL(document.referrer).pathname : ''; } catch (e) {}
    const fromHome = /(^|\/)(index\.html)?$/.test(ref) && ref !== '';
    const backHref = fromHome ? 'index.html' : 'work.html', backLabel = fromHome ? 'Back to home' : 'All work';
    main.innerHTML = `
      <section class="container cs-hero">
        <a class="btn btn-ghost btn-sm cs-back" href="${backHref}" data-reveal><span aria-hidden="true">←</span> ${backLabel}</a>
        <div class="cs-idrow">
        <div class="cs-id" data-reveal>
          ${has(p.icon) ? `<span class="cs-icon"><img src="${esc(p.icon)}" alt="${esc(p.title)} logo"></span>` : `<span class="cs-icon letter" style="--tint:${esc(tint)}">${esc((p.title || '?').charAt(0))}</span>`}
          <span class="cs-idt"><h1 class="cs-idt-h"${/[\u0600-\u06FF]/.test(p.title || '') ? ' dir="rtl" lang="ar"' : ''}>${esc(p.title)}</h1><small>Case study ${String(idx + 1).padStart(2, '0')}${has(p.category) ? ' · ' + esc(p.category) : ''}</small></span>
        </div>
          <div class="cs-side" data-reveal>${p.status ? `<span class="status-pill big ${({ 'Live': 'live', 'In progress': 'dev', 'Shipped': 'done', 'Personal': 'pers' })[p.status] || (p.live ? 'live' : 'muted')}">${esc(p.status)}</span>` : ''}${linksHTML(p)}</div>
        </div>
        ${has(p.summary) || has(p.tagline) ? `<p class="cs-sum" data-reveal style="--d:250ms">${esc(has(p.summary) ? p.summary : p.tagline)}</p>` : ''}
        <div class="cs-meta" data-reveal style="--d:350ms">
          <span class="pill dev-pill">${['mobile', 'tablet', 'desktop'].filter((k) => dv[k]).map((k) => `<span title="${DEV[k][0]}">${devIc(k)}</span>`).join('')}${esc((type === 'web' ? 'Website' : type === 'both' ? 'Mobile + Website' : 'Mobile app'))}</span>
        </div>
      </section>
      <section class="container">
        <div class="cs-cover" data-reveal style="background:radial-gradient(120% 90% at 50% 120%,${esc(tint)},transparent 65%),var(--panel)">
          <div class="inner">${coverInner}</div>
        </div>
        ${snap.length ? `<div class="snap glass" data-reveal>${snap.map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
      </section>
      <div class="container cs-body">
        ${toc.length ? `<nav class="toc" aria-label="On this page">${toc.map(([id, l]) => `<a href="#${id}" data-toc="${id}">${l}</a>`).join('')}</nav>` : ''}
        <div class="cs-content">${sections.join('') || '<p class="cs-text">Details for this case study are coming soon.</p>'}</div>
      </div>
`;

    wireDemo(p);
    wirePreview(); if (p.video && has(p.video.src)) wireVideo(p);
    /* gallery */
    const galEl = $('#gallery');
    let galList = after.length ? after : before;
    let curList = galList;
    const drawGallery = () => {
      if (!galEl) return;
      galEl.innerHTML = galList.map((g, i) => `<button class="shot glass" type="button" data-i="${i}" data-cursor="Open ↗" aria-label="Open ${esc(g.label || 'screen')}"><span class="scr">${g.image ? `<img src="${esc(g.image)}" alt="${esc(g.label || '')}" loading="lazy">` : mockScreen(tint)}</span><span>${esc(g.label || '')}</span></button>`).join('');
      $$('.shot', galEl).forEach((b) => b.addEventListener('click', () => { curList = galList; curDev = 'mobile'; openLB(parseInt(b.dataset.i, 10)); }));
    };
    drawGallery();
    const tabsEl = $('.tabs:not(.lp-tabs):not(.dev-tabs)', main);
    if (tabsEl) {
      const bs = $$('button', tabsEl), th = $('.thumb', tabsEl);
      const place = () => { const on = $('button.on', tabsEl); th.style.width = on.offsetWidth + 'px'; th.style.transform = `translateX(${on.offsetLeft - 5}px)`; };
      bs.forEach((b) => b.addEventListener('click', () => {
        bs.forEach((x) => x.classList.toggle('on', x === b)); place();
        galList = b.dataset.g === 'before' ? before : after; drawGallery();
      }));
      requestAnimationFrame(place);
      if (document.fonts) document.fonts.ready.then(place);
    }

    /* device screens */
    const dt = $('.dev-tabs:not(.lp-tabs)', main);
    if (dt) {
      const bs = $$('button', dt), th = $('.thumb', dt);
      const place = () => { const on = $('button.on', dt); th.style.width = on.offsetWidth + 'px'; th.style.transform = `translateX(${on.offsetLeft - 5}px)`; };
      bs.forEach((b) => b.addEventListener('click', () => { bs.forEach((x) => x.classList.toggle('on', x === b)); $$('[data-dv-pane]', main).forEach((g) => { g.hidden = g.dataset.dvPane !== b.dataset.dv; }); place(); }));
      requestAnimationFrame(place); if (document.fonts) document.fonts.ready.then(place);
    }
    $$('.dshot', main).forEach((b) => b.addEventListener('click', () => {
      const set = sets.find(([k]) => k === b.dataset.set);
      curList = set[1].map((src, j) => ({ image: src, label: `${DEV[set[0]][0]} · ${j + 1}` }));
      curDev = set[0];
      openLB(parseInt(b.dataset.i, 10));
    }));
    $$('[data-soc-open]', main).forEach((b) => b.addEventListener('click', () => {
      curList = soc.map((g, j) => ({ image: g.image, label: g.label || `${socLabel} · ${j + 1}` }));
      curDev = 'social';
      openLB(0);
    }));

    /* lightbox */
    const lb = $('#lightbox');
    let li = 0, curDev = 'mobile';
    function showLB() {
      const g = curList[li];
      $('.lb-scr', lb).innerHTML = g.image ? `<img src="${esc(g.image)}" alt="${esc(g.label || '')}">` : mockScreen(tint);
      lb.dataset.dev = curDev || 'mobile'; $('.lb-scr', lb).scrollTop = 0;
      $('.lb-label', lb).textContent = g.label || '';
      $('.lb-count', lb).textContent = `${li + 1} / ${curList.length}`;
    }
    let lbBack = null;
    function openLB(i) { lbBack = document.activeElement; li = i; showLB(); lb.classList.add('open'); lb.setAttribute('aria-hidden', 'false'); $('.lb-close', lb).focus({ preventScroll: true }); }
    window.__lb = { step: (d) => { li = (li + d + curList.length) % curList.length; showLB(); }, close: () => { if (!lb.classList.contains('open')) return; lb.classList.remove('open'); lb.setAttribute('aria-hidden', 'true'); if (lbBack && lbBack.focus) lbBack.focus({ preventScroll: true }); lbBack = null; } };

    /* toc active */
    const tocLinks = $$('.toc a');
    tocLinks.forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      const s = document.getElementById(a.dataset.toc);
      if (s) scrollTo({ top: s.getBoundingClientRect().top + scrollY - 100, behavior: reduce ? 'auto' : 'smooth' });
    }));
    if (tocLinks.length) {
      const tio = new IntersectionObserver((es) => es.forEach((e) => {
        if (e.isIntersecting) tocLinks.forEach((a) => a.classList.toggle('active', a.dataset.toc === e.target.id));
      }), { rootMargin: '-40% 0px -55% 0px' });
      toc.forEach(([id]) => { const s = document.getElementById(id); s && tio.observe(s); });
    }
    scan(main);
    scrollTo(0, 0);
  }

  /* lightbox controls (bound once) */
  const lb = $('#lightbox');
  $('.lb-close', lb).addEventListener('click', () => window.__lb && window.__lb.close());
  $('.lb-btn.prev', lb).addEventListener('click', () => window.__lb && window.__lb.step(-1));
  $('.lb-btn.nxt', lb).addEventListener('click', () => window.__lb && window.__lb.step(1));
  lb.addEventListener('click', (e) => { if (e.target === lb) window.__lb && window.__lb.close(); });
  /* swipe between screens on phones */
  let sx = null, sy = 0;
  lb.addEventListener('touchstart', (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
  lb.addEventListener('touchend', (e) => {
    if (sx == null || !window.__lb) return;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) window.__lb.step(dx < 0 ? 1 : -1);
  }, { passive: true });
  addEventListener('keydown', (e) => {
    if (!lb.classList.contains('open') || !window.__lb) return;
    /* preventDefault: in a full-screen Safari window, Esc would also leave full screen */
    if (e.key === 'Escape') { e.preventDefault(); window.__lb.close(); }
    if (e.key === 'ArrowRight') window.__lb.step(1);
    if (e.key === 'ArrowLeft') window.__lb.step(-1);
  });

  /* cover parallax */
  if (!reduce) onScroll(() => {
    const c = $('.cs-cover .inner');
    if (!c) return;
    const r = c.parentElement.getBoundingClientRect();
    const p = clamp(1 - r.bottom / (innerHeight + r.height));
    c.style.setProperty('--s', (1.08 - p * 0.08).toFixed(3));
  });

  function route() {
    const slug = getSlug();
    const idx = projects.findIndex((p) => p.slug === slug);
    if (idx === -1) {
      if (!slug && projects.length) { render(projects[0], 0); return; }
      main.innerHTML = `<section class="container notfound"><h1 class="h-lg">Project <em class="serif">not found</em></h1><a class="btn btn-primary" href="index.html">Back to home <span class="arr">↗</span></a></section>`;
      return;
    }
    render(projects[idx], idx);
  }
  addEventListener('hashchange', () => {
    const slug = getSlug();
    if (projects.some((p) => p.slug === slug)) route();
  });

  loadProjects().then((list) => { projects = list; route(); }).catch((e) => {
    console.error(e);
    main.innerHTML = `<section class="container notfound"><h1 class="h-md">Couldn't load projects</h1><p class="muted">Open the site through a web server (see README). On GitHub Pages this works automatically.</p></section>`;
  });
})();

/* design system: click a colour to copy its hex */
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('.ds-sw[data-copy]'); if (!b) return;
  const hex = b.dataset.copy, sm = b.querySelector('small');
  const done = () => { sm.textContent = 'Copied'; b.classList.add('copied'); clearTimeout(b._t); b._t = setTimeout(() => { sm.textContent = hex; b.classList.remove('copied'); }, 1200); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(hex).then(done, done); else done();
});

/* arriving from a project card: name the header icon and title so the browser morphs them from the card */
addEventListener('pagereveal', (e) => {
  let from = false; try { from = sessionStorage.getItem('vt-pj') === '1'; sessionStorage.removeItem('vt-pj'); } catch (er) {}
  if (!e.viewTransition || !from) return;
  const ic = document.querySelector('.cs-icon'), tt = document.querySelector('.cs-idt-h'), id = document.querySelector('.cs-id');
  if (!ic || !tt) return;
  if (id) { id.style.transition = 'none'; id.classList.add('in'); }
  ic.style.viewTransitionName = 'pj-icon'; tt.style.viewTransitionName = 'pj-title';
  e.viewTransition.finished.finally(() => { ic.style.viewTransitionName = ''; tt.style.viewTransitionName = ''; if (id) id.style.transition = ''; });
});
