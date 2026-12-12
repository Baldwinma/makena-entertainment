// QA legal pages: 390 and 1440 px, overflow, errors, doc switcher, section bar, deep links, cross-links, refund simulator, request form, rights, copy link, tracking. Shots in shots/.
const {chromium}=require('playwright');const path=require('path');const fs=require('fs');
const D=path.join(__dirname,'shots')+'/';fs.mkdirSync(D,{recursive:true});const F='file://'+path.join(__dirname,'..','index.html');
(async()=>{const b=await chromium.launch();const out=[];
 for(const v of [{width:390,height:844},{width:1440,height:900}]){
  const ctx=await b.newContext({viewport:v,hasTouch:v.width<500});const p=await ctx.newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
  const tag=v.width<500?'m':'d';const r={w:v.width};
  for(const d of ['terms','privacy','refunds']){
   await p.goto(F+'#'+d);await p.waitForTimeout(700);
   r[d]={title:await p.textContent('#ttl'),sections:await p.$$eval('.lgs h2',x=>x.map(e=>e.textContent)),tabs:await p.$$eval('#tpl a',x=>x.map(e=>e.textContent)),pressed:await p.$eval('#docs [aria-pressed=true]',e=>e.textContent),ov:await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)};
   const H=await p.evaluate(()=>document.body.scrollHeight);
   for(let y=0,i=1;y<H;y+=v.height,i++){await p.evaluate(y=>scrollTo(0,y),y);await p.waitForTimeout(650);await p.screenshot({path:D+`${tag}-${d}-${i}.png`})}
  }
  // switcher
  await p.goto(F);await p.waitForTimeout(500);r.default=await p.$eval('#docs [aria-pressed=true]',e=>e.textContent);
  await p.click('#docs [data-d=refunds]');await p.waitForTimeout(600);r.switched=[await p.textContent('#ttl'),await p.evaluate(()=>location.hash),await p.evaluate(()=>document.title)];
  // simulator
  const sim=async val=>{await p.$eval('#dd',(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))},val);return [await p.textContent('#ddo'),await p.textContent('#amt'),await p.textContent('#simw')]};
  r.sim={d90:await sim(90),d60:await sim(60),d30:await sim(30),d29:await sim(29),d0:await sim(0)};
  await sim(45);await p.evaluate(()=>document.querySelector('#sim').scrollIntoView({block:'center'}));await p.waitForTimeout(700);await p.screenshot({path:D+tag+'-sim.png'});
  // request form: empty submit, then fill
  await p.evaluate(()=>document.querySelector('#rq').scrollIntoView({block:'center'}));
  await p.click('#rq button[type=submit]');r.formErr=await p.$$eval('#rq .er',x=>x.map(e=>e.textContent));r.focus=await p.evaluate(()=>document.activeElement.id);
  await p.screenshot({path:D+tag+'-form-err.png'});
  await p.fill('#rn','Keisha <b>Brown</b>');r.cleared=await p.textContent('#er-rn');
  await p.fill('#ro','mkn-4f7q2k9d');await p.selectOption('#rr',{index:3});
  await p.click('#rq button[type=submit]');await p.waitForTimeout(200);r.mailto=decodeURIComponent(await p.getAttribute('#rq','data-href')||'');
  // cross link terms -> refunds-trips
  await p.goto(F+'#terms');await p.waitForTimeout(400);await p.click('#terms-trips a[data-in]');await p.waitForTimeout(900);
  r.cross=[await p.evaluate(()=>location.hash),await p.textContent('#ttl'),await p.evaluate(()=>Math.round(document.getElementById('refunds-trips').getBoundingClientRect().top))];
  r.activeTab=await p.$eval('#tpl a[aria-current]',e=>e.textContent);
  // deep link
  await p.goto(F+'#privacy-rights');await p.waitForTimeout(900);r.deep=[await p.textContent('#ttl'),await p.evaluate(()=>Math.round(document.getElementById('privacy-rights').getBoundingClientRect().top))];
  r.rights=await p.$$eval('.rts a',x=>x.map(e=>e.querySelector('b').textContent+'|'+decodeURIComponent(e.href.split('subject=')[1].split('&')[0])));
  await p.screenshot({path:D+tag+'-rights.png'});
  // footer link switches doc
  await p.click('footer a[href="#refunds"]');await p.waitForTimeout(700);r.footer=[await p.textContent('#ttl'),await p.evaluate(()=>scrollY)];
  await ctx.grantPermissions(['clipboard-read','clipboard-write']).catch(()=>{});
  await p.click('.lgs .cpl');await p.waitForTimeout(200);r.toast=await p.textContent('#toast');
  r.layer=await p.evaluate(()=>dataLayer.map(e=>e.event));
  r.overflow=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth]);r.errors=er;
  out.push(r);await ctx.close()}
 console.log(JSON.stringify(out,null,1));await b.close()})();
