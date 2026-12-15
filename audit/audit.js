const { chromium, devices } = require('playwright');
const fs = require('fs');
const OUT = '/tmp/claude-0/s/696797096593/scratchpad/shots';
const BASE = 'https://makenaevents.com';
const pages = ['/', '/trips', '/afronation', '/afriskii', '/jamaica', '/punta-cana', '/afro-plus-dc', '/fete-de-la-musique', '/events/dc-welcome-party', '/events/portimao-wet-dreams', '/sign-up', '/ambassador', '/pool-parties-portimao', '/afronation-after-parties-portimao', '/afronation-portimao-faq', '/privacy', '/terms', '/refunds', '/does-not-exist'];
const vps = { m: { viewport: { width: 375, height: 812 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' }, d: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 } };
(async () => {
  const browser = await chromium.launch();
  const results = [];
  for (const [vk, vp] of Object.entries(vps)) {
    for (const p of pages) {
      const ctx = await browser.newContext(vp);
      const page = await ctx.newPage();
      const reqs = []; const errs = [];
      page.on('response', async r => { try { const h = r.headers(); reqs.push({ u: r.url(), s: r.status(), t: h['content-type'] || '', l: +(h['content-length'] || 0), enc: h['content-encoding'] || '' }); } catch {} });
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
      page.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 160)));
      await page.addInitScript(() => { window.__m = { cls: 0, lcp: 0 }; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); new PerformanceObserver(l => { const e = l.getEntries(); window.__m.lcp = e[e.length - 1].startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); });
      let status = 0;
      try { const r = await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 45000 }); status = r.status(); } catch (e) { errs.push('NAV ' + e.message.slice(0, 100)); }
      await page.waitForTimeout(1500);
      const name = (p === '/' ? 'home' : p.slice(1).replace(/\//g, '_'));
      try { await page.screenshot({ path: `${OUT}/${vk}-${name}-fold.png` }); await page.screenshot({ path: `${OUT}/${vk}-${name}-full.png`, fullPage: true }); } catch (e) { errs.push('SHOT ' + e.message.slice(0, 80)); }
      const info = await page.evaluate(() => {
        const q = s => [...document.querySelectorAll(s)];
        const vis = e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
        const inter = q('a,button,input,select,textarea,[role=button]').filter(vis);
        const small = inter.filter(e => { const r = e.getBoundingClientRect(); return r.width < 44 || r.height < 44; });
        const txt = q('p,li,span,a,td,label,div,h1,h2,h3,h4,h5,h6,button,small').filter(e => e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1) && vis(e));
        const tiny = txt.filter(e => parseFloat(getComputedStyle(e).fontSize) < 12);
        const weights = new Set(txt.map(e => getComputedStyle(e).fontWeight));
        const fams = new Set(txt.map(e => getComputedStyle(e).fontFamily.split(',')[0].trim()));
        const inputsSmall = q('input,select,textarea').filter(vis).filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).length;
        const noLabel = q('input:not([type=hidden]):not([type=submit]),select,textarea').filter(vis).filter(e => !e.labels?.length && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')).length;
        const imgs = q('img');
        const meta = n => document.querySelector(`meta[name="${n}"],meta[property="${n}"]`)?.content || null;
        const ld = q('script[type="application/ld+json"]').map(s => { try { const j = JSON.parse(s.textContent); return (j['@type'] || (j['@graph'] || []).map(x => x['@type'])); } catch { return 'INVALID'; } });
        const grad = q('*').filter(e => /gradient/.test(getComputedStyle(e).backgroundImage)).length;
        const blur = q('*').filter(e => { const c = getComputedStyle(e); return (c.backdropFilter && c.backdropFilter !== 'none') || (c.webkitBackdropFilter && c.webkitBackdropFilter !== 'none'); }).length;
        return { title: document.title, lang: document.documentElement.lang, h1: q('h1').map(h => h.textContent.trim().slice(0, 70)), h1n: q('h1').length, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, height: document.documentElement.scrollHeight, inter: inter.length, small: small.length, smallEx: small.slice(0, 4).map(e => (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 25) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height)), tiny: tiny.length, weights: [...weights], fams: [...fams], inputsSmall, noLabel, imgs: imgs.length, noAlt: imgs.filter(i => !i.hasAttribute('alt')).length, emptyAlt: imgs.filter(i => i.getAttribute('alt') === '').length, lazy: imgs.filter(i => i.loading === 'lazy').length, nat: imgs.filter(i => i.naturalWidth > 0 && i.clientWidth > 0 && i.naturalWidth > i.clientWidth * 2.5).length, viewport: meta('viewport'), theme: meta('theme-color'), desc: meta('description'), ogimg: meta('og:image'), ogtitle: meta('og:title'), canon: document.querySelector('link[rel=canonical]')?.href || null, hreflang: q('link[rel=alternate][hreflang]').length, manifest: !!document.querySelector('link[rel=manifest]'), ld, grad, blur, emoji: (document.body.innerText.match(/\p{Extended_Pictographic}/gu) || []).length, hasMain: !!document.querySelector('main'), skip: !!document.querySelector('a[href^="#"][class*=skip],.skip-link'), focusCss: [...document.styleSheets].some(s => { try { return [...s.cssRules].some(r => /focus-visible/.test(r.cssText)); } catch { return false; } }), reducedMotion: [...document.styleSheets].some(s => { try { return [...s.cssRules].some(r => r.media && /prefers-reduced-motion/.test(r.media.mediaText)); } catch { return false; } }), videos: q('video').length, iframes: q('iframe').map(f => f.src.slice(0, 60)), ctas: q('a,button').filter(vis).map(e => e.textContent.trim()).filter(t => /ticket|book|buy|reserve|get|checkout|join/i.test(t)).slice(0, 6), nav: q('nav a').filter(vis).map(a => a.textContent.trim()).slice(0, 12) };
      });
      const tot = reqs.reduce((a, r) => a + r.l, 0);
      const by = {}; reqs.forEach(r => { const k = r.t.split(';')[0].split('/')[0] + (r.t.includes('javascript') ? 'js' : r.t.includes('css') ? 'css' : r.t.includes('font') ? 'font' : ''); by[k] = (by[k] || 0) + r.l; });
      const hosts = {}; reqs.forEach(r => { try { const h = new URL(r.u).host; hosts[h] = (hosts[h] || 0) + 1; } catch {} });
      const m = await page.evaluate(() => window.__m);
      const big = reqs.filter(r => r.l > 300000).map(r => r.u.split('/').slice(-1)[0].slice(0, 40) + ' ' + Math.round(r.l / 1024) + 'KB');
      results.push({ vp: vk, p, status, ...info, reqN: reqs.length, kb: Math.round(tot / 1024), by, hosts, big, lcp: Math.round(m.lcp), cls: +m.cls.toFixed(3), errs: errs.slice(0, 4), failed: reqs.filter(r => r.s >= 400).map(r => r.s + ' ' + r.u.slice(0, 70)).slice(0, 4) });
      await ctx.close();
    }
  }
  fs.writeFileSync('/tmp/claude-0/s/696797096593/scratchpad/audit.json', JSON.stringify(results, null, 1));
  await browser.close();
  console.log('done', results.length);
})();
