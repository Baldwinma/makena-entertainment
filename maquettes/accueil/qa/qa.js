const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();
for(const [w,h,n] of [[390,844,'m'],[1440,900,'d']]){
const c=await b.newContext({viewport:{width:w,height:h},hasTouch:n==='m'});const p=await c.newPage();const errs=[];
p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/ERR_|net::/.test(m.text()))errs.push(m.text())});
await p.goto('file://'+process.cwd()+'/index.html');await p.waitForTimeout(1500);
console.log(n,JSON.stringify(await p.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,h:document.documentElement.scrollHeight}))),errs);
for(let i=0;i<3;i++){await p.screenshot({path:`v24-${n}-hero${i}.png`});await p.waitForTimeout(2800)}
await p.evaluate(()=>document.querySelector('#cal').scrollIntoView());await p.waitForTimeout(800);
await p.evaluate(()=>scrollBy(0,-40));await p.waitForTimeout(500);await p.screenshot({path:`v24-${n}-cal.png`});
await p.evaluate(()=>document.querySelector('#cup').scrollIntoView({block:'center'}));await p.waitForTimeout(2200);await p.screenshot({path:`v24-${n}-cup0.png`});
await p.evaluate(()=>{document.querySelector('#cscr').scrollTop=9999});await p.waitForTimeout(1800);await p.screenshot({path:`v24-${n}-cup1.png`});
await p.evaluate(()=>document.querySelector('#cfl button[data-f=feat]').click());await p.waitForTimeout(1200);await p.screenshot({path:`v24-${n}-cup2.png`});
await p.evaluate(()=>document.querySelector('#arc').scrollIntoView({block:'start'}));await p.waitForTimeout(1500);await p.screenshot({path:`v24-${n}-arc.png`});
await p.evaluate(()=>document.querySelector('#pb').scrollIntoView({block:'center'}));await p.waitForTimeout(800);
const mx=await p.evaluate(()=>{const e=document.querySelector('#ps2');return e.scrollHeight-e.clientHeight});
let k=0;for(const f of [0,.1,.2,.3,.4,.55,.7,.85,1]){await p.evaluate(v=>{document.querySelector('#ps2').scrollTop=v},mx*f);await p.waitForTimeout(500);await p.screenshot({path:`v24-${n}-pb${k++}.png`})}
await p.evaluate(()=>document.querySelector('.ab').scrollIntoView({block:'start'}));await p.waitForTimeout(900);await p.screenshot({path:`v24-${n}-ab0.png`});await p.evaluate(()=>scrollBy(0,500));await p.waitForTimeout(900);await p.screenshot({path:`v24-${n}-ab1.png`});
await p.evaluate(()=>document.querySelector('#join').scrollIntoView({block:'start'}));await p.evaluate(()=>scrollBy(0,-160));await p.waitForTimeout(700);await p.screenshot({path:`v24-${n}-join.png`});
await c.close()}
await b.close()})()
