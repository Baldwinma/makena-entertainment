const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:390,height:844},hasTouch:true})).newPage();
await p.goto('file://'+process.cwd()+'/index17.html');await p.waitForTimeout(1000);
const H=await p.evaluate(()=>document.documentElement.scrollHeight);let i=0;
for(let y=0;y<H;y+=800){await p.evaluate(v=>scrollTo(0,v),y);await p.waitForTimeout(900);await p.screenshot({path:`f-${String(i++).padStart(2,'0')}.png`})}
console.log(i);await b.close()})()
