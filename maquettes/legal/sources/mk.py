import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
T='../../voyage/sources/'  # src.html et assets.css produits par ../../voyage/sources/mk.py et assets.py
s=open(T+'src.html').read()
head=s[:s.index('<header class="top"')].replace('Voyage template v2','Pages légales v1',1)
css=open("legal.css").read()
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
