import os,re
os.chdir(os.path.dirname(os.path.abspath(__file__)))
s=open('../../evenement/sources/src.html').read()  # produit par ../../evenement/sources/mk.py
head=s[:s.index('<header class="top"')]
head=re.sub(r'<title>[^<]*</title>','<title>MAKENA — Voyage template v2</title>',head,1)
css='''
.eh .ph{border-radius:28px}
.tks{background:var(--sand2);padding:28px 0 calc(var(--sh) + 26px);z-index:2}
.stl{display:flex;align-items:center;gap:10px;margin-top:22px;font:700 22px/1.15 var(--dsp);letter-spacing:-.03em}
.stl span{display:grid;place-items:center;flex:none;width:30px;height:30px;border-radius:50%;background:var(--ink);color:var(--sand);font:700 14px var(--num)}
.inc{margin-top:8px;font-size:15px;line-height:1.5;color:var(--mut);max-width:60ch}
.ops{display:grid;gap:10px;margin-top:14px}
.op{display:flex;flex-direction:column;align-items:stretch;gap:0;width:100%;padding:14px 14px 14px 16px;border-radius:22px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line);text-align:left;transition:box-shadow .3s}
.op.ft{box-shadow:inset 0 0 0 1px var(--line),0 0 14px 2px rgba(255,138,31,.55),0 0 34px 6px rgba(255,138,31,.2)}
@media(prefers-reduced-motion:no-preference){.op.ft{animation:hl3 3s ease-in-out infinite}}
@keyframes hl3{50%{box-shadow:inset 0 0 0 1px var(--line),0 0 22px 4px rgba(255,138,31,.85),0 0 48px 10px rgba(255,138,31,.32)}}
.op[aria-checked=true]{box-shadow:inset 0 0 0 2.5px var(--ink);animation:none}
.oh{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.oh small{display:block;font-size:11px;color:var(--sun)}
.oh b{display:block;margin-top:2px;font:700 22px/1.12 var(--dsp);letter-spacing:-.035em}
.ck{flex:none;width:26px;height:26px;border-radius:50%;box-shadow:inset 0 0 0 2px rgba(26,20,16,.3);transition:background .25s,box-shadow .25s}
.op[aria-checked=true] .ck{background:var(--ink) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M6 12l4 4 8-8' fill='none' stroke='%23F4EDE2' stroke-width='2.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/16px no-repeat;box-shadow:none}
.op .rl{margin-top:12px}
.pr2{display:flex;align-items:baseline;gap:8px;margin-top:8px}.pr2 b{font:700 26px var(--num);letter-spacing:-.04em}.pr2 small{font-size:14px;color:var(--mut)}
.od{display:block;margin-top:8px;font-size:15px;line-height:1.45;color:var(--mut)}
.op .lv{margin-top:12px}
.addon{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:12px;padding:12px 12px 12px 16px;border-radius:20px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line)}
.addon h3{font:700 18px/1.2 var(--dsp);letter-spacing:-.025em}.addon p{margin-top:2px;font-size:14px;color:var(--mut)}
.seg2{position:relative;display:grid;grid-template-columns:1fr 1fr;margin-top:12px;padding:4px;border-radius:20px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line)}
.seg2 .bb2{position:absolute;left:4px;top:4px;bottom:4px;width:calc(50% - 4px);border-radius:16px;background:var(--ink);transition:transform .45s var(--e)}
@media(prefers-reduced-motion:reduce){.seg2 .bb2{transition:none}}
.seg2 button{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:64px;padding:8px 8px;border-radius:16px;text-align:center;transition:color .3s}
.seg2 button b{font:700 17px/1.15 var(--dsp);letter-spacing:-.02em}.seg2 button small{font-size:12px;line-height:1.3;opacity:.75}
.seg2 button[aria-pressed=true]{color:var(--sand)}
.one{margin-top:12px;padding:14px 16px;border-radius:20px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line);font-weight:600}
.dy{background:var(--sand);padding:28px 0 calc(var(--sh) + 20px);z-index:2}
.smp{margin-top:14px;font-size:11px;color:var(--mut)}
.days{display:grid;gap:4px;margin-top:6px}
.dd h3{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-top:18px;font:700 22px/1.1 var(--dsp);letter-spacing:-.03em}
.dd h3 span:last-child{font:500 11px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--mut)}
.dd .sch{margin-top:10px}.dd .sch li{grid-template-columns:76px 1fr}
.tg{display:inline-block;margin-left:4px;padding:2px 8px;border-radius:99px;background:var(--org);font:500 10px var(--mono);letter-spacing:.06em;text-transform:uppercase;vertical-align:3px}
.fw{background:var(--tide);color:var(--sand);padding:28px 0 calc(var(--sh) + 26px);z-index:3}.fw .h2 em{color:var(--org)}
.how{list-style:none;padding:0;margin:16px 0 0;display:grid;gap:10px}
.how li{display:grid;grid-template-columns:44px 1fr;gap:14px;align-items:start;padding:14px 16px;border-radius:22px;background:rgba(251,247,239,.1);box-shadow:inset 0 0 0 1px rgba(251,247,239,.22)}
.how .nb{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--org);color:var(--ink);font:700 18px var(--num)}
.how b{font:700 20px/1.15 var(--dsp);letter-spacing:-.03em}.how p{margin-top:2px;font-size:15px;opacity:.85}
.stay{display:grid;grid-template-columns:96px 1fr;gap:14px;align-items:center;margin-top:14px;padding:10px 16px 10px 10px;border-radius:22px;background:var(--paper);color:var(--ink)}
.stay .sp{display:block;aspect-ratio:1;border-radius:16px;background:var(--sand2) center/cover}
.stay h3{font:700 20px/1.15 var(--dsp);letter-spacing:-.03em}.stay p{margin-top:2px;font-size:15px;color:var(--mut)}
.toast{width:max-content;max-width:calc(100% - 40px);text-align:center}

.bkw{display:flex;justify-content:space-between;align-items:center;gap:10px}
.tpl{display:inline-flex;align-items:center;gap:4px;padding:3px;border-radius:99px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line)}
.tpl .mono{padding:0 6px 0 8px;font-size:10px;color:var(--mut)}
.tpl a{display:inline-flex;align-items:center;min-height:36px;padding:0 12px;border-radius:99px;font-size:14px;font-weight:600;text-decoration:none;color:var(--ink)}
.tpl a[aria-current]{background:var(--ink);color:var(--sand)}
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.cmpw{margin-top:12px;border-radius:20px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line);overflow:hidden}
.cmp{width:100%;border-collapse:collapse;table-layout:fixed;font-size:14px}
.cmp th,.cmp td{padding:10px 6px;border-bottom:1px solid var(--line);text-align:center;vertical-align:middle;line-height:1.25}
.cmp tr:last-child>*{border-bottom:0}
.cmp thead th{font:700 14px/1.15 var(--dsp);letter-spacing:-.02em;padding-top:12px}
.cmp tbody th{text-align:left;font-weight:600;padding-left:14px;width:40%}
.cmp td svg{display:block;margin:auto}.cmp td span{color:var(--mut)}
.cmp td.ao{font:600 13px var(--num);letter-spacing:-.03em;color:var(--mut)}
.cmp .on{background:rgba(255,138,31,.16)}.cmp thead .on{background:var(--org)}
.cl{display:inline-flex;align-items:center;min-height:44px;margin-top:2px;font-size:15px;font-weight:600;color:var(--tide)}
.op .pr2{margin-top:6px}
.rmn{margin-top:8px;padding:0 6px;font-size:14px;line-height:1.45;color:var(--mut)}
#adds .addon:first-child{margin-top:12px}
.sum{margin-top:22px;padding:18px;border-radius:24px;background:var(--paper);box-shadow:inset 0 0 0 2px var(--ink)}
.sum>.mono{font-size:11px;color:var(--mut)}
.sum ul{list-style:none;padding:0;margin:8px 0 0}
.sum li{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--line);font-size:15px}
.sum li span:last-child{font:600 15px var(--num);letter-spacing:-.03em;white-space:nowrap}
.sto{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-top:12px}
.sto span{font-weight:700}.sto b{font:700 30px/1 var(--num);letter-spacing:-.05em}
.sn{margin-top:4px;text-align:right;font-size:14px;color:var(--mut)}
.sum .btn{margin-top:14px;width:100%}
.gl2{background:var(--sand2);padding:28px 0 calc(var(--sh) + 26px);z-index:2}
.gal{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;margin:12px calc(var(--pad) * -1) 0;padding:0 var(--pad) 4px;scrollbar-width:none;overscroll-behavior-x:contain}.gal::-webkit-scrollbar{display:none}
.gp{flex:0 0 68%;scroll-snap-align:start;aspect-ratio:4/5;border-radius:22px;background:var(--sand) center/cover}
.stay{display:block;padding:10px}
.sps{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.sps .sp{display:block;aspect-ratio:1;border-radius:16px;background:var(--sand2) center/cover}
.sp.ph0{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:var(--mut);box-shadow:inset 0 0 0 1.5px rgba(26,20,16,.18)}
.sp.ph0 small{font-size:10px;text-align:center}
.stx{padding:12px 6px 6px}.stx .mono{font-size:11px;color:var(--sun)}
.ptn[hidden]{display:none}
.ptn{display:grid;grid-template-columns:56px 1fr;gap:14px;align-items:start;margin-top:12px;padding:16px;border-radius:22px;box-shadow:inset 0 0 0 1px rgba(251,247,239,.3)}
.pmk{display:grid;place-items:center;width:56px;height:56px;border-radius:16px;background:var(--paper);color:var(--tide);font:700 28px var(--dsp)}
.ptn .mono{font-size:11px;color:var(--org)}.ptn p{margin-top:2px;font-size:15px;line-height:1.45}
.ptn a{display:inline-flex;align-items:center;min-height:44px;color:var(--sand);font-weight:700}
@media(min-width:900px){.bkg{display:grid;grid-template-columns:minmax(0,1fr) 360px;gap:48px;align-items:start}
.bkg .ops{grid-template-columns:1fr}.sum{position:sticky;top:96px;margin-top:22px}
.cmp{font-size:15px}.gal{display:grid;grid-template-columns:repeat(6,1fr);margin:16px 0 0;padding:0;overflow:visible}.gp{aspect-ratio:3/4}
.stay{display:grid;grid-template-columns:1.2fr 1fr;gap:16px;align-items:center}.stay,.ptn{max-width:none}.ptn{max-width:640px}}
.gk{background:var(--sand2)}.fq{background:var(--sand)}
@media(min-width:900px){.days{grid-template-columns:repeat(5,1fr);gap:18px}.dd .sch li{grid-template-columns:1fr;gap:2px}
.how{grid-template-columns:repeat(4,1fr)}.how li{grid-template-columns:1fr}}
'''
head=head.replace('</style>',css+'</style>',1)
o=head+open('body.html').read().replace('/*DATA*/',open('data.js').read())
def sep(f,l,d):
    ln=d.replace('M0 20V','M0 ').replace('V20Z','')
    return f'<svg class="sep" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true" style="--f:{f};--l:{l}"><path d="{d}"/><path class="ec" d="{ln}" transform="translate(0 -2.4)"/><path class="ln" d="{ln}"/></svg>'
