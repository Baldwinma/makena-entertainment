import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
T='../../voyage/sources/'  # src.html et assets.css produits par ../../voyage/sources/mk.py et assets.py
s=open(T+'src.html').read()
head=s[:s.index('<header class="top"')].replace('Voyage template v2','Confirmation de paiement v2',1)
css='''
.sh{background:var(--sand);padding:84px 0 calc(var(--sh) + 22px);z-index:2}
.sh .bkw{margin-bottom:10px}
.ok{display:block;width:64px;height:64px;margin-bottom:12px}
.ok circle{fill:var(--teal);opacity:.16}.ok path{fill:none;stroke:var(--tide);stroke-width:5;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:40;stroke-dashoffset:0}
@media(prefers-reduced-motion:no-preference){.ok path{animation:dr .7s .2s var(--e) both}.ok circle{animation:pop .5s var(--e) both}}
@keyframes dr{from{stroke-dashoffset:40}}@keyframes pop{from{transform:scale(.6);opacity:0}}.ok circle{transform-origin:center}
.sh .k{color:var(--tide)}
.sh h1{margin-top:4px;font:700 clamp(36px,10vw,84px)/.96 var(--dsp);letter-spacing:-.05em;max-width:14ch}
.sh .mt{margin-top:10px;font-size:17px;color:var(--mut)}.sh .mt b{color:var(--ink);font-weight:600}
.sent{margin-top:6px;font-size:15px;color:var(--mut);overflow-wrap:anywhere}.sent b{color:var(--ink);font-weight:600}
.sh .hb{margin-top:16px;max-width:420px}
.spn{display:block;width:56px;height:56px;margin-bottom:12px;border-radius:50%;border:5px solid rgba(7,120,138,.18);border-top-color:var(--tide);animation:sp 1s linear infinite}
@keyframes sp{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.spn{animation-duration:3s}}
.slow{margin-top:10px;padding:12px 14px;border-radius:16px;background:rgba(255,138,31,.14);font-size:15px;max-width:44ch}
.tk2{background:var(--sand2);padding:26px 0 calc(var(--sh) + 26px);z-index:2}
.tkh .lead{margin-top:4px;font-size:16px;color:var(--mut)}
.tkr{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;margin:16px calc(var(--pad) * -1) 0;padding:6px var(--pad) 10px;scrollbar-width:none;overscroll-behavior-x:contain}.tkr::-webkit-scrollbar{display:none}
.tkr:focus-visible{outline:2px solid var(--ink);outline-offset:-2px}
.tkt{position:relative;flex:0 0 86%;max-width:380px;scroll-snap-align:center;border-radius:26px;background:var(--paper);box-shadow:0 18px 40px -22px rgba(26,20,16,.45),inset 0 0 0 1px var(--line)}
.tt1{display:grid;grid-template-columns:52px 1fr;gap:12px;align-items:center;padding:16px 16px 0}
.tim{width:52px;height:52px;border-radius:14px;background:var(--sand2) center/cover}
.tt1 .mono{font-size:10px;color:var(--sun)}.tt1 h3{font:700 21px/1.1 var(--dsp);letter-spacing:-.03em}
.tin{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px;margin:14px 0 0;padding:0 16px}
.tin dt{font:500 10px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--mut)}.tin dd{margin:2px 0 0;font-size:14px;font-weight:600;line-height:1.3}
.prf{position:relative;height:28px;margin-top:10px}
.prf::before{content:"";position:absolute;left:18px;right:18px;top:50%;border-top:2px dashed rgba(26,20,16,.18)}
.prf::after{content:"";position:absolute;inset:0 -1px;background:radial-gradient(circle at 0 50%,var(--sand2) 13px,transparent 14px),radial-gradient(circle at 100% 50%,var(--sand2) 13px,transparent 14px)}
.qrw{display:flex;flex-direction:column;align-items:center;padding:4px 16px 18px}
.qr{width:min(62vw,210px);aspect-ratio:1;padding:12px;border-radius:18px;background:#fff;box-shadow:inset 0 0 0 1px var(--line)}.qr svg{display:block;width:100%;height:100%}
.cd{margin-top:10px;font:500 14px var(--mono);letter-spacing:.06em}
.hd{display:flex;align-items:center;gap:10px;margin-top:6px;font-weight:600}
.vl{display:inline-flex;align-items:center;gap:6px;min-height:26px;padding:0 10px;border-radius:99px;background:rgba(16,181,176,.16);font:500 11px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--tide)}.vl .dt{width:7px;height:7px;border-radius:50%;background:var(--teal)}
.dots{display:flex;justify-content:center;gap:6px;margin-top:6px}.dots i{width:8px;height:8px;border-radius:99px;background:rgba(26,20,16,.2);transition:width .3s var(--e),background .3s}.dots i.on{width:22px;background:var(--ink)}
.acts{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:18px}.acts .btn{width:100%}.acts .btn:first-child{grid-column:1/-1}
.acts .btn.o{color:var(--ink)}
.nxt2{list-style:none;padding:0;margin:20px 0 0;counter-reset:n}
.nxt2 li{counter-increment:n;display:grid;grid-template-columns:36px 1fr;gap:2px 12px;padding:12px 0;border-top:1px solid var(--line)}
.nxt2 li::before{content:counter(n);grid-row:span 2;display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:var(--ink);color:var(--sand);font:700 15px var(--num)}
.nxt2 b{font:700 18px/1.2 var(--dsp);letter-spacing:-.02em}.nxt2 span{font-size:15px;color:var(--mut)}.nxt2 a{color:var(--tide);font-weight:700}
.tkt.sk{min-height:420px;padding:18px;display:flex;flex-direction:column;gap:12px}
.tkt.sk span{display:block;height:16px;border-radius:8px;background:linear-gradient(90deg,var(--sand2),var(--sand),var(--sand2));background-size:200% 100%;animation:shm 1.4s linear infinite}
.tkt.sk span:nth-child(1){width:60%;height:22px}.tkt.sk span:nth-child(3){width:40%}.tkt.sk .sq{width:200px;height:200px;margin:30px auto 0;border-radius:18px}
@keyframes shm{to{background-position:-200% 0}}@media(prefers-reduced-motion:reduce){.tkt.sk span{animation:none}}
.xs{display:grid;gap:10px;margin-top:16px}
.xc{display:flex;flex-direction:column;gap:4px;width:100%;padding:16px 18px;border-radius:24px;background:var(--paper);color:var(--ink);text-decoration:none;text-align:left}
.xc.ft{box-shadow:0 0 14px 2px rgba(255,138,31,.55),0 0 34px 6px rgba(255,138,31,.2)}
@media(prefers-reduced-motion:no-preference){.xc.ft{animation:hl2 3s ease-in-out infinite}}
.xc .mono{font-size:11px;color:var(--sun)}.xc b{font:700 22px/1.15 var(--dsp);letter-spacing:-.03em}.xc>span:not(.mono){font-size:15px;color:var(--mut)}.xc .go2{margin-top:4px;font-weight:700;color:var(--ink)!important}
.fw .lead{color:var(--sand);opacity:.88;margin-top:6px;font-size:17px;max-width:44ch}
.bkx{margin-top:14px;max-width:560px;position:static!important}.nw{white-space:nowrap}.sto.bl b{font-size:22px;color:var(--mut)}
.h3b{margin-top:24px;font:700 24px/1.1 var(--dsp);letter-spacing:-.03em}
.stp3{list-style:none;padding:0;margin:12px 0 0;display:grid;gap:10px;max-width:560px}
.stp3 li{display:grid;grid-template-columns:40px 1fr;gap:12px;padding:14px;border-radius:22px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line)}
.stp3 .nb{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;box-shadow:inset 0 0 0 2px rgba(26,20,16,.25);font:700 16px var(--num)}
.stp3 li.dn .nb{background:var(--teal);box-shadow:none;color:var(--ink)}.stp3 li.cur{box-shadow:inset 0 0 0 2.5px var(--ink)}.stp3 li.cur .nb{background:var(--org);box-shadow:none}
.stp3 b{font:700 19px/1.2 var(--dsp);letter-spacing:-.02em}.stp3 p{margin-top:2px;font-size:15px;color:var(--mut)}.stp3 .btn{margin-top:10px;width:100%}
.hlp{margin-top:18px;width:100%;max-width:420px;color:var(--ink)!important}
.cc{display:grid;grid-template-columns:52px 1fr 44px;align-items:center;gap:14px;min-height:84px;padding:14px 14px 14px 16px;border-radius:24px;text-decoration:none;transition:transform .3s var(--e)}
.cc:active{transform:scale(.98)}
.cc.wa{background:var(--org);color:var(--ink);box-shadow:0 14px 30px -14px rgba(26,20,16,.5)}
.cc.ig{background:var(--paper);color:var(--ink)}
.ci{display:grid;place-items:center;width:52px;height:52px;border-radius:16px;background:var(--ink);color:var(--sand)}
.cc.ig .ci{background:var(--sand2);color:var(--ink)}
.cx{display:flex;flex-direction:column;gap:2px;min-width:0}.cx b{font:700 19px/1.15 var(--dsp);letter-spacing:-.025em}.cx small{font-size:14px;opacity:.78}
.ca{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--ink);color:var(--sand);font-size:20px;font-weight:700}
.cc.ig .ca{background:transparent;box-shadow:inset 0 0 0 2px var(--ink);color:var(--ink)}
@media(hover:hover) and (pointer:fine){.cc:hover{transform:translateY(-3px)}}

.rsd{all:unset;cursor:pointer;font-weight:700;text-decoration:underline;text-underline-offset:3px;min-height:44px}.rsd:focus-visible{outline:2px solid var(--ink);outline-offset:2px}.rsd:disabled{text-decoration:none;opacity:.7;cursor:default}
.rf input{width:100%;min-height:50px;padding:0 16px;border-radius:99px;border:1.5px solid rgba(26,20,16,.28);background:var(--paper);font:400 16px inherit;color:var(--ink);margin-top:4px}
.upg{margin-top:22px;padding:18px;border-radius:26px;background:var(--paper);box-shadow:0 0 14px 2px rgba(255,138,31,.55),0 0 34px 6px rgba(255,138,31,.2);max-width:560px}
@media(prefers-reduced-motion:no-preference){.upg{animation:hl2 3s ease-in-out infinite}}
.upg .mono{font-size:11px;color:var(--sun)}.upg>b{display:block;margin-top:4px;font:700 24px/1.12 var(--dsp);letter-spacing:-.03em}.upg>p{margin-top:4px;font-size:15px;color:var(--mut)}
.upr{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin-top:14px}.upr .btn{flex:1 1 220px}
.lnk{all:unset;cursor:pointer;min-height:44px;font-weight:600;text-decoration:underline;text-underline-offset:3px}.lnk:focus-visible{outline:2px solid var(--ink);outline-offset:2px}.lnk[hidden]{display:none}
.upn{margin-top:8px!important;font-size:13px!important}
.upg.dn2{display:flex;align-items:center;gap:12px;animation:none;box-shadow:inset 0 0 0 2px var(--teal)}.upg.dn2 .ok{width:40px;height:40px;flex:none;margin:0}.upg.dn2 b{font:700 18px/1.25 var(--dsp)}
.pnw{margin-top:10px;padding:12px;border-radius:16px;background:var(--sand)}.pnw p{font-size:14px;color:var(--ink)}.pnw .btn{margin-top:10px;width:100%}.okl{font-weight:600;color:var(--tide)!important}
.rf{margin-top:18px;padding:18px;border-radius:26px;background:var(--paper);color:var(--ink);max-width:620px}
.rf .mono{display:block;font-size:11px;color:var(--sun)}.rfr{display:flex;gap:8px;margin-top:4px}.rfr{align-items:center}.rfv{flex:1;min-width:0;min-height:50px;display:flex;align-items:center;padding:6px 16px;border-radius:20px;background:var(--sand);font:500 14px/1.35 var(--mono);overflow-wrap:break-word;user-select:all}.rfr .btn{flex:none;box-shadow:inset 0 0 0 2px var(--ink)}
.rfb{display:grid;gap:10px;margin-top:12px}.rfb .btn{width:100%;gap:10px}.rfb .btn.o{color:var(--ink)}
.rfn{margin-top:12px;font-size:14px;color:var(--mut)}
.fw .cc.wa{margin-top:14px;max-width:620px}
@media(min-width:900px){.rfb{grid-template-columns:1fr 1fr}}
@media(min-width:900px){.tkr{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:18px 0 0;padding:6px 0 10px;overflow:visible}.tkt{max-width:none}.qr{width:200px}.dots{display:none}
.acts{grid-template-columns:repeat(3,auto);justify-content:start}.acts .btn:first-child{grid-column:auto}.nxt2{max-width:640px}.xs{grid-template-columns:repeat(3,1fr);align-items:stretch}}
'''
head=head.replace('</style>',css+'</style>',1)
o=head+open('body.html').read().replace('/*QR*/',open('qr.gen.js').read())
def sep(f,l,d):
    ln=d.replace('M0 20V','M0 ').replace('V20Z','')
    return f'<svg class="sep" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true" style="--f:{f};--l:{l}"><path d="{d}"/><path class="ec" d="{ln}" transform="translate(0 -2.4)"/><path class="ln" d="{ln}"/></svg>'
SA,SB,TI='#F4EDE2','#EADFCF','#07788A'
S={'SEP1':sep(SB,'#FF8A1F','M0 20V10C28 2 58 17 100 4V20Z'),'SEP2':sep(TI,'#FF2E93','M0 20V13Q30 13 50 3Q70 13 100 13V20Z'),
   'SEP3':sep(SA,'#FF8A1F','M0 20V6Q55 -2 100 12V20Z'),'SEP4':sep(SB,'#10B5B0','M0 20V8C30 18 62 -2 100 10V20Z')}
for k in sorted(S,reverse=True): assert k in o,k; o=o.replace(k,S[k])
open('../index.html','w').write(o.replace('/*ASSETS*/',open(T+'assets.css').read()))
print('ok',len(o)//1024)
