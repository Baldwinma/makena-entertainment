s=open('src3.html').read()
head=s[:s.index('<header class="top"')]
def rep(a,b):
    global head
    assert head.count(a)==1,a
    head=head.replace(a,b)
rep('Festival AfroPlusFest DC v3','Festival AfroPlusFest v4 multi-city')
rep('.seg{position:relative;display:grid;grid-template-columns:repeat(6,1fr)','.seg{position:relative;display:grid;grid-template-columns:repeat(var(--n,6),1fr)')
rep('width:calc((100% - 8px)/6)','width:calc((100% - 8px)/var(--n,6))')
rep('.rib{display:grid;grid-template-columns:repeat(5,1fr)','.rib{display:grid;grid-template-columns:repeat(var(--n,5),1fr)')
rep('background:var(--p-hero) center 22%/cover;','background:var(--sand2) center 22%/cover;')
import re
for a in ['.pk button{','.pk button i{','.pk button[aria-pressed=true]']:
    i=head.index(a); j=head.index('\n',i); head=head[:i]+head[j+1:] if head[i-1]=='\n' else head[:i]+head[j:]
css='''
.ctw{margin:0 10px 10px;display:flex;align-items:center;gap:10px}.ctw .mono{flex:none;font-size:11px;color:var(--mut);max-width:70px;line-height:1.25}
.cty{position:relative;flex:1;min-width:0;display:flex;overflow-x:auto;scrollbar-width:none;padding:4px;border-radius:99px;background:var(--paper);box-shadow:inset 0 0 0 1px var(--line);overscroll-behavior-x:contain}
.cty::-webkit-scrollbar{display:none}
.cty .bb{position:absolute;left:4px;top:4px;width:88px;height:44px;border-radius:99px;background:var(--ink);transition:transform .45s var(--e)}
.cty button{position:relative;z-index:1;flex:0 0 88px;min-height:44px;border-radius:99px;font-weight:600;font-size:15px;transition:color .3s}
.cty button[aria-pressed=true]{color:var(--sand)}
.cu{font:600 .38em var(--mono);letter-spacing:.06em;margin-left:.3em;vertical-align:.25em}
.row .p .cu{font-size:10px;display:block;margin:0;vertical-align:0}
.pk .sl{display:flex;gap:6px;margin-top:8px}.pk .sl i{flex:1;max-width:46px;height:20px;border-radius:6px;box-shadow:inset 0 0 0 1.5px rgba(26,20,16,.25);transition:background .25s}
.pk .sl i.on{background:var(--c);box-shadow:none}
.pk .sn{margin-top:8px;font-size:14px;line-height:1.4;color:var(--mut);min-height:2.8em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.pk .ch{width:100%;min-height:48px;margin-top:6px}
.pas .stub button.btn{width:100%;min-height:50px}
html:has(dialog[open]){overflow:hidden}
dialog.sht{margin:auto auto 0;width:100%;max-width:560px;max-height:88dvh;padding:0;border-radius:24px 24px 0 0;background:var(--paper);color:var(--ink);flex-direction:column;overflow:hidden}
dialog.sht[open]{display:flex}
@media(prefers-reduced-motion:no-preference){dialog.sht[open]{animation:shup .45s var(--e)}}
@keyframes shup{from{transform:translateY(100%)}}
@media(min-width:700px){dialog.sht{margin:auto;border-radius:24px;max-height:80vh}}
.shd{position:relative;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:12px 16px 12px;border-bottom:1px solid var(--line)}
.grab{position:absolute;left:50%;top:6px;width:40px;height:4px;margin-left:-20px;border-radius:4px;background:rgba(26,20,16,.2)}
.shd .mono{color:var(--sun);margin-top:10px}.shd h3{font:700 26px/1.1 var(--dsp);letter-spacing:-.04em;margin-top:4px}
.shd .x{flex:none;width:44px;height:44px;margin-top:8px;border-radius:50%;box-shadow:inset 0 0 0 1.5px var(--line);font-size:24px;line-height:1}
.shl{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:0 16px 8px}
.shl h4{position:sticky;top:0;z-index:1;display:flex;justify-content:space-between;padding:14px 0 6px;background:var(--paper);font:500 12px var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--mut)}
.opt{display:grid;grid-template-columns:10px 1fr auto;align-items:center;gap:12px;width:100%;min-height:62px;padding:8px 2px;border-bottom:1px solid var(--line);text-align:left;transition:opacity .2s}
.opt .dt{width:10px;height:10px;border-radius:3px;background:var(--c)}
.shi{padding:12px 0 2px;font-size:14px;color:var(--mut)}
.opt.on b{color:var(--ink)}.stp{display:flex;align-items:center;gap:2px}
.stp button{width:44px;height:44px;border-radius:50%;box-shadow:inset 0 0 0 1.5px rgba(26,20,16,.28);font-size:22px;line-height:1;font-weight:600}
.stp .pl{background:var(--ink);color:var(--sand);box-shadow:none}.stp .pl[aria-disabled=true],.stp .mi:disabled{opacity:.3}
.stp output{min-width:26px;text-align:center;font:700 17px var(--num)}.opt:not(.on) output{color:var(--mut)}
.opt b{display:block;font-size:16px;font-weight:600;line-height:1.25}.opt small{display:block;font-size:14px;color:var(--mut)}
.opt .w{font-size:14px;font-weight:600;color:var(--mut);white-space:nowrap}
.opt .ck{width:26px;height:26px;border-radius:50%;box-shadow:inset 0 0 0 2px rgba(26,20,16,.3);display:grid;place-items:center;transition:background .2s}
.opt[aria-pressed=true] .ck{background:var(--ink);box-shadow:none}.opt[aria-pressed=true] .ck::after{content:"";width:10px;height:6px;border:solid var(--sand);border-width:0 0 2px 2px;transform:translateY(-1px) rotate(-45deg)}
.opt[aria-disabled=true]{opacity:.45}
.shn{padding:12px 0 6px;font-size:14px;color:var(--mut)}
.shf{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px calc(12px + env(safe-area-inset-bottom,0px));border-top:1px solid var(--line);background:var(--paper)}
.shf b{display:block;font:700 22px var(--num);letter-spacing:-.04em}.shf span{font-size:14px;color:var(--mut)}.shf span.wn{color:var(--sun);font-weight:600}
@media(min-width:900px){.ctw{max-width:1180px;margin:0 auto 16px;padding-inline:var(--pad)}.ctw .mono{max-width:none}.cty{flex:0 1 auto}}
'''
head=head.replace('</style>',css+'</style>',1)
body=open('body4.html').read().replace('/*DATA*/',open('data4.js').read())
open('src4.html','w').write(head+body)
print('ok')
