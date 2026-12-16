import { serveur, chromium, horsLigne } from '/home/user/makena-entertainment/tests/aide.mjs';
import { CSS as CARD_CSS, CARTE, S4, TXT } from './2026-12-16-im-going.mjs' /* consts de la carte */;
const S = '/tmp/claude-0/s/696797096593/scratchpad/';
const K = '#e02c69';
const img = n => `/images/festival/portimao-2027/${n}.webp`;
const LG = '/images/logo-makena-2026.png';
const ic = d => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${d}</svg>`;
const UP = ic('<path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>');
const CAL = ic('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>');
const QR = ic('<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM18 18h3v3h-3z"/>');
const CP = ic('<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>');
const GO = ic('<path d="M9 6l6 6-6 6"/>');
const PEO = ic('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a5 5 0 0 1 3.5 6"/>');
const ZM = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';

const OFF = [
  { n: 'Sunday Funday', d: 'Sun 6 Jun · 4 PM', ph: 'sunday-funday', f: 'Selling fast' },
  { n: 'Brunch & Day Party', d: 'Sun 6 Jun · 12 PM', ph: 'brunch-day-party-june-6' },
  { n: 'Festival Kick-Off', d: 'Mon 7 Jun · 10 PM', ph: 'festival-kick-off' },
];
const CARD = (sc) => `<div class="th" style="width:${270 * sc}px;height:${480 * sc}px"><div class="c" style="--k:${K};--t:${TXT(K)};--k2:${K};transform:scale(${sc})">${CARTE(1, S4)}</div><span class="zm">${ZM}</span></div>`;

/* ---------- briques ---------- */
const HEAD = `<div class="hd"><img src="${LG}" alt="" width="34" height="34"><span class="hd-c">Cart</span></div>`;
const MERCI = `<p class="k">Order confirmed</p><h1 class="h1">Thank you, Ada!</h1><p class="mu">You're going to Portimão. Your tickets are in your inbox (ada@example.com).</p>`;
const TICKET = (extra = '') => `<div class="bx tk2"><img class="tk-im" src="${img('welcome-party')}" alt=""><div class="tk-tx"><p class="tk-n">Welcome Party</p><p class="tk-d">Sat 5 Jun 2027 · 10 PM – 4 AM</p><p class="tk-d">Portimão · 2 tickets</p></div></div>
<div class="row2"><button class="bo">${QR} Show QR codes</button><button class="bo">${CAL} Add to calendar</button></div>${extra}`;
const T = (t, n) => `<p class="t">${n ? `<span class="nb">${n}</span>` : ''}${t}</p>`;
const OFFRAIL = (prim = -1) => `<div class="rail">${OFF.map((o, i) => `<div class="of"><img src="${img(o.ph)}" alt=""><div class="of-b"><p class="of-n">${o.n}</p><p class="of-d">${o.d}</p>${o.f ? `<p class="fo">${o.f}</p>` : '<p class="fo fo0">&nbsp;</p>'}<div class="of-p"><span>From €15</span><button class="${i === prim ? 'bp sm' : 'bo sm'}">+ Add</button></div></div></div>`).join('')}</div>`;
const OFFLIST = (prim = -1) => `<div class="bx ls">${OFF.map((o, i) => `<div class="li"><img src="${img(o.ph)}" alt=""><div class="li-t"><p class="of-n">${o.n}</p><p class="of-d">${o.d}</p><p class="of-d">From €15</p>${o.f ? `<p class="fo">${o.f}</p>` : ''}</div><button class="${i === prim ? 'bp sm' : 'bo sm'}">+ Add</button></div>`).join('')}</div>`;
const DOTS = `<div class="dots"><span class="d on"></span><span class="d"></span><span class="d"></span><span class="d"></span><span class="dt">1 of 4 friends booked</span></div>`;
const LINK = `<div class="lk"><span class="lk-u">makenaevents.com/?i=k3v9q2ma</span><button class="lk-b" aria-label="Copy link">${CP}</button></div>`;
const FRIENDS = `<a class="bx fr">${PEO}<span><b>Coming with friends?</b><br><span class="mu2">Group checkout, each friend pays their part</span></span>${GO}</a>`;
const STORYINV = (prim = true, sc = .36) => `<div class="bx si">${CARD(sc)}<div class="si-t"><p class="mu3">Your card carries your invite link. 4 friends book, your next party is free.</p>${DOTS}<button class="${prim ? 'bp' : 'bo'}">${UP} Share to story</button><button class="tl">Edit my card</button></div></div>${LINK}`;

