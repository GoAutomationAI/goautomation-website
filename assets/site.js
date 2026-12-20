/* Go Automation site script: attribution, booking embed, consent-gated analytics, calculators. */
{
const CFG = window.GA_CONFIG || {};
const store = {
  get(k){ try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch(e){ return null; } },
  set(k,v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }
};

/* 1. First-touch and last-touch attribution (UTMs, click ids, referrer, landing page) */
const q = new URLSearchParams(location.search);
const KEYS = ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid','fbclid','li_fat_id'];
const touch = {};
KEYS.forEach(k => { if (q.get(k)) touch[k] = q.get(k); });
if (Object.keys(touch).length || !store.get('ga_first')) {
  const t = Object.assign({ landing_page: location.pathname, referrer: document.referrer || '', ts: new Date().toISOString() }, touch);
  if (!store.get('ga_first')) store.set('ga_first', t);
  if (Object.keys(touch).length) store.set('ga_last', t);
}
/* use the most recent campaign visit as a whole (never mix fields from two visits); keep first-touch source separately */
const attribution = Object.assign({}, store.get('ga_last') || store.get('ga_first') || {});
const firstTouch = store.get('ga_first') || {};

/* 2. Analytics only after consent (UK PECR). GA4 loads only if an ID is configured. */
window.dataLayer = window.dataLayer || [];
function gtag(){ dataLayer.push(arguments); }
window.gtag = gtag;
function track(name, params){
  dataLayer.push(Object.assign({ event: name }, params || {}));
  if (window.__gaLoaded) gtag('event', name, params || {});
}
window.gaTrack = track;
function loadAnalytics(){
  if (!CFG.ga4Id || window.__gaLoaded) return;
  const s = document.createElement('script');
  s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(CFG.ga4Id);
  document.head.appendChild(s);
  gtag('js', new Date()); gtag('config', CFG.ga4Id, { anonymize_ip: true });
  window.__gaLoaded = true;
  (window.__queued || []).forEach(e => gtag('event', e[0], e[1]));
}
const consent = store.get('ga_consent');
if (consent === 'yes') loadAnalytics();
const banner = document.getElementById('consent');
if (banner) {
  if (consent === null && CFG.ga4Id) banner.hidden = false;
  banner.addEventListener('click', e => {
    const b = e.target.closest('button[data-consent]'); if (!b) return;
    store.set('ga_consent', b.dataset.consent);
    banner.hidden = true;
    if (b.dataset.consent === 'yes') loadAnalytics();
  });
}
document.querySelectorAll('[data-cookie-prefs]').forEach(a => a.addEventListener('click', e => {
  e.preventDefault(); if (banner) banner.hidden = false;
}));

/* 3. Track demo CTA clicks with the page they came from */
document.addEventListener('click', e => {
  const a = e.target.closest('[data-track]'); if (!a) return;
  track('cta_click', { cta: a.dataset.track, page: location.pathname });
});

/* 4. Booking calendar embed with attribution passed through */
document.querySelectorAll('[data-booking]').forEach(box => {
  const base = CFG.bookingUrl;
  const p = new URLSearchParams();
  const from = q.get('from') || '';
  if (from) p.set('utm_content', from);
  ['utm_source','utm_medium','utm_campaign','utm_term'].forEach(k => { if (attribution[k]) p.set(k, attribution[k]); });
  if (!p.get('utm_source')) p.set('utm_source', attribution.referrer ? 'referral' : 'website');
  if (!p.get('utm_campaign')) p.set('utm_campaign', from || 'website-demo');
  const url = base + (base.includes('?') ? '&' : '?') + p.toString();
  const link = box.querySelector('a.fallback-link'); if (link) link.href = url;
  if (box.dataset.embed !== 'off') {
    const f = document.createElement('iframe');
    f.src = url; f.title = 'Book a personalised demo'; f.loading = 'lazy'; f.id = 'ga-booking-frame';
    f.addEventListener('load', () => { const fb = box.querySelector('.fallback'); if (fb) fb.hidden = true; });
    box.prepend(f);
    const s = document.createElement('script'); s.src = 'https://link.msgsndr.com/js/form_embed.js'; s.async = true;
    document.body.appendChild(s);
  }
  const offering = document.body.dataset.page === 'book-a-discovery-call' ? 'bespoke_ai' : 'financial_services';
  store.set('ga_offering', offering);
  track('booking_view', { from: from || 'direct', offering: offering });
});

/* 5. Thank-you page = completed booking (the calendar redirects here) */
if (document.body.dataset.page === 'thankyou') {
  /* count each booking once: ignore reloads of the thank-you page within 30 minutes */
  const last = store.get('ga_booked_at');
  if (!last || Date.now() - last > 30 * 60 * 1000) {
    store.set('ga_booked_at', Date.now());
    const params = { source: attribution.utm_source || '', medium: attribution.utm_medium || '', campaign: attribution.utm_campaign || '',
                     landing_page: firstTouch.landing_page || '', first_source: firstTouch.utm_source || (firstTouch.referrer ? 'referral' : 'direct'), offering: store.get('ga_offering') || 'financial_services' };
    track(params.offering === 'bespoke_ai' ? 'discovery_call_booked' : 'demo_booked', params);
    if (CFG.ga4Id && consent !== 'yes') { (window.__queued = window.__queued || []).push([params.offering === 'bespoke_ai' ? 'discovery_call_booked' : 'demo_booked', params]); }
  }
}

/* 6. Revenue opportunity calculators */
const gbp = n => '£' + Math.round(n).toLocaleString('en-GB');
const num = n => Math.round(n).toLocaleString('en-GB');
function calc(root, inputs, compute){
  const read = () => Object.fromEntries(inputs.map(id => [id, Math.max(0, parseFloat(root.querySelector('#' + id).value) || 0)]));
  let used = false;
  const run = () => { compute(read()); if (!used) { used = true; track('calculator_used', { calculator: root.dataset.calc }); } };
  root.addEventListener('input', run);
  compute(read());
}
const mc = document.querySelector('[data-calc="missed-calls"]');
if (mc) calc(mc, ['mc_calls','mc_unans','mc_new','mc_conv','mc_value'], v => {
  const perMonth = v.mc_calls * 52 / 12;
  const missed = perMonth * v.mc_unans / 100;
  const enquiries = missed * v.mc_new / 100;
  const cases = enquiries * v.mc_conv / 100;
  const income = cases * v.mc_value;
  mc.querySelector('#mc_out').textContent = gbp(income);
  mc.querySelector('#mc_year').textContent = gbp(income * 12);
  mc.querySelector('#mc_missed').textContent = num(missed);
  mc.querySelector('#mc_enq').textContent = num(enquiries);
  mc.querySelector('#mc_cases').textContent = (Math.round(cases * 10) / 10).toLocaleString('en-GB');
});
const rm = document.querySelector('[data-calc="remortgage"]');
if (rm) calc(rm, ['rm_clients','rm_now','rm_target','rm_value'], v => {
  const now = v.rm_clients * v.rm_now / 100;
  const target = v.rm_clients * Math.max(v.rm_target, v.rm_now) / 100;
  const extra = target - now;
  rm.querySelector('#rm_out').textContent = gbp(extra * v.rm_value);
  rm.querySelector('#rm_now_cases').textContent = num(now);
  rm.querySelector('#rm_target_cases').textContent = num(target);
  rm.querySelector('#rm_extra').textContent = num(extra);
  rm.querySelector('#rm_lost').textContent = num(v.rm_clients - now);
});
}

