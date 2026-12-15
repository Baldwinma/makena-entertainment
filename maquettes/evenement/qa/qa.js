const {chromium}=require('playwright');
const F='file:///tmp/claude-0/s/696797096593/scratchpad/ev/index.html';
(async()=>{
 const b=await chromium.launch();const out=[];
 for(const q of ['','?city=dc&e=8','?city=douala','?city=paris&e=1'])for(const v of [{width:390,height:844},{width:1440,height:900}]){
  const p=await (await b.newContext({viewport:v,hasTouch:v.width<500})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
  await p.goto(F+q);await p.waitForTimeout(600);
  out.push([q,v.width,await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth,document.body.scrollHeight,document.title]),er]);
  if(q===''&&v.width===390){
   const H=await p.evaluate(()=>document.body.scrollHeight);
   for(let y=0,i=0;y<H;y+=844,i++){await p.evaluate(y=>scrollTo(0,y),y);await p.waitForTimeout(900);await p.screenshot({path:`e${i}.png`})}
   await p.evaluate(()=>document.querySelector('#tickets').scrollIntoView());await p.waitForTimeout(500);
   for(const s of ['.tt[data-k=ga] .pl','.tt[data-k=ga] .pl','.tt[data-k=vip] .pl'])await p.click(s);
   await p.waitForTimeout(300);await p.screenshot({path:'e-tk.png'});
   await p.evaluate(()=>scrollTo(0,document.querySelector('#day').offsetTop+400));await p.waitForTimeout(900);await p.screenshot({path:'e-sb.png'});
  }
  if(q===''&&v.width===1440){await p.screenshot({path:'ed0.png'});await p.evaluate(()=>document.querySelector('#tickets').scrollIntoView());await p.waitForTimeout(900);await p.screenshot({path:'ed1.png'})}
  if(q==='?city=douala'&&v.width===390){await p.evaluate(()=>document.querySelector('#tickets').scrollIntoView());await p.waitForTimeout(800);await p.screenshot({path:'e-dla.png'})}
  if(q==='?city=dc&e=8'&&v.width===390){await p.screenshot({path:'e-night.png'})}
 }
 console.log(JSON.stringify(out));await b.close();
})();
