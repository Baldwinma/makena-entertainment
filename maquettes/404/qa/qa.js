// QA 404: 390 and 1440 px, overflow, errors, "did you mean" on several wrong paths, links, sticky bar, tracking. Shots in shots/.
const {chromium}=require('playwright');const path=require('path');const fs=require('fs');
const D=path.join(__dirname,'shots')+'/';fs.mkdirSync(D,{recursive:true});const F='file://'+path.join(__dirname,'..','index.html');
const CASES=['/afriskii-snow-trip','/dc-all-white','/dc-welcom-party.html','/jamaika','/tickets','/refund','/portimao-boat-party','/xyz123','/a','/<script>alert(1)</script>'];
(async()=>{const b=await chromium.launch();const out=[];
 for(const v of [{width:390,height:844},{width:1440,height:900}]){
  const ctx=await b.newContext({viewport:v,hasTouch:v.width<500});const p=await ctx.newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
  const tag=v.width<500?'m':'d';const r={w:v.width,cases:{}};
  for(const c of CASES){await p.goto(F+'#p='+encodeURIComponent(c));await p.reload();await p.waitForTimeout(150);
   r.cases[c]=await p.evaluate(()=>[document.querySelector('#pth').textContent,document.querySelector('#dym').hidden?'—':document.querySelector('#dyt').textContent])}
  r.scripts=await p.$$eval('script',x=>x.length);
  await p.goto(F);await p.reload();await p.waitForTimeout(1200);
  const H=await p.evaluate(()=>document.body.scrollHeight);
  for(let y=0,i=1;y<H;y+=v.height,i++){await p.evaluate(y=>scrollTo(0,y),y);await p.waitForTimeout(500);await p.screenshot({path:D+`${tag}-${i}.png`})}
  r.sticky=await p.evaluate(()=>document.querySelector('#sb').classList.contains('on'));
  await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(300);
  await p.click('#dym');r.toast=await p.textContent('#toast');await p.click('.tls .t3');
  r.layer=await p.evaluate(()=>dataLayer.map(e=>e.event+(e.to?':'+e.to:'')+(e.suggestion!==undefined?':'+e.suggestion:'')));
  r.overflow=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth]);r.errors=er;
  out.push(r);await ctx.close()}
 console.log(JSON.stringify(out,null,1));await b.close()})();
