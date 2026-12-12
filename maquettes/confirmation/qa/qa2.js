// Interaction checks for v2: upsell 2-step, ticket assign validation, referral, resend, pay now.
const {chromium}=require('playwright');const path=require('path');
const D=path.join(__dirname,'shots')+'/';const F='file://'+path.join(__dirname,'..','index.html');
(async()=>{const b=await chromium.launch();const r={};
 const ctx=await b.newContext({viewport:{width:390,height:844},hasTouch:true});const p=await ctx.newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
 await p.goto(F);await p.waitForTimeout(500);
 r.sent=await p.textContent('.sent');
 await p.click('#rsd');r.resend=await p.textContent('#rsd');
 await p.click('#upb');r.up1=await p.textContent('#upb');r.cancelShown=await p.isVisible('#upx');
 await p.click('#upx');r.upCancel=await p.textContent('#upb');
 await p.click('#upb');await p.click('#upb');r.upDone=await p.textContent('#upg');
 // assign ticket 2: open, submit empty, fix, submit
 await p.click('#rfc');await p.click('#rfw');r.ref=await p.textContent('#rfl');
 r.events=await p.evaluate(()=>dataLayer.map(e=>e.event));
 await p.goto(F+'?state=trip');await p.waitForTimeout(500);
 await p.click('#upb');await p.click('#upb');r.tripUp=await p.textContent('#upg');
 await p.click('#pay');r.pay1=await p.textContent('#pay');await p.click('#pay');r.pay2=await p.textContent('#pnw');
 r.tripEvents=await p.evaluate(()=>dataLayer.map(e=>e.event));r.errors=er;
 console.log(JSON.stringify(r,null,1));await b.close()})();
