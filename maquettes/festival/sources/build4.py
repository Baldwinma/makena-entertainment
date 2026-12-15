s=open('src4.html').read()
def sep(f,l,d):
    ln=d.replace('M0 20V','M0 ').replace('V20Z','')
    return f'<svg class="sep" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true" style="--f:{f};--l:{l}"><path d="{d}"/><path class="ec" d="{ln}" transform="translate(0 -2.4)"/><path class="ln" d="{ln}"/></svg>'
SA,SB,TI='#F4EDE2','#EADFCF','#07788A'
S={'SEP1':sep(SB,'#FF8A1F','M0 20V10C28 2 58 17 100 4V20Z'),'SEP2':sep(SA,'#FF2E93','M0 20V13Q30 13 50 3Q70 13 100 13V20Z'),
   'SEP3':sep(TI,'#FF8A1F','M0 20V6Q55 -2 100 12V20Z'),'SEP4':sep(SA,'#FF2E93','M0 20V4Q30 4 50 16Q70 4 100 4V20Z'),
   'SEP5':sep(SB,'#10B5B0','M0 20V8C30 18 62 -2 100 10V20Z'),'SEP6':sep(SA,'#FF8A1F','M0 20V12Q60 -4 100 9V20Z'),'SEP7':sep(SB,'#FF2E93','M0 20V9Q50 -1 100 9V20Z')}
for k in sorted(S,reverse=True): assert k in s,k; s=s.replace(k,S[k])
open('index4.html','w').write(s.replace('/*ASSETS*/',open('assets.css').read()))
