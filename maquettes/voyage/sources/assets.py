import base64, io
from PIL import Image
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
R='../../../images/'
items={'ski':('afriskii-hero.jpg',1100,60),'white':('all-white-party.jpg',700,56),'villa':('exclusive-villa-welcome-party.jpeg',640,56),'wet':('wet-dreams.jpeg',640,56),'red':('Red Flag.jpeg',640,56),'tall':('tall-people-meet.jpeg',640,56),'kamer':('kamer-night.jpeg',640,56),'pboat':('Paris-boat-party.jpeg',1100,60),'roof':('Rooftop Vibes.jpeg',640,56),'night':('Night-in-pari.jpeg',640,56),'close':('Closing-party.jpeg',640,56)}
css=':root{';tot=0
for k,(p,w,q) in items.items():
    im=Image.open(R+p).convert('RGB');im.thumbnail((w,w*2));b=io.BytesIO();im.save(b,'JPEG',quality=q,optimize=True,progressive=True);d=b.getvalue();tot+=len(d)
    css+=f'--p-{k}:url("data:image/jpeg;base64,{base64.b64encode(d).decode()}");'
im=Image.open(R+'logo-transparent.png').convert('RGBA');im.thumbnail((160,160));b=io.BytesIO();im.save(b,'PNG',optimize=True);tot+=len(b.getvalue())
css+=f'--p-logo:url("data:image/png;base64,{base64.b64encode(b.getvalue()).decode()}");}}'
open('assets.css','w').write(css);print(tot//1024,'KB')
