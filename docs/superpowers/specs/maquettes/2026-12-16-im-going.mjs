import { serveur, chromium } from '/home/user/makena-entertainment/tests/aide.mjs';
const S = '/tmp/claude-0/s/696797096593/scratchpad/';
const PH = '/images/background-picture.jpg';
const FL = '/images/festival/portimao-2027/welcome-party.webp';
const LG = '/images/logo-makena-2026.png';
const IG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>';
const TXT = c => ['#FBF7EF', '#f58423'].includes(c) ? '#151515' : '#FBF7EF';
const p34 = (cls = '', pos = '50% 78%') => `<div class="p34 ${cls}"><img src="${PH}" alt="" style="object-position:${pos}"></div>`;
const fly = (cls = '') => `<img class="fly ${cls}" src="${FL}" alt="">`;
const TAMPON = (k, cls = '') => `<div class="tampon ${cls}"><svg viewBox="0 0 100 100"><defs><path id="cr${cls}" d="M50,50 m-38,0 a38,38 0 1,1 76,0 a38,38 0 1,1 -76,0"/></defs><circle cx="50" cy="50" r="48" fill="#151515"/><text font-size="8.6" font-weight="800" letter-spacing="1.2" fill="#FBF7EF"><textPath href="#cr${cls}">MAKENA ENTERTAINMENT · @MAKENA_ENTERTAINMENT ·</textPath></text></svg><img src="${LG}" alt=""></div>`;
const CSS = `
@font-face{font-family:Yt;src:url(/images/_maq-yt.woff2)}
*{box-sizing:border-box}
.tel{width:300px;background:#0f0c0a;border-radius:28px;padding:14px 15px 16px;color:#fff;font-family:var(--dsp),system-ui}
.c{position:relative;width:270px;height:480px;overflow:hidden;border-radius:14px;color:#151515;background:var(--k)}
.c p{margin:0}
.c svg{display:block}
.fly{display:block;width:100%;aspect-ratio:3/1;object-fit:cover}
.p34{position:relative;aspect-ratio:3/4;overflow:hidden}
.p34 img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.yt{font-family:Yt,cursive;font-weight:400;text-transform:none;letter-spacing:0}
.big{font-weight:800;text-transform:uppercase;letter-spacing:-.045em;line-height:.82}
.mono{font:600 9px/1.25 ui-monospace,Menlo,monospace;letter-spacing:.14em;text-transform:uppercase}
.ig{display:flex;align-items:center;gap:5px;font-weight:700;white-space:nowrap}.ig svg{width:15px;height:15px;flex:none}
.tampon{position:relative;width:96px;height:96px}
.tampon svg{position:absolute;inset:0;width:100%;height:100%}
.tampon img{position:absolute;inset:24px;width:48px;height:48px;object-fit:contain;background:#FBF7EF;border-radius:50%;padding:5px}

.tk{position:absolute;inset:10px;border-radius:12px;background:#151515;color:#FBF7EF;display:flex;flex-direction:column;overflow:hidden}
.tag{display:inline-block;padding:3px 8px 0;border-radius:6px;transform:rotate(-3deg);background:var(--k);color:var(--t);box-shadow:0 0 0 2px #151515}
.go{font-weight:800;text-transform:uppercase;letter-spacing:-.04em;line-height:.88;font-size:50px;color:#FBF7EF}
.go .tag{font-size:40px;margin-bottom:4px}
.ev{font-size:15px;font-weight:800;text-transform:uppercase;line-height:1.05}
.ou{font-size:11px;line-height:1.35;opacity:.85}
.hero{position:relative;flex:1;min-height:0;overflow:hidden}
.hero img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.hero:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.35),rgba(0,0,0,0) 25%,rgba(0,0,0,0) 50%,rgba(0,0,0,.8))}
.hero .tx{position:absolute;left:12px;right:12px;bottom:12px;z-index:1}
.cut{position:relative;border-top:2px dashed rgba(251,247,239,.55);flex:none}
.cut:before,.cut:after{content:"";position:absolute;top:-11px;left:-11px;width:20px;height:20px;border-radius:50%;background:var(--k)}
.cut:after{left:auto;right:-11px}
.stub{flex:none;display:flex;align-items:center;gap:10px;padding:10px 12px 12px;background:#FBF7EF;color:#151515}
.stub img{height:50px;flex:none}
.stub .n{font-size:12.5px;font-weight:800;letter-spacing:.04em;white-space:nowrap}
.stub .ig{font-size:13.5px;margin-top:3px}
.stub .w{font:600 9.5px ui-monospace,Menlo,monospace;letter-spacing:.1em;opacity:.6;margin-top:3px}
.hd{flex:none}

/* A : flyer, puis photo jusqu'au flyer avec infos et nom dessus */
.hero:after{background:linear-gradient(180deg,rgba(0,0,0,.78),rgba(0,0,0,.35) 26%,rgba(0,0,0,0) 45%,rgba(0,0,0,0) 55%,rgba(0,0,0,.82))}
.hero .top{position:absolute;left:12px;right:12px;top:10px;z-index:1}
.hero .top .ev{font-size:16px}
.hero .top .ou{font-size:11px;opacity:.9}
.bar{position:absolute;left:12px;top:10px;bottom:auto;width:28px;height:4px;border-radius:2px;background:var(--k)}
.hero .top.av{padding-top:10px}
.lgw{position:relative;overflow:hidden;flex:none}
.lgw img{position:absolute;max-width:none}
.st{flex:none;background:#FBF7EF;color:#151515;display:flex}
.st p{margin:0}
.st .ig{font-size:11px;letter-spacing:-.01em;gap:4px}.st .ig svg{width:13px;height:13px}
.st .w{font:600 9.5px ui-monospace,Menlo,monospace;letter-spacing:.1em;opacity:.65;white-space:nowrap}
.bas{display:flex;justify-content:space-between;align-items:center;gap:8px}
.bas .ig{font-size:10px}.bas .ig svg{width:12px;height:12px}.bas .w{font:700 10px var(--dsp),system-ui;letter-spacing:0;opacity:.7}
/* 1 : logo centré, une ligne de textes en bas */
.s1{flex-direction:column;align-items:stretch;gap:6px;padding:8px 10px 9px}.s1 .lg{align-self:center}
/* 2 : logo à gauche, textes empilés calés en bas à droite */
.s2{align-items:flex-end;justify-content:space-between;padding:8px 12px 9px}.s2 .tx{display:flex;flex-direction:column;align-items:flex-end;gap:4px}
/* 3 : talon couleur, logo sur pastille, ligne de textes en bas */
.s3{background:var(--k);color:var(--t);align-items:flex-end;gap:10px;padding:7px 12px 9px 8px}.s3 .pas{background:#FBF7EF;border-radius:10px;padding:4px;flex:none}.s3 .bas{flex:1;flex-direction:column;align-items:flex-end;gap:4px}.s3 .bas .ig{font-size:11px}.s3 .w{opacity:.85}
/* 4 : deux cases, textes en bas de la case droite */
.s4{align-items:stretch}.s4 .c1{display:grid;place-items:center;padding:6px 10px;border-right:2px dashed rgba(21,21,21,.25)}.s4 .c2{flex:1;display:flex;flex-direction:column;justify-content:flex-end;gap:4px;padding:0 12px 9px}
/* 5 : logo centré, filet, textes en bas centrés */
.s5{flex-direction:column;align-items:center;gap:5px;padding:7px 10px 8px}.s5 .bas{justify-content:center;gap:6px;width:100%;border-top:1px solid rgba(21,21,21,.12);padding-top:5px}.s5 .pt2{width:3px;height:3px;border-radius:50%;background:currentColor;opacity:.4}
/* Réglages */
.rg{display:flex;flex-direction:column;gap:6px;margin-top:12px}
.lig{display:flex;align-items:center;gap:6px;min-height:44px}
.lb{font-size:14px}
.pt{width:32px;height:32px;border-radius:50%;border:2px solid #0f0c0a;outline:2px solid transparent;margin:6px 3px;flex:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.3)}
.pt.on{outline-color:#fff}
.sw{margin-left:auto;width:44px;height:26px;border-radius:13px;background:#f58423;position:relative}.sw:after{content:"";position:absolute;right:3px;top:3px;width:20px;height:20px;border-radius:50%;background:#fff}
.sw.off{background:#4a3f37}.sw.off:after{right:auto;left:3px}
.nv{margin-left:auto;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:none;color:#fff}
.b1{min-height:48px;border-radius:999px;background:#f58423;color:#151515;border:0;font:600 16px var(--dsp),system-ui}
.b2{min-height:44px;border-radius:999px;background:none;color:#fff;border:1px solid rgba(255,255,255,.3);font:500 15px var(--dsp),system-ui}
`;
const COUL = ['#219c9a', '#e02c69', '#f58423', '#FBF7EF', '#151515'];
const SH = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>';
const reg = (k, n) => `<div class="rg"><div class="lig"><span class="lb">Show my name</span><span class="sw${n ? '' : ' off'}"></span></div>
<div class="lig">${COUL.map(c => `<span class="pt${c === k ? ' on' : ''}" style="background:${c}"></span>`).join('')}<button class="nv" aria-label="New photo">${SH}</button></div>
<button class="b1">Share to story</button><button class="b2">Copy event link</button></div>`;
const OU = 'Sat 5 June 2027 · 10 PM – 4 AM · Portimão';
const NOM = n => n ? `<span class="tag">Keisha</span><br>is going` : `I'm<br>going`;
const LOGO = h => `<img class="lg" src="${LG}" alt="" style="width:${h}px;height:${h}px;object-fit:contain;flex:none;display:block">`;
const HERO = (n, pos = '50% 80%') => `<div class="hero"><img src="${PH}" alt="" style="object-position:${pos}"><div class="top"><p class="ev">Welcome Party</p><p class="ou">${OU}</p></div><div class="tx"><p class="go">${NOM(n)}</p></div></div>`;
const CARTE = (n, stub) => `<div class="tk">${fly()}${HERO(n)}<div class="cut"></div>${stub}</div>`;
const S1 = `<div class="st s1">${LOGO(42)}<div class="bas"><p class="ig">${IG}@makena_entertainment</p><p class="w">makenaevents.com</p></div></div>`;
const S2 = `<div class="st s2">${LOGO(50)}<div class="tx"><p class="ig">${IG}@makena_entertainment</p><p class="w">makenaevents.com</p></div></div>`;
const S3 = `<div class="st s3"><div class="pas">${LOGO(40)}</div><div class="bas"><p class="ig">${IG}@makena_entertainment</p><p class="w">makenaevents.com</p></div></div>`;
const S4 = `<div class="st s4"><div class="c1">${LOGO(46)}</div><div class="c2"><p class="ig">${IG}@makena_entertainment</p><p class="w">makenaevents.com</p></div></div>`;
const S5 = `<div class="st s5">${LOGO(40)}<div class="bas"><p class="ig">${IG}@makena_entertainment</p><span class="pt2"></span><p class="w">makenaevents.com</p></div></div>`;
const M = [
  { t: 'A1 Logo centré, ligne en bas', k: '#e02c69', n: 1, h: () => CARTE(1, S1) },
  { t: 'A2 Logo gauche, textes en bas à droite', k: '#219c9a', n: 1, h: () => CARTE(1, S2) },
  { t: 'A3 Talon couleur', k: '#f58423', n: 1, h: () => CARTE(1, S3) },
  { t: 'A4 Deux cases', k: '#e02c69', n: 1, h: () => CARTE(1, S4) },
  { t: 'A5 Logo, filet, ligne centrée', k: '#151515', n: 0, h: () => CARTE(0, S5) },
];
const srv = await serveur(); const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1700, height: 900 }, deviceScaleFactor: 2 });
await p.goto(srv.url + '/'); await p.waitForTimeout(400);
const html = M.map(m => `<figure style="margin:0"><figcaption style="font:600 15px system-ui;margin:0 0 10px;color:#1a1410">${m.t}</figcaption><div class="tel"><div class="c" style="background:var(--k);--k:${m.k};--t:${TXT(m.k)};--k2:${m.k === '#151515' ? '#FBF7EF' : m.k}">${m.h()}</div>${reg(m.k, m.n)}</div></figure>`).join('');
await p.evaluate(({ CSS, html }) => { const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); document.body.innerHTML = `<div style="display:flex;gap:22px;padding:26px;background:#ddd5c8">${html}</div>`; }, { CSS, html });
await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(1500);
const h = await p.evaluate(() => document.body.firstElementChild.getBoundingClientRect().height);
await p.screenshot({ path: S + 'ig9-planche.png', clip: { x: 0, y: 0, width: 1700, height: Math.ceil(h) } });
await b.close(); process.exit(0);
