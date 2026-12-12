const {chromium}=require('playwright');
const F='file:///tmp/claude-0/s/696797096593/scratchpad/fest/index4.html';
(async()=>{
 const b=await chromium.launch();const out=[];
 for(const k of ['dc','paris','douala'])for(const v of [{width:390,height:844},{width:1440,height:900}]){
  const p=await (await b.newContext({viewport:v})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
  await p.goto(F+'?city='+k);await p.waitForTimeout(500);
  out.push([k,v.width,await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth,!!document.querySelector('.note')]),er]);}
 const p=await (await b.newContext({viewport:{width:390,height:844},hasTouch:true})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
 await p.goto(F+'?city=paris');await p.waitForTimeout(600);
 await p.evaluate(()=>document.querySelector('#trk').scrollIntoView({block:'center'}));await p.waitForTimeout(1500);
 await p.click('.pas[data-id="1"] .ch',{force:true});await p.waitForTimeout(700);
 const pl=await p.$$('.opt .pl');
 for(const i of [1,1,1,4,7,7])await pl[i].click({force:true});await p.waitForTimeout(300);
 await p.screenshot({path:'q-sheet.png'});
 out.push(await p.evaluate(()=>[document.querySelector('#pkN').textContent,document.querySelector('#pkS').textContent]));
 await p.click('#pkD');await p.waitForTimeout(500);
 await p.evaluate(()=>document.querySelector('#trk').scrollTo({left:document.querySelectorAll('.pas')[1].offsetLeft-30}));await p.waitForTimeout(600);
 await p.screenshot({path:'q-card.png'});
 await p.evaluate(()=>document.querySelector('#lineup').scrollIntoView());await p.evaluate(()=>scrollBy(0,1900));await p.waitForTimeout(800);await p.screenshot({path:'q-lu.png'});
 out.push(er);console.log(JSON.stringify(out));await b.close();
})();
