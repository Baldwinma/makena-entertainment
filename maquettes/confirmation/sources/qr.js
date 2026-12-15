// Génère qr.gen.js (QR SVG des billets exemples). Lancer depuis sources/.
const QRC=require('qrcode')  /* npm i qrcode@1.5.4 */;const fs=require('fs');
const codes=['MKN-4F7Q2K9D-01','MKN-4F7Q2K9D-02','MKN-4F7Q2K9D-03'];
(async()=>{const o={};for(const c of codes){o[c]=(await QRC.toString('https://makenaevents.com/ticket?ticket='+c,{type:'svg',margin:0,errorCorrectionLevel:'M',color:{dark:'#1A1410',light:'#FFFFFF'}})).replace('<svg ','<svg role="img" aria-label="QR code '+c+'" ')}
fs.writeFileSync('qr.gen.js','const QR='+JSON.stringify(o)+';');console.log('qr ok')})();