/* Homepage hero: the client clock (plays once to the booking, then holds; "Replay" restarts). */
(function () {
  var root = document.querySelector('.hm:not(.bx)'); if (!root) return;
  var T = ['09:02','12:40','21:42','21:42','21:42','21:42','21:43','21:43'];
  var q = function (s) { return root.querySelectorAll(s); };
  var arc = root.querySelector('.hm-arc'), hand = root.querySelector('.hm-hand');
  var typing = root.querySelector('[data-hm-typing]'), sub = root.querySelector('[data-hm-sub]');
  var slot = root.querySelector('[data-hm-slot]'), label = root.querySelector('[data-hm-label]'), btn = root.querySelector('[data-hm-play]');
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var timer = null;
  function show(spec, s) {
    if (spec.slice(-1) === '+') return s >= +spec.slice(0, -1);
    return spec.split(',').map(Number).indexOf(s) > -1;
  }
  function render(s) {
    var p = T[s].split(':'), ang = (+p[0] + p[1] / 60) / 24 * 360;
    arc.setAttribute('stroke-dashoffset', (1998 * (1 - ang / 360)).toFixed(1));
    hand.style.transform = 'rotate(' + ang.toFixed(2) + 'deg)';
    q('[data-at]').forEach(function (el) { el.classList.toggle('off', s < +el.getAttribute('data-at')); });
    q('[data-show]').forEach(function (el) { el.classList.toggle('off', !show(el.getAttribute('data-show'), s)); });
    var who = s === 2 ? 'me' : s === 4 ? 'biz' : null;
    typing.classList.toggle('off', !who); typing.classList.toggle('me', who === 'me');
    sub.textContent = who === 'biz' ? 'typing…' : 'Business account'; sub.classList.toggle('typing-on', who === 'biz');
    slot.classList.toggle('off', s < 7);
  }
  function play() {
    clearInterval(timer); var s = 0; render(0); label.textContent = 'See our AI in action';
    timer = setInterval(function () { s++; render(s); if (s >= 7) { clearInterval(timer); label.textContent = 'Replay'; } }, 1150);
  }
  btn.addEventListener('click', play);
  if (!mq.matches) play(); else label.textContent = 'Replay';
})();