SA,SB,TI='#F4EDE2','#EADFCF','#07788A'
S={'SEP1':sep(SB,'#FF8A1F','M0 20V10C28 2 58 17 100 4V20Z'),'SEP2':sep(SA,'#FF2E93','M0 20V13Q30 13 50 3Q70 13 100 13V20Z'),
   'SEP3':sep(SB,'#10B5B0','M0 20V8C30 18 62 -2 100 10V20Z'),'SEP4':sep(TI,'#FF8A1F','M0 20V6Q55 -2 100 12V20Z'),'SEP5':sep(SB,'#FF2E93','M0 20V4Q30 4 50 16Q70 4 100 4V20Z'),
   'SEP6':sep(SA,'#10B5B0','M0 20V8C30 18 62 -2 100 10V20Z'),'SEP7':sep(SB,'#FF8A1F','M0 20V12Q60 -4 100 9V20Z')}
for k in sorted(S,reverse=True): assert k in o,k; o=o.replace(k,S[k])
open('src.html','w').write(o)
a=open('assets.css').read()
# keep only the ev head's asset marker replaced with trip assets
assert '/*ASSETS*/' in o or True
if '/*ASSETS*/' in o: o=o.replace('/*ASSETS*/',a)
else:
    o=re.sub(r'--p-[a-z0-9]+:url\(data:image/jpeg;base64,[^)]*\);?','',o)
    o=o.replace('</style>',':root{'+a+'}</style>',1) if not a.strip().startswith(':root') else o.replace('</style>',a+'</style>',1)
open('../index.html','w').write(o)
print('ok',len(o)//1024,'KB')
