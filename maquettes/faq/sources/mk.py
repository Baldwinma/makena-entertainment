import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
T='../../voyage/sources/'  # src.html et assets.css produits par ../../voyage/sources/mk.py et assets.py
s=open(T+'src.html').read()
head=s[:s.index('<header class="top"')].replace('Voyage template v2','FAQ v2',1)
css='''
.cq{background:var(--sand);padding:92px 0 calc(var(--sh) + 18px);z-index:2}
.cq .k{color:var(--sun)}
.cq h1{margin-top:4px;font:700 clamp(46px,13vw,120px)/.9 var(--dsp);letter-spacing:-.055em}.cq h1 span{color:var(--sun)}
.srch{position:relative;margin-top:20px;max-width:640px}
.srch svg{position:absolute;left:20px;top:50%;transform:translateY(-50%);color:var(--ink);pointer-events:none}
.srch input{width:100%;min-height:62px;padding:0 56px 0 54px;border-radius:99px;border:2px solid var(--ink);background:#fff;font:500 17px inherit;color:var(--ink);-webkit-appearance:none;appearance:none}
.srch input::placeholder{color:var(--mut)}.srch input::-webkit-search-cancel-button{display:none}
.srch input:focus-visible{outline:3px solid var(--org);outline-offset:3px}
#qx{position:absolute;right:9px;top:50%;transform:translateY(-50%);width:44px;height:44px;border-radius:50%;background:var(--sand2);font-size:24px;line-height:1;color:var(--ink)}#qx[hidden]{display:none}
.stk2l{margin-top:18px;font-size:11px;color:var(--mut)}
.stk2{display:flex;flex-wrap:wrap;gap:10px 8px;margin-top:10px;max-width:640px}
.stk2 button{display:inline-flex;align-items:center;gap:8px;min-height:46px;padding:0 18px 0 16px;border-radius:99px;font:700 16px var(--dsp);letter-spacing:-.01em;color:var(--ink);box-shadow:0 6px 14px -8px rgba(26,20,16,.45);transition:transform .35s var(--e),background .2s,color .2s}
.stk2 .sk0{background:var(--org);transform:rotate(-2.5deg)}.stk2 .sk1{background:var(--paper);transform:rotate(1.8deg);box-shadow:inset 0 0 0 1.5px var(--ink),0 6px 14px -8px rgba(26,20,16,.45)}.stk2 .sk2{background:#9FE3DF;transform:rotate(-1deg)}
.stk2 button[aria-pressed=true]{background:var(--ink);color:var(--sand);transform:rotate(0) scale(1.04)}
@media(hover:hover) and (pointer:fine){.stk2 button:hover{transform:rotate(0) translateY(-3px)}}
.stk2 button:active{transform:scale(.96)}
.ans{margin-top:18px;padding:20px;border-radius:28px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line),0 24px 50px -30px rgba(26,20,16,.45);max-width:640px}
.ans[hidden]{display:none}
.ans>.mono{font-size:11px;color:var(--sun)}
.ans h2{margin-top:6px;font:700 clamp(24px,6.4vw,34px)/1.08 var(--dsp);letter-spacing:-.035em}
.ansb{margin-top:10px;font:700 clamp(20px,5.4vw,26px)/1.2 var(--dsp);letter-spacing:-.02em;color:var(--tide)}
.ansd{margin-top:8px;font-size:16px;line-height:1.55;color:var(--mut)}.ansd a{color:var(--tide);font-weight:700}
.ansa{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;margin-top:16px}.ansa .btn{flex:1 1 220px}.ansa .btn.o{color:var(--ink)}
.lnk{all:unset;cursor:pointer;min-height:44px;display:inline-flex;align-items:center;font-weight:600;text-decoration:underline;text-underline-offset:3px}.lnk:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.sres{display:grid;gap:8px;margin-top:10px}
.sres button{display:flex;flex-direction:column;gap:2px;width:100%;padding:12px 14px;border-radius:18px;background:var(--sand);text-align:left;color:var(--ink);transition:transform .25s var(--e)}
.sres button:active{transform:scale(.98)}
.sres .mono{font-size:10px;color:var(--mut)}.sres b{font:700 18px/1.2 var(--dsp);letter-spacing:-.02em}.sres span:last-child{font-size:15px;color:var(--tide);font-weight:600}
mark{background:rgba(255,138,31,.38);color:inherit;border-radius:4px;padding:0 1px}
.tpb{position:sticky;top:0;z-index:40;background:var(--sand2);padding:10px 0 8px}
.tpw{position:relative;overflow-x:auto;scrollbar-width:none;padding:0 var(--pad);max-width:1180px;margin-inline:auto}.tpw::-webkit-scrollbar{display:none}
#tpl{position:relative;display:flex;gap:2px;width:max-content;padding:4px;border-radius:99px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line)}
.tpbb{position:absolute;left:0;top:4px;bottom:4px;width:0;border-radius:99px;background:var(--ink);transition:transform .45s var(--e),width .45s var(--e)}
@media(prefers-reduced-motion:reduce){.tpbb{transition:none}}
#tpl a{position:relative;z-index:1;display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 14px;border-radius:99px;font-weight:600;font-size:15px;color:var(--ink);text-decoration:none;white-space:nowrap;transition:color .3s}
#tpl .tn{font:500 11px var(--mono);opacity:.6}
#tpl a[aria-current]{color:var(--sand)}
.jr{background:var(--sand2);padding:4px 0 calc(var(--sh) + 26px);z-index:1}
.stg{padding-top:30px;scroll-margin-top:64px}
.stgh{display:grid;grid-template-columns:auto 1fr;align-items:end;gap:12px}
.stn{font:700 clamp(64px,19vw,150px)/.8 var(--num);letter-spacing:-.06em;color:transparent;-webkit-text-stroke:2px var(--ink)}
@media(prefers-reduced-motion:no-preference){.js .stg .stn{opacity:0;transform:translateX(-24px);transition:opacity .7s var(--e),transform .7s var(--e)}.js .stg.in .stn{opacity:1;transform:none}}
.stgh .mono{font-size:11px;color:var(--sun)}
.stgh h2{font:700 clamp(28px,7.6vw,52px)/.98 var(--dsp);letter-spacing:-.045em}
.stg .acc{margin-top:14px;padding:0 16px;border-radius:24px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line);border-top:0}
.stg .acc button{min-height:72px;padding:14px 0;scroll-margin-top:90px}
.stg .acc .a{border-bottom:1px solid var(--line)}.stg .acc .a:last-child{border-bottom:0}
.qq{display:flex;flex-direction:column;gap:3px;min-width:0}
.qq .sa{font:600 15px/1.35 var(--body,inherit);letter-spacing:0;color:var(--tide)}
.stg .acc .a p{font-size:16px;line-height:1.55}.stg .acc .a p a{color:var(--tide);font-weight:700}
.hlp3{background:var(--sand);padding:24px 0 calc(var(--sh) + 26px);z-index:2}
.hw3{display:grid;gap:18px}
.hlp3 .lead{margin-top:-4px;font-size:17px;color:var(--mut);max-width:40ch}
.chat{display:flex;flex-direction:column;gap:8px;padding:18px;border-radius:28px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line);max-width:520px}
.bub{max-width:82%;padding:10px 14px;border-radius:20px;font-size:15px;line-height:1.4}
.bub.me{align-self:flex-end;background:var(--ink);color:var(--sand);border-bottom-right-radius:6px}
.bub.us{align-self:flex-start;background:#9FE3DF;color:var(--ink);border-bottom-left-radius:6px}
.chm{margin-top:4px;font-size:10px;color:var(--mut)}
@media(prefers-reduced-motion:no-preference){.js .chat .bub{opacity:0;transform:translateY(10px) scale(.96);transition:opacity .5s var(--e),transform .5s var(--e)}.js .chat.in .bub{opacity:1;transform:none}.js .chat.in .bub:nth-child(2){transition-delay:.5s}.js .chat.in .bub:nth-child(3){transition-delay:1s}}
.cta3{display:grid;gap:10px}
.cc{display:grid;grid-template-columns:52px 1fr 44px;align-items:center;gap:14px;min-height:84px;padding:14px 14px 14px 16px;border-radius:24px;text-decoration:none;transition:transform .3s var(--e)}
.cc:active{transform:scale(.98)}
.cc.wa{background:var(--org);color:var(--ink);box-shadow:0 14px 30px -14px rgba(26,20,16,.5)}
.cc.ig{background:var(--paper);color:var(--ink);box-shadow:inset 0 0 0 1px var(--line)}
.ci{display:grid;place-items:center;width:52px;height:52px;border-radius:16px;background:var(--ink);color:var(--sand)}
.cc.ig .ci{background:var(--sand2);color:var(--ink)}
.cx{display:flex;flex-direction:column;gap:2px;min-width:0}.cx b{font:700 19px/1.15 var(--dsp);letter-spacing:-.025em}.cx small{font-size:14px;opacity:.78;overflow-wrap:anywhere}
.ca{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--ink);color:var(--sand);font-size:20px;font-weight:700}
.cc.ig .ca{background:transparent;box-shadow:inset 0 0 0 2px var(--ink);color:var(--ink)}
@media(hover:hover) and (pointer:fine){.cc:hover{transform:translateY(-3px)}#tpl a:not([aria-current]):hover{background:var(--sand)}.sres button:hover{background:var(--sand2)}}
@media(min-width:900px){.cq{padding-top:140px}
 .stg{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:48px;align-items:start;padding-top:56px}
 .stgh{position:sticky;top:80px;grid-template-columns:1fr;align-items:start;gap:6px}
 .stg .acc{margin-top:0}
 .hw3{grid-template-columns:1fr 1fr;align-items:center;column-gap:56px}.hw3>div:first-child{grid-column:1}.chat{grid-column:2;grid-row:1 / span 2}.cta3{grid-column:1;grid-template-columns:1fr}}
'''
head=head.replace('</style>',css+'</style>',1)
o=head+open('body.html').read()
def sep(f,l,d):
    ln=d.replace('M0 20V','M0 ').replace('V20Z','')
    return f'<svg class="sep" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true" style="--f:{f};--l:{l}"><path d="{d}"/><path class="ec" d="{ln}" transform="translate(0 -2.4)"/><path class="ln" d="{ln}"/></svg>'
SA,SB='#F4EDE2','#EADFCF'
S={'SEP1':sep(SB,'#FF8A1F','M0 20V10C28 2 58 17 100 4V20Z'),'SEP2':sep(SA,'#FF2E93','M0 20V13Q30 13 50 3Q70 13 100 13V20Z'),
   'SEP3':sep(SB,'#10B5B0','M0 20V6Q55 -2 100 12V20Z')}
for k in sorted(S,reverse=True): assert k in o,k; o=o.replace(k,S[k])
assert '/*ASSETS*/' in o
open('../index.html','w').write(o.replace('/*ASSETS*/',open(T+'assets.css').read()))
print('ok',len(o)//1024)
