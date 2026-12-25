# Assemble index.html (images et polices dans le fichier) : python3 maquettes.py
import base64,pathlib
ici=pathlib.Path(__file__).parent;R=ici.parents[2]
u=lambda f,m:'data:'+m+';base64,'+base64.b64encode(f.read_bytes()).decode()
s=(ici/'modele.html').read_text()
P=R/'assets/socle/polices'
for k,f,m in [('DM',P/'dm-sans-400-700-latin.woff2','font/woff2'),('UN',P/'unbounded-500-700-latin.woff2','font/woff2'),('LOGO',R/'assets/socle/logo-120.webp','image/webp')]+[(k,ici/'img'/(f+'.webp'),'image/webp') for k,f in (('SEINE','seine'),('DJ','dj'),('PLAT','platines'),('CLAIR','page-clair'),('SOMBRE','page-sombre'))]:
    s=s.replace('@@'+k,u(f,m))
(ici/'index.html').write_text(s)
