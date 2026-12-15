import pathlib
d=pathlib.Path('/tmp/claude-0/s/696797096593/scratchpad/report')
r=lambda n:(d/n).read_text()
head='''<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MAKENA Global Digital Experience</title>
<meta name="claude:search" content="Dossier stratégique MAKENA : audit du site makenaevents.com, benchmark international, direction artistique, architecture, 22 maquettes mobiles, prototype, billetterie, voyages de groupe, feuille de route et indicateurs.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@400;500;700&family=DM+Mono:wght@400;500&family=Instrument+Sans:wght@400;500;700&display=swap" rel="stylesheet">
<style>'''
html=head+r('assets.css')+'\n'+r('style.css')+'\n.chipc{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}.cap b{display:block;margin-bottom:2px}</style></head><body><div class="shell">\n'+''.join(r(f's{i}.html') for i in range(1,6))+'\n</div><script>\n'+r('mock.js')+'\n'+r('data1.js')+'\n'+r('data2.js')+'\n'+r('render.js')+'\n</script></body></html>'
(d/'index.html').write_text(html);print(len(html))
