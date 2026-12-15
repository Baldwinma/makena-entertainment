// QA v2: 390 and 1440 px, overflow, errors, stickers, search panel (hits, highlight, no result, escaping), chapters, chapter bar, deep link, tracking. Shots in shots/.
const {chromium}=require('playwright');const path=require('path');const fs=require('fs');
const D=path.join(__dirname,'shots')+'/';fs.mkdirSync(D,{recursive:true});const F='file://'+path.join(__dirname,'..','index.html');
(async()=>{const b=await chromium.launch();const out=[];
 for(const v of [{width:390,height:844},{width:1440,height:900}]){
  const ctx=await b.newContext({viewport:v,hasTouch:v.width<500});const p=await ctx.newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
  await p.goto(F);await p.waitForTimeout(700);const tag=v.width<500?'m':'d';const r={w:v.width};
  r.chapters=await p.$$eval('.stgh h2',x=>x.map(e=>e.textContent));r.questions=await p.$$eval('.stg .acc button',x=>x.length);
  const H=await p.evaluate(()=>document.body.scrollHeight);
  for(let y=0,i=1;y<H;y+=v.height,i++){await p.evaluate(y=>scrollTo(0,y),y);await p.waitForTimeout(700);await p.screenshot({path:D+`${tag}-${i}.png`})}
  await p.evaluate(()=>document.querySelector('#refunds').scrollIntoView());await p.waitForTimeout(800);
  r.activeChapter=await p.$eval('#tpl a[aria-current]',e=>e.textContent);
  await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(300);
  await p.click('#stk2 button[data-id="night-dress"]');await p.waitForTimeout(300);r.sticker=[await p.textContent('#ans h2'),await p.textContent('.ansb')];
  await p.screenshot({path:D+tag+'-sticker.png'});
  await p.click('[data-go]');await p.waitForTimeout(900);r.go=[await p.getAttribute('#night-dress','aria-expanded'),await p.evaluate(()=>location.hash)];
  await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(300);
  await p.fill('#q','refund');await p.waitForTimeout(900);r.hits=await p.textContent('#ans .mono');r.marks=await p.$$eval('#ans mark',x=>x.length);
  await p.screenshot({path:D+tag+'-search.png'});
  await p.click('.sres button:nth-child(2)');r.picked=await p.textContent('#ans h2');
  await p.fill('#q','<img src=x onerror=alert(1)>');await p.waitForTimeout(900);r.nores=await p.textContent('#ans h2');r.imgs=await p.$$eval('#ans img',x=>x.length);
  await p.screenshot({path:D+tag+'-nores.png'});
  await p.click('#qx');r.cleared=await p.evaluate(()=>document.querySelector('#ans').hidden);
  await p.click('#trips-deposit');r.open=await p.getAttribute('#trips-deposit','aria-expanded');
  r.layer=await p.evaluate(()=>dataLayer.map(e=>e.event+(e.q?':'+e.q:'')));
  await p.goto(F+'#refunds-trip');await p.waitForTimeout(600);r.deep=await p.getAttribute('#refunds-trip','aria-expanded');
  r.overflow=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth]);r.errors=er;
  out.push(r);await ctx.close()}
 console.log(JSON.stringify(out,null,1));await b.close()})();
