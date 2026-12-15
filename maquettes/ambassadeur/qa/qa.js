// QA: 390 and 1440 px, overflow, errors, calculator, 2-step form, duplicate email, success, tracking. Shots in shots/.
const {chromium}=require('playwright');const path=require('path');const fs=require('fs');
const D=path.join(__dirname,'shots')+'/';fs.mkdirSync(D,{recursive:true});const F='file://'+path.join(__dirname,'..','index.html');
(async()=>{const b=await chromium.launch();const out=[];
 for(const v of [{width:390,height:844},{width:1440,height:900}]){
  const ctx=await b.newContext({viewport:v,hasTouch:v.width<500});const p=await ctx.newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
  await p.goto(F);await p.waitForTimeout(700);const tag=v.width<500?'m':'d';const r={w:v.width};
  const H=await p.evaluate(()=>document.body.scrollHeight);
  for(let y=0,i=1;y<H;y+=v.height,i++){await p.evaluate(y=>scrollTo(0,y),y);await p.waitForTimeout(600);await p.screenshot({path:D+`${tag}-${i}.png`})}
  // calculator
  r.calc0=[await p.textContent('#pp'),await p.textContent('#py')];
  await p.$eval('#rg',e=>{e.value=20;e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))});
  await p.click('#tsg button[data-t=elite]');r.calc1=[await p.textContent('#rgo'),await p.textContent('#pp'),await p.textContent('#py')];
  await p.locator('#earn').scrollIntoViewIfNeeded();await p.waitForTimeout(500);await p.screenshot({path:D+tag+'-calc.png'});
  // step 1 errors
  await p.click('#nx');r.err1=await p.$$eval('#s1 .er',x=>x.map(e=>e.textContent).filter(Boolean));r.focus=await p.evaluate(()=>document.activeElement.id);
  await p.fill('#fn','<i>Keisha</i>');await p.fill('#ln','Moore');await p.fill('#em','applied@mail.com');
  await p.click('#cty label:nth-of-type(3)');r.otherShown=await p.isVisible('#co');await p.click('#nx');r.errCity=await p.textContent('#er-co');
  await p.fill('#co','Atlanta');await p.click('#nx');await p.waitForTimeout(600);r.step=await p.textContent('#sn');r.s2=await p.isVisible('#s2');
  await p.click('#sbt');r.errWhy=await p.textContent('#er-wy');
  await p.fill('#wy','My crew');r.cnt=await p.textContent('#wyc');
  await p.fill('#wy','My crew of 30 from Howard, we go out every weekend.');r.cnt2=await p.textContent('#wyc');
  await p.selectOption('#hh','friend');await p.screenshot({path:D+tag+'-step2.png'});
  await p.click('#sbt');await p.waitForTimeout(1100);r.dup=await p.textContent('#er-srv');
  await p.click('#bk');await p.fill('#em','keisha@mail.com');await p.click('#nx');await p.waitForTimeout(300);await p.click('#sbt');await p.waitForTimeout(1100);
  await p.waitForTimeout(900);r.done=await p.textContent('#okh');await p.screenshot({path:D+tag+'-done.png'});
  await p.click('#wac');
  r.layer=await p.evaluate(()=>dataLayer.map(e=>e.event));
  r.overflow=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth]);r.errors=er;
  out.push(r);await ctx.close()}
 console.log(JSON.stringify(out,null,1));await b.close()})();
