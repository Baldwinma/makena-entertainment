import base64, io
from PIL import Image
R='/home/user/makena_website/images/'
F='Afrofest flyers/'
items={'white':('all-white-party.jpg',1100,58),'orange':('all-orange-party.jpeg',640,56),'red':('Red Flag.jpeg',640,56),'tall':('tall-people-meet.jpeg',640,56),'kamer':('kamer-night.jpeg',640,56),'ski':('afriskii-hero.jpg',700,56),'boat':('boat-party.jpeg',640,56),'roof':('Rooftop Vibes.jpeg',640,56),'villa':('exclusive-villa-welcome-party.jpeg',640,56),'hero':('background-picture.jpg',1100,58),'wet':('wet-dreams.jpeg',640,56),
 'f1':(F+'Welcome Party.jpeg',820,58),'f2':(F+'RnB Party.jpeg',820,58),'f3':(F+'afrobeat vs amapiano.jpeg',820,58),'f4':(F+'Brunch Day Party.jpeg',820,58),
 'f5':(F+'Dancehall.jpeg',820,58),'f6':(F+'Link Up.jpeg',820,58),'f7':(F+'Last last.jpeg',820,58),'f8':(F+'All white boat.jpeg',820,58),'f9':(F+'All white closing.jpeg',820,58)}
css=':root{';tot=0
for k,(p,w,q) in items.items():
    im=Image.open(R+p).convert('RGB');im.thumbnail((w,w*2));b=io.BytesIO();im.save(b,'JPEG',quality=q,optimize=True,progressive=True);d=b.getvalue();tot+=len(d)
    css+=f'--p-{k}:url("data:image/jpeg;base64,{base64.b64encode(d).decode()}");'
im=Image.open(R+'logo-transparent.png').convert('RGBA');im.thumbnail((160,160));b=io.BytesIO();im.save(b,'PNG',optimize=True);tot+=len(b.getvalue())
css+=f'--p-logo:url("data:image/png;base64,{base64.b64encode(b.getvalue()).decode()}");}}'
open('assets.css','w').write(css);print(tot//1024,'KB')
