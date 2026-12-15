import base64, io
from PIL import Image
R='/home/user/makena_website/images/'
S='/tmp/claude-0/s/696797096593/scratchpad/shots/'
def jpg(path,w,q):
    im=Image.open(path).convert('RGB'); im.thumbnail((w,w*2)); b=io.BytesIO(); im.save(b,'JPEG',quality=q,optimize=True,progressive=True); return b.getvalue()
items={
 'hero':(R+'background-picture.jpg',900,56),
 'ski':(R+'afriskii-hero.jpg',700,58),
 'boat':(R+'boat-party.jpeg',640,60),
 'white':(R+'all-white-party.jpg',640,60),
 'wet':(R+'wet-dreams.jpeg',640,60),
 'orange':(R+'all-orange-party.jpeg',640,60),
 'roof':(R+'Rooftop Vibes.jpeg',640,60),
 'villa':(R+'exclusive-villa-welcome-party.jpeg',640,60),
 'paris':(R+'Paris Boat Party.jpeg',640,62),
 'shotm':(S+'m-home-fold.png',375,66),
 'shotd':(S+'d-afriskii-fold.png',960,62),
}
css=':root{'
tot=0
for k,(p,w,q) in items.items():
    d=jpg(p,w,q); tot+=len(d)
    css+=f'--i-{k}:url("data:image/jpeg;base64,{base64.b64encode(d).decode()}");'
im=Image.open(R+'logo-transparent.png').convert('RGBA'); im.thumbnail((200,200)); b=io.BytesIO(); im.save(b,'PNG',optimize=True); tot+=len(b.getvalue())
css+=f'--i-logo:url("data:image/png;base64,{base64.b64encode(b.getvalue()).decode()}");'
css+='}'
open('assets.css','w').write(css); print('assets KB',tot//1024)
