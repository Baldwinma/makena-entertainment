const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();
for(const [w,h,n] of [[375,800,'m'],[1280,900,'d']]){
const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:1});const p=await c.newPage();const errs=[];
p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/ERR_|fonts|net::/.test(m.text()))errs.push(m.text())});
await p.goto('file://'+process.cwd()+'/index.html');await p.waitForTimeout(1200);
const r=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,h:document.documentElement.scrollHeight,empty:[...document.querySelectorAll('[data-render]')].filter(e=>!e.innerHTML.trim()).map(e=>e.dataset.render),secs:document.querySelectorAll('.sec').length,phones:document.querySelectorAll('.phone').length,bwf:[...document.querySelectorAll('.bwf')].map(e=>Math.round(e.getBoundingClientRect().height))}));
console.log(n,JSON.stringify(r),errs.slice(0,5));
await p.screenshot({path:`qa-${n}-top.png`});
for(const id of ['gal-m','desk','proto','s16','s9']){const el=await p.$('#'+id);if(el){await el.scrollIntoViewIfNeeded();await p.waitForTimeout(300);await p.screenshot({path:`qa-${n}-${id}.png`})}}
await c.close()}
await b.close()})()
