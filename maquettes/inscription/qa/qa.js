// QA: 390 and 1440 px, overflow, errors, form validation, success state, tracking. Shots in shots/.
const {chromium}=require('playwright');const path=require('path');const fs=require('fs');
const D=path.join(__dirname,'shots')+'/';fs.mkdirSync(D,{recursive:true});const F='file://'+path.join(__dirname,'..','index.html');
(async()=>{const b=await chromium.launch();const out=[];
 for(const v of [{width:390,height:844},{width:1440,height:900}]){
  const ctx=await b.newContext({viewport:v,hasTouch:v.width<500});const p=await ctx.newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
  await p.goto(F);await p.waitForTimeout(700);const tag=v.width<500?'m':'d';const r={w:v.width};
  const H=await p.evaluate(()=>document.body.scrollHeight);
  for(let y=0,i=1;y<H;y+=v.height,i++){await p.evaluate(y=>scrollTo(0,y),y);await p.waitForTimeout(600);await p.screenshot({path:D+`${tag}-${i}.png`})}
  r.sticky=await p.evaluate(()=>document.querySelector('#sb').classList.contains('on'));
  await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(300);
  r.formTop=await p.evaluate(()=>Math.round(document.querySelector('#sbt').getBoundingClientRect().bottom));
  await p.click('#sbt');r.errEmpty=[await p.textContent('#er-fn'),await p.textContent('#er-em')];r.focus=await p.evaluate(()=>document.activeElement.id);
  await p.fill('#fn','<b>Keisha</b>');await p.fill('#em','keisha@mail');await p.focus('#fn');r.errBlur=await p.textContent('#er-em');
  await p.fill('#em','keisha@mail.com');r.errClear=await p.textContent('#er-em');
  await p.click('.chs label:nth-of-type(1)');await p.screenshot({path:D+tag+'-filled.png'});
  await p.click('#sbt');await p.waitForTimeout(1300);
  r.title=await p.textContent('.okh');r.events=await p.$$eval('.evc b',x=>x.map(e=>e.textContent));
  await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(200);await p.evaluate(()=>document.querySelector('#join').scrollIntoView());await p.waitForTimeout(500);
  await p.screenshot({path:D+tag+'-success.png'});
  await p.click('#cpy');await p.click('#wac');
  r.layer=await p.evaluate(()=>dataLayer.map(e=>e.event+(e.cities?':'+e.cities:'')));
  r.overflow=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth]);r.errors=er;
  out.push(r);await ctx.close()}
 console.log(JSON.stringify(out,null,1));await b.close()})();
