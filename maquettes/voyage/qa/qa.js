const {chromium}=require('playwright');
const path=require('path');const D=path.join(__dirname,'shots')+'/';require('fs').mkdirSync(D,{recursive:true});const F='file://'+path.join(__dirname,'..','index.html');
(async()=>{
 const b=await chromium.launch();const out=[];
 for(const q of ['','?trip=paris'])for(const v of [{width:390,height:844},{width:1440,height:900}]){
  const p=await (await b.newContext({viewport:v,hasTouch:v.width<500})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
  await p.goto(F+q);await p.waitForTimeout(700);const tag=(q?'p':'a')+(v.width<500?'m':'d');
  const t=()=>p.evaluate(()=>[document.querySelector('#tv').textContent,document.querySelector('#tn').textContent,document.querySelector('#co').textContent,[...document.querySelectorAll('#sl li')].map(l=>l.textContent).join(' | ')]);
  const flow=[['init',await t()]];
  const H=await p.evaluate(()=>document.body.scrollHeight);
  for(let y=0,i=0;y<H;y+=v.height,i++){await p.evaluate(y=>scrollTo(0,y),y);await p.waitForTimeout(800);await p.screenshot({path:D+`${tag}${i}.png`})}
  await p.click('#pair button[data-v="2"]');await p.click('[data-a] .pl');await p.click('[data-a] .pl');await p.click('[data-a] .pl',{force:true});flow.push(['pair2+add2',await t()]);
  await p.click('#pay button[data-v=full]');flow.push(['full',await t()]);
  await p.click('.op[data-k=acc]');for(let i=0;i<3;i++)await p.click('#qty .pl');flow.push(['acc4',await t(),await p.isHidden('#st3')]);
  await p.click('.op[data-k=prv]');flow.push(['prv',await t()]);
  out.push([q,v.width,await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth,document.title]),er,flow]);
 }
 console.log(JSON.stringify(out,null,0));await b.close();
})();
