const {chromium}=require('playwright');const path=require('path');
const D=path.join(__dirname,'shots')+'/';require('fs').mkdirSync(D,{recursive:true});const F='file://'+path.join(__dirname,'..','index.html');
(async()=>{const b=await chromium.launch();const out=[];
 for(const q of ['','?state=trip','?state=loading'])for(const v of [{width:390,height:844},{width:1440,height:900}]){
  const ctx=await b.newContext({viewport:v,hasTouch:v.width<500,acceptDownloads:true});const p=await ctx.newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
  await p.goto(F+q);const tag=(q?q.split('=')[1]:'tickets')+(v.width<500?'-m':'-d');const f=[];
  if(q==='?state=loading'){await p.waitForTimeout(300);await p.screenshot({path:D+tag+'-0.png'});f.push(await p.textContent('h1'));await p.waitForTimeout(2800);f.push(await p.textContent('h1'),await p.$$eval('.tkt',x=>x.length))}
  else await p.waitForTimeout(900);
  const H=await p.evaluate(()=>document.body.scrollHeight);
  for(let y=0,i=1;y<H;y+=v.height,i++){await p.evaluate(y=>scrollTo(0,y),y);await p.waitForTimeout(700);await p.screenshot({path:D+`${tag}-${i}.png`})}
  const [dl]=await Promise.all([p.waitForEvent('download',{timeout:3000}).catch(()=>null),p.click('#cal')]);
  if(dl){const fp=await dl.path();f.push(require('fs').readFileSync(fp,'utf8').split('\r\n').filter(l=>/DTSTART|SUMMARY/.test(l)).join(' | '))}
  if(!q||q==='?state=loading')f.push(await p.$$eval('.qr svg',x=>x.map(s=>s.getAttribute('aria-label'))));
  out.push([q,v.width,await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth]),er,f]);await ctx.close()}
 console.log(JSON.stringify(out,null,0));await b.close()})();
