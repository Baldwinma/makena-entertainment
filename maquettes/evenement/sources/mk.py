import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
F='../../festival/sources/'  # src4.html (mk4.py), data4.js, assets.css (assets.py)
s=open(F+'src4.html').read()
head=s[:s.index('<header class="top"')]
head=head.replace('Festival AfroPlusFest v4 multi-city','Event All White Boat Party v1',1)
css='''
.eh .ht h1{font-size:clamp(42px,12vw,104px);line-height:.92}
.bkw{margin-bottom:6px}.bk{display:inline-flex;align-items:center;min-height:44px;font-weight:600;text-decoration:none;color:var(--mut)}
.eh .ph{border-radius:28px}
.ph .fl{position:absolute;right:12px;bottom:12px;z-index:2;display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:99px;background:rgba(251,247,239,.94);font-weight:700;font-size:14px}
.ht .ds{margin-top:10px;font-size:17px;line-height:1.5;max-width:44ch}
.tks{background:var(--sand2);padding:28px 0 calc(var(--sh) + 26px);z-index:2}
.tt-l{margin-top:16px;display:grid;gap:10px}
.tt{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:center;padding:14px 12px 14px 16px;border-radius:22px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line);transition:box-shadow .3s}
.tt.on{box-shadow:inset 0 0 0 2px var(--ink)}
.tt h3{font:700 20px/1.15 var(--dsp);letter-spacing:-.03em}.tt p{margin-top:2px;font-size:15px;line-height:1.4;color:var(--mut)}
.tt .tst{margin-top:6px;font-size:11px;color:var(--tide)}.tt .tst.hot{color:var(--sun)}
.tr2{display:flex;flex-direction:column;align-items:flex-end;gap:8px}.tt .tp{font:700 22px var(--num);letter-spacing:-.04em;white-space:nowrap}
.tot{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:14px;padding:14px 12px 14px 18px;border-radius:22px;background:var(--ink);color:var(--sand)}
.tot .mono{font-size:11px;opacity:.75}.tot b{display:block;font:700 26px/1.1 var(--num);letter-spacing:-.04em}.tot small{font-size:14px;opacity:.8}
.tot .btn:disabled{opacity:.4}
.tks .pol{margin-top:10px}
.dy{background:var(--sand);padding:28px 0 calc(var(--sh) + 20px);z-index:2}
.sch{list-style:none;padding:0;margin:18px 0 0;position:relative;max-width:640px}
.sch::before,.sch::after{content:"";position:absolute;left:5px;top:8px;bottom:24px;width:2px;background:rgba(26,20,16,.12)}
.sch::after{background:var(--pink);transform-origin:top;transform:scaleY(0);transition:transform 1.8s var(--e)}
.sch.go::after{transform:none}
@media(prefers-reduced-motion:reduce){.sch::after{transition:none}}
.sch li{position:relative;display:grid;grid-template-columns:72px 1fr;gap:10px;padding:0 0 16px 26px}
.sch li::before{content:"";position:absolute;left:0;top:4px;z-index:1;width:12px;height:12px;border-radius:50%;background:var(--sand);box-shadow:inset 0 0 0 2px var(--pink)}
.sch .mono{padding-top:2px;color:var(--sun)}.sch b{font:700 18px/1.2 var(--dsp);letter-spacing:-.02em}.sch p{font-size:15px;color:var(--mut)}
.h3{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-top:22px;font:700 24px/1.1 var(--dsp);letter-spacing:-.03em}.h3 .mono{font-size:11px;color:var(--mut)}
.djs{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;margin:12px calc(var(--pad) * -1) 0;padding:0 var(--pad) 4px;scrollbar-width:none;overscroll-behavior-x:contain}.djs::-webkit-scrollbar{display:none}
.dj{flex:0 0 136px;scroll-snap-align:start;display:flex;flex-direction:column;padding:10px;border-radius:20px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line)}
.dj .av{display:block;aspect-ratio:1;margin-bottom:8px;border-radius:14px;background:var(--sand2) center/cover}
.dj b{font:700 16px/1.2 var(--dsp)}.dj span:last-child{font-size:14px;color:var(--mut)}
.fw{background:var(--tide);color:var(--sand);padding:28px 0 calc(var(--sh) + 26px);z-index:3}.fw .h2 em{color:var(--org)}
.up{display:grid;gap:4px;margin-top:16px;padding:16px 18px;border-radius:22px;background:var(--paper);color:var(--ink);text-decoration:none;box-shadow:0 0 14px 2px rgba(255,138,31,.55),0 0 34px 6px rgba(255,138,31,.2)}
@media(prefers-reduced-motion:no-preference){.up{animation:hl2 3s ease-in-out infinite}}
.up .mono{font-size:11px;color:var(--sun)}.up b{font:700 22px/1.15 var(--dsp);letter-spacing:-.03em}.up .lk{margin-top:4px;font-weight:700}
#more{margin-top:12px}.fw .row{color:var(--ink)}
@media(min-width:900px){#more{display:grid;grid-template-columns:1fr 1fr;gap:0 18px}.tt-l{grid-template-columns:repeat(3,1fr)}.tt{grid-template-columns:1fr;align-content:space-between}.tr2{flex-direction:row;justify-content:space-between;align-items:center}.up{max-width:640px}.bkw{max-width:1180px}}
'''
css+=open('css2.css').read() # CSS2
head=head.replace('</style>',css+'</style>',1)
b=open('body.html').read().replace('/*DATA*/',open(F+'data4.js').read())
b=b.replace('<section class="fb" id="fest">','<section class="fw" id="fest">').replace('<div class="fb2">','<div class="fb">').replace("'festival.html?city='","'../festival/index.html?city='")
open('src.html','w').write(head+b)
def sep(f,l,d):
    ln=d.replace('M0 20V','M0 ').replace('V20Z','')
    return f'<svg class="sep" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true" style="--f:{f};--l:{l}"><path d="{d}"/><path class="ec" d="{ln}" transform="translate(0 -2.4)"/><path class="ln" d="{ln}"/></svg>'
SA,SB,TI='#F4EDE2','#EADFCF','#07788A'
S={'SEP1':sep(SB,'#FF8A1F','M0 20V10C28 2 58 17 100 4V20Z'),'SEP2':sep(SA,'#FF2E93','M0 20V13Q30 13 50 3Q70 13 100 13V20Z'),
   'SEP3':sep(TI,'#FF8A1F','M0 20V6Q55 -2 100 12V20Z'),'SEP4':sep(SB,'#FF2E93','M0 20V4Q30 4 50 16Q70 4 100 4V20Z'),
   'SEP5':sep(SA,'#10B5B0','M0 20V8C30 18 62 -2 100 10V20Z'),'SEP6':sep(SB,'#FF8A1F','M0 20V12Q60 -4 100 9V20Z')}
o=open('src.html').read()
for k in sorted(S,reverse=True): assert k in o,k; o=o.replace(k,S[k])
# section bgs: gk sand2, fq sand
o=o.replace('.gk{background:var(--sand);','.gk{background:var(--sand2);',1).replace('.fq{background:var(--sand2);','.fq{background:var(--sand);',1)
open('index.html','w').write(o.replace('/*ASSETS*/',open(F+'assets.css').read()))
print('ok')