/* Bespoke AI & Automation hero: an operations inbox sorted by AI (plays once, then holds; "Replay" restarts). */
(function () {
  var root = document.querySelector('.bx'); if (!root) return;
  var q = function (s) { return root.querySelectorAll(s); };
  var label = root.querySelector('[data-bx-label]'), btn = root.querySelector('[data-bx-play]');
  var status = root.querySelector('[data-bx-status]'), appr = root.querySelector('[data-bx-approve]'), by = root.querySelector('[data-bx-by]');
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var timer = null;
  function show(spec, s) { return spec.slice(-1) === '+' ? s >= +spec.slice(0, -1) : spec.split(',').map(Number).indexOf(s) > -1; }
  function render(s) {
    q('[data-at]').forEach(function (el) { el.classList.toggle('off', s < +el.getAttribute('data-at')); });
    q('[data-tag]').forEach(function (el) { el.classList.toggle('off', s < +el.getAttribute('data-tag')); });
    q('[data-show]').forEach(function (el) { el.classList.toggle('off', !show(el.getAttribute('data-show'), s)); });
    appr.classList.toggle('done', s >= 4); appr.textContent = s >= 4 ? 'Approved' : 'Approve';
    by.classList.toggle('off', s < 4);
    status.textContent = s >= 7 ? 'All sorted' : 'AI sorting';
  }
  function play() {
    clearInterval(timer); var s = 0; render(0); label.textContent = 'See it in action';
    timer = setInterval(function () { s++; render(s); if (s >= 7) { clearInterval(timer); label.textContent = 'Replay'; } }, 1100);
  }
  btn.addEventListener('click', play);
  if (!mq.matches) play(); else label.textContent = 'Replay';
})();

/* mobile menu */
{
  const hdr = document.querySelector('header'), btn = document.querySelector('.menu-btn');
  if (hdr && btn) {
    btn.addEventListener('click', () => { const o = hdr.classList.toggle('open'); btn.setAttribute('aria-expanded', o ? 'true' : 'false'); });
    hdr.querySelectorAll('nav a').forEach(a => a.addEventListener('click', () => { hdr.classList.remove('open'); btn.setAttribute('aria-expanded','false'); }));
  }
}

/* fit the hero demo scenes to the screen on tablets and phones (scale to the stage's real width) */
{
  const scenes = [['.hm-stage', '.hm-inner', 820, 760], ['.bx-stage', '.bx-inner', 800, 640]];
  function fitScenes(){
    scenes.forEach(([st, inn, W, H]) => document.querySelectorAll(st).forEach(stage => {
      const inner = stage.querySelector(inn); if (!inner) return;
      const cards = inner.classList.contains('hm-inner') ? [...inner.querySelectorAll(':scope > .hm-card')] : [];
      cards.forEach(c => { if (!c.dataset.pos) c.dataset.pos = c.getAttribute('style') || ''; });
      const phone = inner.classList.contains('hm-inner') && window.innerWidth <= 600;
      stage.classList.toggle('hm-mobile', phone);
      if (phone) {
        /* phones: crop to the phone mock-up at a readable size and bring the cards in over it */
        const MOB = [[228, 300], [228, 300], [352, 552], [336, 150]];
        cards.forEach((c, i) => { const p = MOB[i]; if (p) { c.style.left = p[0] + 'px'; c.style.top = p[1] + 'px'; } });
        const s = stage.clientWidth / 380;
        inner.style.left = '0'; inner.style.marginLeft = '0'; inner.style.transformOrigin = '0 0';
        inner.style.transform = 'scale(' + s.toFixed(4) + ') translate(-220px,-40px)';
        stage.style.height = Math.ceil(710 * s) + 'px';
        return;
      }
      const bxPhone = inner.classList.contains('bx-inner') && window.innerWidth <= 600;
      stage.classList.toggle('bx-mobile', bxPhone);
      if (bxPhone) {
        /* phones: narrower inbox, cards brought in over it, shown at a readable size */
        const s = stage.clientWidth / 430;
        inner.style.left = '0'; inner.style.marginLeft = '0'; inner.style.transformOrigin = '0 0';
        inner.style.transform = 'scale(' + s.toFixed(4) + ') translate(-24px,-24px)';
        stage.style.height = Math.ceil(640 * s) + 'px';
        return;
      }
      cards.forEach(c => c.setAttribute('style', c.dataset.pos));
      if (window.innerWidth > 1099) { inner.style.cssText = ''; stage.style.height = ''; return; }
      const s = Math.min(0.8, stage.clientWidth / W);
      inner.style.left = Math.max(0, (stage.clientWidth - W * s) / 2) + 'px';
      inner.style.marginLeft = '0';
      inner.style.transformOrigin = '0 0';
      inner.style.transform = 'scale(' + s.toFixed(4) + ')';
      stage.style.height = Math.ceil(H * s) + 'px';
    }));
  }
  fitScenes();
  window.addEventListener('resize', fitScenes);
  window.addEventListener('orientationchange', fitScenes);
}

/* phones: hide the offering switch row while scrolling down, show it again when scrolling up */
{
  const hdr = document.querySelector('header'); let last = window.scrollY;
  if (hdr) window.addEventListener('scroll', () => {
    const y = window.scrollY;
    if (window.innerWidth > 600 || hdr.classList.contains('open')) { hdr.classList.remove('compact'); last = y; return; }
    if (y > 160 && y > last + 4) hdr.classList.add('compact');
    else if (y < last - 4 || y <= 160) hdr.classList.remove('compact');
    last = y;
  }, { passive: true });
}
