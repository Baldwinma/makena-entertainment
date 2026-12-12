import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
T='../../voyage/sources/'  # src.html et assets.css produits par ../../voyage/sources/mk.py et assets.py
s=open(T+'src.html').read()
head=s[:s.index('<header class="top"')].replace('Voyage template v2','Inscription v1',1)
css='''
.sg{background:var(--sand);padding:92px 0 calc(var(--sh) + 22px);z-index:2}
.sg .k{color:var(--sun)}
.sg h1{margin-top:4px;font:700 clamp(40px,11vw,92px)/.94 var(--dsp);letter-spacing:-.05em}
.sg h1 span{color:var(--sun)}
.sg .lead{margin-top:8px;font-size:17px;color:var(--mut);max-width:38ch}
.pf{display:flex;align-items:center;gap:10px;margin-top:12px;font-size:15px;font-weight:600}
.avs{display:flex}.avs i,.rq figcaption i{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;font:700 13px var(--dsp);font-style:normal;color:var(--ink);box-shadow:0 0 0 2px var(--sand)}
.avs i+i{margin-left:-8px}
.sgf{margin-top:18px;padding:18px;border-radius:28px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line),0 0 14px 2px rgba(255,138,31,.45),0 0 34px 6px rgba(255,138,31,.16);scroll-margin-top:90px}
.fld+.fld{margin-top:12px}.fld label{display:block;margin-bottom:6px;font-weight:600;font-size:15px}
.fld input{width:100%;min-height:52px;padding:0 16px;border-radius:99px;border:1.5px solid rgba(26,20,16,.28);background:#fff;font:400 16px inherit;color:var(--ink)}
.fld input:focus-visible{outline:2px solid var(--ink);outline-offset:2px}.fld input[aria-invalid=true]{border-color:var(--sun)}
.er{margin-top:6px;font-size:14px;color:var(--sun)}.er:empty{display:none}
.chs{border:0;margin:14px 0 0;padding:0}.chs legend{padding:0;font-weight:600;font-size:15px}.chs legend span{font-weight:400;color:var(--mut)}
.chs{display:flex;flex-wrap:wrap;gap:8px}.chs legend{width:100%;margin-bottom:6px}
.chs label{position:relative;cursor:pointer}.chs input{position:absolute;opacity:0;width:1px;height:1px}
.chs label span{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:99px;box-shadow:inset 0 0 0 1.5px rgba(26,20,16,.28);font-size:15px;font-weight:600;transition:background .2s,color .2s}
.chs input:checked+span{background:var(--ink);color:var(--sand);box-shadow:none}
.chs input:checked+span::before{content:"✓";margin-right:6px}
.chs input:focus-visible+span{outline:2px solid var(--ink);outline-offset:2px}
#sbt{width:100%;margin-top:16px;min-height:56px;font-size:17px}#sbt:disabled{opacity:.7}
.cns{margin-top:10px;font-size:13px;color:var(--mut);text-align:center}.cns a{color:var(--ink);font-weight:600}
.okw .k{color:var(--sun)}.okh{margin-top:2px;font:700 clamp(32px,8vw,48px)/1 var(--dsp);letter-spacing:-.04em;outline:none}
.cdb{margin-top:14px;padding:14px;border-radius:20px;background:var(--sand)}.cdb .mono{font-size:11px;color:var(--sun)}
.cde{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-top:4px}.cde b{font:700 clamp(28px,8vw,40px)/1 var(--num);letter-spacing:.01em}
.cde .btn{flex:none;width:auto;min-width:0;padding:0 18px;box-shadow:inset 0 0 0 2px var(--ink)}
.cdb p{margin-top:8px;font-size:14px;color:var(--mut)}.cdb p b{color:var(--ink)}
.okw .cc{margin-top:12px}
.evh{margin-top:18px;font:700 22px/1.1 var(--dsp);letter-spacing:-.03em}
.evl{display:grid;gap:8px;margin-top:10px}
.evc{display:grid;grid-template-columns:64px 1fr 40px;align-items:center;gap:12px;padding:8px 10px 8px 8px;border-radius:20px;background:var(--sand);color:var(--ink);text-decoration:none;transition:transform .3s var(--e)}
.evc:active{transform:scale(.98)}
.evp{width:64px;height:64px;border-radius:14px;background:var(--sand2) center/cover}
.evt{display:flex;flex-direction:column;min-width:0}.evt .mono{font-size:11px;color:var(--mut)}.evt b{font:700 18px/1.15 var(--dsp);letter-spacing:-.02em}.evt small{font-size:14px;color:var(--mut)}
.off{color:var(--tide);font-weight:700}
.evc .ca{width:40px;height:40px;font-size:18px}
.bn{background:var(--sand2);padding:20px 0 calc(var(--sh) + 26px);z-index:2}
.bnl{list-style:none;padding:0;margin:8px 0 0;display:grid;gap:12px}
.bnl li{display:grid;grid-template-columns:88px 1fr;gap:14px;align-items:center;padding:10px;border-radius:24px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line)}
.bph{width:88px;height:88px;border-radius:16px;background:var(--sand2) center/cover}
.bnl b{font:700 21px/1.15 var(--dsp);letter-spacing:-.03em}.bnl p{margin-top:2px;font-size:15px;color:var(--mut)}
.bnc{width:100%;margin-top:16px}
.rvs{background:var(--sand);padding:28px 0 calc(var(--sh) + 26px);z-index:2}
.rvl{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;margin:14px calc(var(--pad) * -1) 0;padding:0 var(--pad) 4px;scrollbar-width:none;overscroll-behavior-x:contain}.rvl::-webkit-scrollbar{display:none}
.rq{flex:0 0 84%;scroll-snap-align:start;display:flex;flex-direction:column;justify-content:space-between;gap:16px;margin:0;padding:18px;border-radius:24px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line)}
.rq blockquote{margin:0;font:600 20px/1.3 var(--dsp);letter-spacing:-.02em}
.rq figcaption{display:flex;align-items:center;gap:10px}.rq figcaption i{width:40px;height:40px;font-size:16px;box-shadow:none}
.rq figcaption span{display:flex;flex-direction:column;line-height:1.25}.rq small{font-size:14px;color:var(--mut)}
.cc{display:grid;grid-template-columns:52px 1fr 44px;align-items:center;gap:14px;min-height:84px;padding:14px 14px 14px 16px;border-radius:24px;text-decoration:none;transition:transform .3s var(--e)}
.cc:active{transform:scale(.98)}
.cc.wa{background:var(--org);color:var(--ink);box-shadow:0 14px 30px -14px rgba(26,20,16,.5)}
.ci{display:grid;place-items:center;width:52px;height:52px;border-radius:16px;background:var(--ink);color:var(--sand)}
.cx{display:flex;flex-direction:column;gap:2px;min-width:0}.cx b{font:700 19px/1.15 var(--dsp);letter-spacing:-.025em}.cx small{font-size:14px;opacity:.78}
.ca{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--ink);color:var(--sand);font-size:20px;font-weight:700}
#faq.fq{background:var(--sand2)}footer{background:var(--sand)}
@media(hover:hover) and (pointer:fine){.cc:hover,.evc:hover{transform:translateY(-3px)}}
@media(min-width:900px){.sg{padding-top:140px}.sgw{display:grid;grid-template-columns:1.1fr 1fr;gap:56px;align-items:center}.sgf{margin-top:0;padding:24px}
 .bnl{grid-template-columns:repeat(3,1fr)}.bnl li{grid-template-columns:1fr;align-items:start}.bph{width:100%;height:auto;aspect-ratio:4/3}.bnc{width:auto}
 .rvl{display:grid;grid-template-columns:repeat(3,1fr);margin:16px 0 0;padding:0;overflow:visible}}
'''
head=head.replace('</style>',css+'</style>',1)
o=head+open('body.html').read()
def sep(f,l,d):
    ln=d.replace('M0 20V','M0 ').replace('V20Z','')
    return f'<svg class="sep" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true" style="--f:{f};--l:{l}"><path d="{d}"/><path class="ec" d="{ln}" transform="translate(0 -2.4)"/><path class="ln" d="{ln}"/></svg>'
SA,SB='#F4EDE2','#EADFCF'
S={'SEP1':sep(SB,'#FF8A1F','M0 20V10C28 2 58 17 100 4V20Z'),'SEP2':sep(SA,'#FF2E93','M0 20V13Q30 13 50 3Q70 13 100 13V20Z'),
   'SEP3':sep(SB,'#10B5B0','M0 20V6Q55 -2 100 12V20Z'),'SEP4':sep(SA,'#FF8A1F','M0 20V8C30 18 62 -2 100 10V20Z')}
for k in sorted(S,reverse=True): assert k in o,k; o=o.replace(k,S[k])
assert '/*ASSETS*/' in o
open('../index.html','w').write(o.replace('/*ASSETS*/',open(T+'assets.css').read()))
print('ok',len(o)//1024)
