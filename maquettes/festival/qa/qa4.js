const {chromium}=require('playwright');
const F='file:///tmp/claude-0/s/696797096593/scratchpad/fest/index4.html';
(async()=>{
 const b=await chromium.launch();const out=[];
 for(const k of ['dc','paris','portimao','albania','berlin','douala']){
  for(const v of [{width:390,height:844},{width:1440,height:900}]){
   const p=await (await b.newContext({viewport:v,hasTouch:v.width<500})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
   await p.goto(F+'?city='+k);await p.waitForTimeout(800);
   out.push([k,v.width,await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth,document.body.scrollHeight]),er]);
   if(v.width===390){await p.screenshot({path:`h4-${k}.png`});
    await p.evaluate(()=>document.querySelector('#lineup').scrollIntoView());await p.waitForTimeout(900);await p.screenshot({path:`l4-${k}.png`});}
   if(v.width===1440&&k==='berlin')await p.screenshot({path:'d4-berlin.png'});
  }
 }
 // picker flow on paris mobile
 const p=await (await b.newContext({viewport:{width:390,height:844},hasTouch:true})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
 await p.goto(F+'?city=paris');await p.waitForTimeout(600);
 await p.evaluate(()=>document.querySelector('#trk').scrollIntoView({block:'center'}));await p.waitForTimeout(1500);
 await p.evaluate(()=>document.querySelector('#trk').scrollTo({left:document.querySelectorAll('.pas')[1].offsetLeft-30}));await p.waitForTimeout(600);
 await p.screenshot({path:'pk4-card0.png'});
 await p.click('.pas[data-id="1"] .ch');await p.waitForTimeout(700);await p.screenshot({path:'pk4-sheet0.png'});
 const opts=await p.$$('.opt');for(const i of [0,3,5,8,10,11])await opts[i].click({force:true});await p.waitForTimeout(300);
 await p.screenshot({path:'pk4-sheet1.png'});
 await p.click('#pkD');await p.waitForTimeout(500);await p.screenshot({path:'pk4-card1.png'});
 // douala passes
 await p.goto(F+'?city=douala');await p.waitForTimeout(600);await p.evaluate(()=>document.querySelector('#trk').scrollIntoView({block:'center'}));await p.waitForTimeout(1600);await p.screenshot({path:'pk4-douala.png'});
 out.push(['pick',er]);
 console.log(JSON.stringify(out));await b.close();
})();
