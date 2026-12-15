const {chromium}=require('playwright');
const path=require('path');const D=path.join(__dirname,'shots')+'/';require('fs').mkdirSync(D,{recursive:true});const F='file://'+path.join(__dirname,'..','index.html');
(async()=>{const b=await chromium.launch();const out=[];
 for(const v of [{width:390,height:844},{width:1440,height:900}]){
  const p=await (await b.newContext({viewport:v,hasTouch:v.width<500})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
  await p.goto(F);await p.waitForTimeout(700);const tag=v.width<500?'m':'d';
  const H=await p.evaluate(()=>document.body.scrollHeight);
  for(let y=0,i=0;y<H;y+=v.height,i++){await p.evaluate(y=>scrollTo(0,y),y);await p.waitForTimeout(800);await p.screenshot({path:D+`${tag}${i}.png`})}
  const f=[];await p.evaluate(()=>document.querySelector('#em-jamaica').scrollIntoView({block:'center'}));
  await p.click('.ilf[data-k=jamaica] button');f.push(await p.textContent('#er-fn-jamaica'),await p.textContent('#er-em-jamaica'),await p.evaluate(()=>document.activeElement.id));
  await p.fill('#fn-jamaica','Keisha');await p.fill('#em-jamaica','abc@');await p.locator('#em-jamaica').blur();f.push(await p.textContent('#er-fn-jamaica'),await p.textContent('#er-em-jamaica'));
  await p.fill('#em-jamaica','keisha@mail.com');f.push(await p.textContent('#er-em-jamaica'));
  await p.click('.ilf[data-k=jamaica] button');await p.waitForTimeout(800);f.push(await p.textContent('.okm'));
  await p.fill('#fn-portimao','<b>Ana</b>');await p.fill('#em-portimao','ana@mail.com');await p.click('.ilf[data-k=portimao] button');await p.waitForTimeout(800);f.push(await p.$$eval('.okm',x=>x.map(e=>e.innerHTML.slice(0,90))));
  await p.click('.okm .btn');f.push(await p.evaluate(()=>JSON.stringify(window.dataLayer)));
  await p.evaluate(()=>document.querySelector('.okm').scrollIntoView({block:'center'}));await p.waitForTimeout(400);await p.screenshot({path:D+`${tag}-form.png`});
  await p.evaluate(()=>document.querySelector('#fn-portimao')&&0);
  await p.evaluate(()=>document.querySelector('#flt').scrollIntoView({block:'center'}));await p.click('#flt button[data-v=past]');await p.waitForTimeout(900);
  f.push(await p.$$eval('.tc',c=>c.length));await p.screenshot({path:D+`${tag}-past.png`});
  out.push([v.width,await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth]),er,f]);
 }
 console.log(JSON.stringify(out));await b.close()})();
