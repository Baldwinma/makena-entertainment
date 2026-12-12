import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
T='../../voyage/sources/'  # src.html et assets.css produits par ../../voyage/sources/mk.py et assets.py
s=open(T+'src.html').read()
head=s[:s.index('<header class="top"')].replace('Voyage template v2','Liste des voyages v1',1)
css='''
.lh{background:var(--sand);padding:92px 0 calc(var(--sh) + 16px);z-index:2}
.lh .k{color:var(--sun)}
.lh h1{margin-top:4px;font:700 clamp(38px,10.4vw,96px)/.94 var(--dsp);letter-spacing:-.05em}
.lh h1 span{color:var(--sun)}
.lh .lead{margin-top:8px;font-size:16px;font-size:17px;color:var(--mut);max-width:40ch}
.flt{margin-top:14px;max-width:420px}
.flt button{min-height:54px}
.ls{background:var(--sand2);padding:14px 0 calc(var(--sh) + 26px);z-index:2}
#tl{display:grid;gap:16px}
.tc{border-radius:26px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line);overflow:hidden}
.tc.ft{box-shadow:inset 0 0 0 1px var(--line),0 0 14px 2px rgba(255,138,31,.55),0 0 34px 6px rgba(255,138,31,.2)}
@media(prefers-reduced-motion:no-preference){.tc.ft{animation:hl3 3s ease-in-out infinite}}
.tln{display:block;color:inherit;text-decoration:none}
.tph{position:relative;display:block;margin:8px 8px 0;aspect-ratio:16/11;border-radius:20px;background:var(--sand2) center/cover}
.tph .chp{position:absolute;left:10px;top:10px;right:10px;display:flex;flex-wrap:wrap;gap:6px}
.chip.st-g .dt{background:var(--teal)}.chip.st-s .dt{background:var(--org)}.chip.st-x .dt{background:var(--mut)}
.tbd{display:flex;flex-direction:column;gap:2px;padding:14px 16px 16px}
.tkk{font-size:11px;color:var(--sun)}
.tc h3{font:700 clamp(26px,7vw,34px)/1.05 var(--dsp);letter-spacing:-.04em}
.tmm{font-size:16px;color:var(--mut)}.tmm b{color:var(--ink);font-weight:600}
.tdd{margin-top:6px;font-size:15px;line-height:1.45;color:var(--mut)}
.tpp{display:flex;gap:10px;margin-top:12px}
.tpp>span{flex:1;display:flex;flex-direction:column;gap:2px;padding:10px 12px;border-radius:16px;background:var(--sand)}
.tpp small{font-size:10px;color:var(--mut)}.tpp b{font:700 22px var(--num);letter-spacing:-.04em}
.tc .lv{margin-top:12px}
.tc .btn{margin-top:14px;width:100%}
.tc.past .tph{filter:saturate(.55)}
.tlk{display:inline-flex;align-items:center;min-height:44px;margin-top:4px;font-weight:700;color:var(--tide)}
.ilf{margin-top:14px}.ilf label{display:block;font-weight:600;font-size:15px}
.ilr{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}
.ilr input{flex:1 1 200px;min-width:0;min-height:50px;padding:0 16px;border-radius:99px;border:1.5px solid rgba(26,20,16,.28);background:var(--paper);font:400 16px var(--body,inherit);color:var(--ink)}
.ilr input:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.ilr input[aria-invalid=true]{border-color:var(--sun)}
.ilr .btn{flex:1 1 140px;width:auto;margin-top:0}
.er{margin-top:6px;font-size:14px;color:var(--sun);min-height:0}.er:empty{display:none}
.okm{margin-top:14px;padding:12px 14px;border-radius:16px;background:rgba(16,181,176,.14);font-size:15px}
.emp,.nxt{padding:8px 2px;font-size:16px;color:var(--mut)}.nxt a{color:var(--tide);font-weight:700}

.hl{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.hl span{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 10px 0 8px;border-radius:99px;background:var(--sand);font-size:14px;font-weight:600}
.hl svg{color:var(--tide)}
.pf{display:flex;align-items:center;gap:10px;margin-top:12px;font-size:15px;font-weight:600}
.avs{display:flex}.avs i,.rq figcaption i{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;font:700 13px var(--dsp);font-style:normal;color:var(--ink);box-shadow:0 0 0 2px var(--paper)}
.avs i+i{margin-left:-8px}
.solo{display:block;margin-top:6px;font-size:14px;color:var(--tide);font-weight:600}
.tc.full .tph{filter:saturate(.7)}
.pg{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:12px}.pg span{aspect-ratio:1;border-radius:12px;background:var(--sand2) center/cover}
.okm{display:grid;gap:8px}.okm p{margin:0}.okm .okn{font-size:14px;color:var(--mut)}.okm .btn{width:100%;margin-top:4px}
.ilr2{display:grid;gap:10px;margin-top:4px}.fld label{display:block;margin-bottom:6px;font-weight:600;font-size:15px}
.fld input{width:100%;min-height:50px;padding:0 16px;border-radius:99px;border:1.5px solid rgba(26,20,16,.28);background:var(--paper);font:400 16px inherit;color:var(--ink)}
.fld input:focus-visible{outline:2px solid var(--ink);outline-offset:2px}.fld input[aria-invalid=true]{border-color:var(--sun)}
.ilf>.btn{margin-top:12px}
@media(min-width:900px){.ilr2{grid-template-columns:1fr 1.4fr}}
.rvs{background:var(--sand);padding:28px 0 calc(var(--sh) + 26px);z-index:2}
.rsc{margin-top:2px;font-size:16px;color:var(--mut)}.rsc b{font:700 22px var(--num);color:var(--ink);letter-spacing:-.04em}
.rvl{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;margin:14px calc(var(--pad) * -1) 0;padding:0 var(--pad) 4px;scrollbar-width:none;overscroll-behavior-x:contain}.rvl::-webkit-scrollbar{display:none}
.rq{flex:0 0 84%;scroll-snap-align:start;display:flex;flex-direction:column;justify-content:space-between;gap:16px;margin:0;padding:18px;border-radius:24px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line)}
.rq blockquote{margin:0;font:600 20px/1.3 var(--dsp);letter-spacing:-.02em}
.rq figcaption{display:flex;align-items:center;gap:10px}.rq figcaption i{width:40px;height:40px;font-size:16px;box-shadow:none}
.rq figcaption span{display:flex;flex-direction:column;line-height:1.25}.rq small{font-size:14px;color:var(--mut)}
@media(min-width:900px){.rvl{display:grid;grid-template-columns:repeat(3,1fr);margin:16px 0 0;padding:0;overflow:visible}}
.fw .lead{color:var(--sand);opacity:.88;margin-top:10px;font-size:17px;max-width:40ch}
.cta3{display:grid;gap:10px;margin-top:20px}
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
@media(min-width:900px){#tl{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}.lh{padding-top:140px}.cta3{grid-template-columns:1fr 1fr;max-width:900px}}
'''
head=head.replace('</style>',css+'</style>',1)
o=head+open('body.html').read()
def sep(f,l,d):
    ln=d.replace('M0 20V','M0 ').replace('V20Z','')
    return f'<svg class="sep" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true" style="--f:{f};--l:{l}"><path d="{d}"/><path class="ec" d="{ln}" transform="translate(0 -2.4)"/><path class="ln" d="{ln}"/></svg>'
SA,SB,TI='#F4EDE2','#EADFCF','#07788A'
S={'SEP1':sep(SB,'#FF8A1F','M0 20V10C28 2 58 17 100 4V20Z'),'SEP2':sep(SA,'#FF2E93','M0 20V13Q30 13 50 3Q70 13 100 13V20Z'),'SEP5':sep(TI,'#FF8A1F','M0 20V4Q30 4 50 16Q70 4 100 4V20Z'),
   'SEP3':sep(SA,'#FF8A1F','M0 20V6Q55 -2 100 12V20Z'),'SEP4':sep(SB,'#10B5B0','M0 20V8C30 18 62 -2 100 10V20Z')}
for k in sorted(S,reverse=True): assert k in o,k; o=o.replace(k,S[k])
open('src.html','w').write(o)
assert '/*ASSETS*/' in o
open('../index.html','w').write(o.replace('/*ASSETS*/',open(T+'assets.css').read()))
print('ok',len(o)//1024)