/* ---------- 5 propositions ---------- */
const V = [
  { t: '1 · Liste calme', h: () => `${MERCI}${TICKET()}${T('Complete your Portimão week')}${OFFRAIL()}${T('Bring 4, party free')}${STORYINV(true)}${FRIENDS}` },
  { t: '2 · Étapes numérotées', h: () => `${MERCI}${T('Your tickets', 1)}${TICKET()}${T('Complete your week', 2)}${OFFLIST()}${T('Share, party free', 3)}${STORYINV(true)}${FRIENDS}` },
  { t: '3 · Story en premier', h: () => `${MERCI}${TICKET()}<div class="bx cfbig">${T('Show you\'re going')}<div class="cfbgin">${CARD(.5)}<div class="si-t"><p class="mu3">Share your card. It carries your invite link: 4 friends book, your next party is free.</p>${DOTS}</div></div><button class="bp wd">${UP} Share to story</button>${LINK}</div>${T('Complete your Portimão week')}${OFFLIST()}${FRIENDS}` },
  { t: '4 · Billet + talon partage', h: () => `${MERCI}<div class="bx tal"><div class="tk2 nb0"><img class="tk-im" src="${img('welcome-party')}" alt=""><div class="tk-tx"><p class="tk-n">Welcome Party</p><p class="tk-d">Sat 5 Jun 2027 · 10 PM – 4 AM</p><p class="tk-d">Portimão · 2 tickets</p></div></div><div class="row2 in"><button class="bo">${QR} QR codes</button><button class="bo">${CAL} Calendar</button></div><div class="cutl"></div><div class="si in2">${CARD(.32)}<div class="si-t"><p class="t0">Bring 4, party free</p>${DOTS}<button class="bp">${UP} Share to story</button></div></div>${LINK}</div>${T('Complete your Portimão week')}${OFFRAIL()}${FRIENDS}` },
  { t: '5 · Offres d\'abord, lignes compactes', h: () => `${MERCI}${T('Complete your Portimão week')}${OFFLIST(0)}<div class="bx rows"><div class="rw">${QR}<span>Welcome Party · 2 tickets<br><span class="mu2">Sat 5 Jun 2027 · 10 PM · Portimão</span></span>${GO}</div><div class="rw">${CAL}<span>Add to calendar</span>${GO}</div><div class="rw">${UP}<span>Share to story<br><span class="mu2">1 of 4 friends booked · next party free</span></span>${GO}</div><div class="rw">${PEO}<span>Coming with friends?</span>${GO}</div></div>` },
];

