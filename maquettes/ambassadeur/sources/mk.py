import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
T='../../voyage/sources/'  # src.html et assets.css produits par ../../voyage/sources/mk.py et assets.py
s=open(T+'src.html').read()
head=s[:s.index('<header class="top"')].replace('Voyage template v2','Ambassadeurs v1',1)
css='''
.amh{background:var(--sand);padding:92px 0 calc(var(--sh) + 22px);z-index:2}
.amh .k{color:var(--sun)}
.amh h1{margin-top:4px;font:700 clamp(40px,11vw,92px)/.94 var(--dsp);letter-spacing:-.05em}
.amh h1 span{color:var(--sun)}
.amh .lead{margin-top:10px;font-size:17px;color:var(--mut);max-width:38ch}
.amh .btn.o{color:var(--ink)}
.amc{margin-top:22px;padding:18px;border-radius:28px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line),0 0 14px 2px rgba(255,138,31,.45),0 0 34px 6px rgba(255,138,31,.16);max-width:460px}
.amc .mono{font-size:11px;color:var(--mut)}
.amcd{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;padding:12px 14px;border-radius:18px;background:var(--ink);color:var(--sand)}.amcd span{font-size:14px;opacity:.8}.amcd b{font:700 24px var(--num);letter-spacing:.02em;color:var(--org)}
.amg{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}.amg div{padding:12px 14px;border-radius:18px;background:var(--sand)}.amg small{display:block;font-size:13px;color:var(--mut)}.amg b{font:700 30px/1.1 var(--num);letter-spacing:-.04em}
.amn{display:flex;justify-content:space-between;margin:14px 0 6px;font-size:14px;font-weight:600}.amn span+span{color:var(--mut);font-weight:400}
.amc .pbar{display:block}.amf{margin-top:10px;font-size:14px;color:var(--tide);font-weight:600}
.pf{display:flex;align-items:center;gap:10px;margin-top:14px;font-size:15px;font-weight:600}
.avs{display:flex}.avs i{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;font:700 13px var(--dsp);font-style:normal;color:var(--ink);box-shadow:0 0 0 2px var(--sand)}
.avs i+i{margin-left:-8px}
.ern{background:var(--sand2);padding:20px 0 calc(var(--sh) + 26px);z-index:2}
.cal2{margin-top:8px;padding:18px;border-radius:28px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line);max-width:620px}
.cal2 .seg2{margin-top:0;background:var(--sand)}.cal2 .seg2 small{font-size:13px;opacity:.75}
.seg2 button[aria-checked=true]{color:var(--sand)}
.rlb{display:block;margin-top:18px;font-weight:600;font-size:15px}
.rgw{display:flex;align-items:center;gap:14px;margin-top:8px}
.rgw output{min-width:48px;text-align:right;font:700 28px var(--num);letter-spacing:-.04em}
#rg{flex:1;-webkit-appearance:none;appearance:none;height:44px;background:transparent;--v:23%}
#rg::-webkit-slider-runnable-track{height:8px;border-radius:99px;background:linear-gradient(to right,var(--org) var(--v),rgba(26,20,16,.14) var(--v))}
#rg::-moz-range-track{height:8px;border-radius:99px;background:rgba(26,20,16,.14)}#rg::-moz-range-progress{height:8px;border-radius:99px;background:var(--org)}
#rg::-webkit-slider-thumb{-webkit-appearance:none;width:30px;height:30px;margin-top:-11px;border-radius:50%;background:var(--ink);box-shadow:0 0 0 4px var(--paper)}
#rg::-moz-range-thumb{width:30px;height:30px;border:0;border-radius:50%;background:var(--ink)}
#rg:focus-visible{outline:2px solid var(--ink);outline-offset:4px;border-radius:8px}
.rs2{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-top:14px;padding-top:12px;border-top:1px solid var(--line)}
.rs2 span{font-weight:600}.rs2 b{font:700 clamp(40px,11vw,56px)/1 var(--num);letter-spacing:-.05em;color:var(--sun)}
.rs2.sm{margin-top:6px}.rs2.sm b{font-size:26px;color:var(--ink)}
.cnt{margin-top:10px;font-size:13px;color:var(--mut)}
.tie{background:var(--sand);padding:20px 0 calc(var(--sh) + 26px);z-index:2}
.tiel{display:grid;gap:14px;margin-top:8px}
.tiec{padding:18px;border-radius:26px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line)}
.tiec.ft{box-shadow:inset 0 0 0 1px var(--line),0 0 14px 2px rgba(255,138,31,.55),0 0 34px 6px rgba(255,138,31,.2)}
@media(prefers-reduced-motion:no-preference){.tiec.ft{animation:hl3 3s ease-in-out infinite}}
.tiec .mono{font-size:11px;color:var(--sun)}.tiec h3{font:700 34px/1 var(--dsp);letter-spacing:-.04em;margin-top:2px}
.tiec ul{list-style:none;padding:0;margin:12px 0 0;display:grid;gap:8px}
.tiec li{position:relative;padding-left:28px;font-size:15px;line-height:1.45}
.tiec li::before{content:"";position:absolute;left:0;top:3px;width:18px;height:18px;border-radius:50%;background:rgba(16,181,176,.18) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2307788A' stroke-width='3.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 12.5l4 4 8-9'/%3E%3C/svg%3E") center/12px no-repeat}
.hw{background:var(--sand2);padding:20px 0 calc(var(--sh) + 26px);z-index:2}
.stp3{list-style:none;padding:0;margin:8px 0 0;display:grid;gap:10px}
.stp3 li{display:grid;grid-template-columns:40px 1fr;gap:12px;padding:14px;border-radius:22px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line)}
.stp3 .nb{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:var(--org);font:700 16px var(--num)}
.stp3 b{font:700 19px/1.2 var(--dsp);letter-spacing:-.02em}.stp3 p{margin-top:2px;font-size:15px;color:var(--mut)}
.apl{background:var(--sand);padding:20px 0 calc(var(--sh) + 26px);z-index:2;scroll-margin-top:70px}
.apl .lead{margin-top:-4px;font-size:17px;color:var(--mut)}
.apf{margin-top:14px;padding:18px;border-radius:28px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line),0 0 14px 2px rgba(255,138,31,.45),0 0 34px 6px rgba(255,138,31,.16);max-width:620px;scroll-margin-top:90px}
.prg{display:flex;align-items:center;gap:12px;font-size:14px;font-weight:600;color:var(--mut)}
.pbar{flex:1;height:6px;border-radius:99px;background:var(--sand2);overflow:hidden}.pbar i{display:block;width:50%;height:100%;border-radius:99px;background:var(--org);transition:width .45s var(--e)}
.stpb{border:0;margin:12px 0 0;padding:0;min-width:0}.stpb[hidden]{display:none}
.two{display:grid;gap:12px}
.fld{margin-top:12px}.two .fld{margin-top:0}.fld label{display:block;margin-bottom:6px;font-weight:600;font-size:15px}
.fld input,.fld select,.fld textarea{width:100%;min-height:52px;padding:0 16px;border-radius:99px;border:1.5px solid rgba(26,20,16,.28);background:#fff;font:400 16px inherit;color:var(--ink)}
.fld textarea{padding:14px 16px;border-radius:22px;resize:vertical;min-height:120px;line-height:1.5}
.fld select{appearance:none;-webkit-appearance:none;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%231A1410' stroke-width='2.5' stroke-linecap='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E") right 16px center/18px no-repeat}
.fld input:focus-visible,.fld select:focus-visible,.fld textarea:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.fld [aria-invalid=true]{border-color:var(--sun)}
.opt2{font-weight:400;color:var(--mut)}.hlp2{margin:-2px 0 8px;font-size:14px;color:var(--mut)}
.wyc{margin-top:6px;font-size:13px;color:var(--mut)}.wyc.ok3{color:var(--tide);font-weight:600}
.er{margin-top:6px;font-size:14px;color:var(--sun)}.er:empty{display:none}.srv{margin-top:12px;font-weight:600}
.chs{border:0;margin:14px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:8px}.chs legend{padding:0;width:100%;margin-bottom:6px;font-weight:600;font-size:15px}
.chs label{position:relative;cursor:pointer}.chs input{position:absolute;opacity:0;width:1px;height:1px}
.chs label span{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:99px;box-shadow:inset 0 0 0 1.5px rgba(26,20,16,.28);font-size:15px;font-weight:600;transition:background .2s,color .2s}
.chs input:checked+span{background:var(--ink);color:var(--sand);box-shadow:none}
.chs input:focus-visible+span{outline:2px solid var(--ink);outline-offset:2px}
#nx,#sbt{width:100%;margin-top:18px;min-height:56px;font-size:17px}#sbt:disabled{opacity:.7}
.row2{display:grid;grid-template-columns:auto 1fr;gap:10px;margin-top:18px}.row2 .btn{margin-top:0;width:auto}.row2 .btn.o{color:var(--ink);padding:0 22px}
.cns{margin-top:12px;font-size:13px;color:var(--mut);text-align:center}.cns a{color:var(--ink);font-weight:600}
.ok{display:block;width:64px;height:64px;margin-bottom:10px}
.ok circle{fill:var(--teal);opacity:.16;transform-origin:center}.ok path{fill:none;stroke:var(--tide);stroke-width:5;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:40;stroke-dashoffset:0}
@media(prefers-reduced-motion:no-preference){.ok path{animation:dr .7s .2s var(--e) both}.ok circle{animation:pop .5s var(--e) both}}
@keyframes dr{from{stroke-dashoffset:40}}@keyframes pop{from{transform:scale(.6);opacity:0}}
.okw2 h3{font:700 clamp(30px,8vw,44px)/1.02 var(--dsp);letter-spacing:-.04em;outline:none}.okw2>p{margin-top:8px;font-size:16px;color:var(--mut)}.okw2>p b{color:var(--ink)}
.nx3{list-style:none;padding:0;margin:14px 0 0;counter-reset:n}
.nx3 li{counter-increment:n;display:grid;grid-template-columns:34px 1fr;gap:2px 12px;padding:10px 0;border-top:1px solid var(--line)}
.nx3 li::before{content:counter(n);grid-row:span 2;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--ink);color:var(--sand);font:700 14px var(--num)}
.nx3 b{font:700 17px/1.2 var(--dsp)}.nx3 span{font-size:14px;color:var(--mut)}
.okw2 .cc{margin-top:14px}
.cc{display:grid;grid-template-columns:52px 1fr 44px;align-items:center;gap:14px;min-height:84px;padding:14px 14px 14px 16px;border-radius:24px;text-decoration:none;transition:transform .3s var(--e)}
.cc:active{transform:scale(.98)}
.cc.wa{background:var(--org);color:var(--ink);box-shadow:0 14px 30px -14px rgba(26,20,16,.5)}
.ci{display:grid;place-items:center;width:52px;height:52px;border-radius:16px;background:var(--ink);color:var(--sand)}
.cx{display:flex;flex-direction:column;gap:2px;min-width:0}.cx b{font:700 19px/1.15 var(--dsp);letter-spacing:-.025em}.cx small{font-size:14px;opacity:.78}
.ca{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--ink);color:var(--sand);font-size:20px;font-weight:700}
#faq.fq{background:var(--sand2)}footer{background:var(--sand)}
@media(hover:hover) and (pointer:fine){.cc:hover{transform:translateY(-3px)}}
@media(min-width:900px){.amh{padding-top:140px}.amw{display:grid;grid-template-columns:1.1fr 1fr;gap:56px;align-items:center}.amc{margin-top:0;justify-self:end;width:100%}
 .hb{max-width:520px}.tiel{grid-template-columns:1fr 1fr;max-width:980px}.stp3{grid-template-columns:repeat(3,1fr)}.two{grid-template-columns:1fr 1fr}
 '''