const CSS = CARD_CSS.split('/* Réglages */')[0] + `
html.mk body{margin:0;background:#5f564e}
.pl{display:flex;gap:28px;padding:28px;align-items:flex-start}
.col{width:375px;flex:none}
.lab{font:600 15px/1.2 var(--body);color:#fff;margin:0 0 10px;white-space:nowrap}
.ph{width:375px;background:var(--sand);color:var(--ink);font:400 16px/1.5 var(--body);padding:0 16px 28px;box-sizing:border-box;border-radius:28px;overflow:hidden}
.ph p{margin:0}
.hd{display:flex;align-items:center;justify-content:space-between;height:56px;border-bottom:1px solid var(--line);margin:0 -16px 18px;padding:0 16px}
.hd-c{font:500 14px var(--body)}
.k{font:500 12px/1.2 var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--mut)}
.h1{font:400 26px/1.15 var(--dsp);margin:6px 0 6px!important;white-space:nowrap}
.mu{font-size:15px;color:var(--mut)}
.mu2{font-size:13px;color:var(--mut)}
.mu3{font-size:14px;line-height:1.45;color:var(--mut)}
.t{display:flex;align-items:center;gap:8px;font:400 18px/1.2 var(--dsp);margin:26px 0 10px!important;white-space:nowrap}
.t0{font:400 16px/1.2 var(--dsp);white-space:nowrap}
.nb{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;border:1.5px solid var(--h-act);color:var(--ink);font:600 13px var(--mono)}
.bx{background:var(--paper);border:1px solid var(--line);border-radius:16px}
.tk2{display:flex;gap:12px;padding:10px;margin-top:16px;align-items:center}
.tk2.nb0{margin:0;border:0}
.tk-im{width:96px;aspect-ratio:3/1;height:auto;object-fit:cover;border-radius:8px;flex:none;align-self:flex-start;margin-top:3px}
.tk-n{font:400 15px/1.25 var(--dsp)}
.tk-d{font-size:13.5px;color:var(--mut);line-height:1.4}
.row2{display:flex;gap:8px;margin-top:8px}.row2 button{flex:1}
.row2.in{padding:0 10px 10px;margin:0}
button{font-family:var(--body)}
.bo,.bp{min-height:44px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;gap:6px;font:500 14px var(--body);padding:0 14px;white-space:nowrap}
.bo{background:none;border:1px solid var(--line);color:var(--ink)}
.bp{background:var(--h-act);color:var(--h-act-t);border:0;font-weight:600}
.sm{min-height:44px;padding:0 14px;font-size:14px}
.wd{width:100%;margin-top:12px}
.tl{min-height:44px;background:none;border:0;color:var(--ink);font:500 14px var(--body);text-decoration:underline;text-underline-offset:3px;padding:0;align-self:flex-start}
.rail{display:flex;gap:10px;overflow:hidden;margin:0 -16px;padding:0 16px}
.of{flex:none;width:228px;background:var(--paper);border:1px solid var(--line);border-radius:16px;overflow:hidden}
.of img{width:100%;aspect-ratio:3/1;object-fit:cover;display:block}
.of-b{padding:10px 12px 12px}
.of-n{font:400 14.5px/1.25 var(--dsp);white-space:nowrap}
.of-d{font-size:13px;color:var(--mut)}
.fo{font:500 12px/1.4 var(--mono);color:var(--sun);letter-spacing:.04em;margin-top:2px!important}
.fo0{visibility:hidden}
.of-p{display:flex;align-items:center;justify-content:space-between;margin-top:8px;font:500 14px var(--body)}
.ls .li{display:flex;align-items:center;gap:10px;padding:10px;border-top:1px solid var(--line)}.ls .li:first-child{border-top:0}
.li img{width:84px;aspect-ratio:3/1;object-fit:cover;border-radius:8px;flex:none}
.li-t{flex:1;min-width:0}
.si{display:flex;gap:12px;padding:12px;align-items:center}
.si-t{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}
.th{position:relative;flex:none;border-radius:8px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.th .c{position:absolute;left:0;top:0;transform-origin:0 0}
.zm{position:absolute;right:5px;bottom:5px;width:26px;height:26px;border-radius:50%;background:rgba(21,21,21,.75);color:#FBF7EF;display:grid;place-items:center}
.dots{display:flex;align-items:center;gap:5px}
.d{flex:none;width:12px;height:12px;border-radius:50%;border:1.5px solid var(--mut);box-sizing:border-box}.d.on{background:var(--h-act);border-color:var(--h-act)}
.dt{font-size:13px;color:var(--mut);margin-left:4px}
.lk{display:flex;align-items:center;gap:6px;margin-top:8px;padding:0 4px 0 14px;min-height:48px;border:1px dashed var(--line);border-radius:12px}
.lk-u{flex:1;font:500 13px var(--mono);color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lk-b{width:44px;height:44px;border:0;background:none;color:var(--ink);display:grid;place-items:center}
.fr{display:flex;align-items:center;gap:12px;padding:14px;margin-top:26px;color:var(--ink);text-decoration:none;font-size:15px;line-height:1.35}
.fr>span{flex:1}
.cfbig{padding:14px;margin-top:16px}.cfbig .t{margin:0 0 12px!important}
.cfbgin{display:flex;gap:14px;align-items:center}
.tal{margin-top:16px;overflow:hidden}
.cutl{border-top:2px dashed var(--line);margin:0 0 0;position:relative}
.cutl:before,.cutl:after{content:"";position:absolute;top:-10px;width:18px;height:18px;border-radius:50%;background:var(--sand)}
.cutl:before{left:-10px}.cutl:after{right:-10px}
.in2{padding:14px 12px 4px}
.tal .lk{margin:8px 12px 12px}
.rows{margin-top:26px}
.rw{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 14px;border-top:1px solid var(--line);font-size:15px;line-height:1.35}.rw:first-child{border-top:0}
.rw>span{flex:1}
`;

const srv = await serveur(); const nav = await chromium.launch();
for (const th of ['light', 'dark']) {
  const ctx = await nav.newContext({ viewport: { width: 2100, height: 900 }, deviceScaleFactor: 1.5 }); await horsLigne(ctx);
  await ctx.addInitScript(t => localStorage.setItem('makena-theme', t), th);
  const p = await ctx.newPage();
  await p.goto(srv.url + '/');
  await p.evaluate(({ css, cols }) => {
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    document.body.className = ''; document.body.innerHTML = `<div class="pl">${cols}</div>`;
  }, { css: CSS, cols: V.map(v => `<div class="col"><p class="lab">${v.t}</p><div class="ph">${HEAD}${v.h()}</div></div>`).join('') });
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(1200);
  const over = await p.evaluate(() => [...document.querySelectorAll('.ph *')].filter(e => { const ph = e.closest('.ph').getBoundingClientRect(); const r = e.getBoundingClientRect(); return !e.closest('.rail') && !e.closest('.th') && r.width && (r.right > ph.right + 0.5 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'hidden' && !e.classList.contains('lk-u')); }).map(e => e.className + ':' + e.textContent.slice(0, 30)));
  console.log(th, over.slice(0, 15));
  await p.screenshot({ path: `${S}cf-${th}.png`, fullPage: true });
  await ctx.close();
}
await nav.close(); srv.close(); process.exit(0);