head=head.replace('</style>',css+'</style>',1)
o=head+open('body.html').read()
def sep(f,l,d):
    ln=d.replace('M0 20V','M0 ').replace('V20Z','')
    return f'<svg class="sep" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true" style="--f:{f};--l:{l}"><path d="{d}"/><path class="ec" d="{ln}" transform="translate(0 -2.4)"/><path class="ln" d="{ln}"/></svg>'
SA,SB='#F4EDE2','#EADFCF'
S={'SEP1':sep(SB,'#FF8A1F','M0 20V10C28 2 58 17 100 4V20Z'),'SEP2':sep(SA,'#FF2E93','M0 20V13Q30 13 50 3Q70 13 100 13V20Z'),
   'SEP3':sep(SB,'#10B5B0','M0 20V6Q55 -2 100 12V20Z'),'SEP4':sep(SA,'#FF8A1F','M0 20V8C30 18 62 -2 100 10V20Z'),
   'SEP5':sep(SB,'#FF2E93','M0 20V4Q30 4 50 16Q70 4 100 4V20Z'),'SEP6':sep(SA,'#10B5B0','M0 20V10C28 2 58 17 100 4V20Z')}
for k in sorted(S,reverse=True): assert k in o,k; o=o.replace(k,S[k])
assert '/*ASSETS*/' in o
open('../index.html','w').write(o.replace('/*ASSETS*/',open(T+'assets.css').read()))
print('ok',len(o)//1024)
