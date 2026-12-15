import base64, io
from PIL import Image
R='/home/user/makena_website/images/'
items={
 'hero':('background-picture.jpg',1500,58),'ski':('afriskii-hero.jpg',1300,56),
 'boat':('boat-party.jpeg',640,56),'white':('all-white-party.jpg',640,56),'wet':('wet-dreams.jpeg',640,56),
 'orange':('all-orange-party.jpeg',640,56),'roof':('Rooftop Vibes.jpeg',640,56),'villa':('exclusive-villa-welcome-party.jpeg',640,56),
 'paris':('Paris Boat Party.jpeg',900,60),'fete':('Fete de la musique banner.jpeg',640,58),'soca':('soca-reggaeton.jpeg',640,58),
 'red':('Red Flag.jpeg',640,56),'kamer':('kamer-night.jpeg',640,56),'amap':('afrobeat-vs-amapiano.jpeg',640,58),
 'tall':('tall-people-meet.jpeg',640,56),'dc':('Afrofest flyers/Afroplus header picture.jpeg',900,60),'afro':('all-events.jpeg',700,60),'night':('Night-in-pari.jpeg',640,56),'allacc':('all-access-paris.jpeg',640,56),
}
css=':root{';tot=0
for k,(p,w,q) in items.items():
    im=Image.open(R+p).convert('RGB');im.thumbnail((w,w*2));b=io.BytesIO();im.save(b,'JPEG',quality=q,optimize=True,progressive=True);d=b.getvalue();tot+=len(d)
    css+=f'--p-{k}:url("data:image/jpeg;base64,{base64.b64encode(d).decode()}");'
im=Image.open(R+'logo-transparent.png').convert('RGBA');im.thumbnail((160,160));b=io.BytesIO();im.save(b,'PNG',optimize=True);tot+=len(b.getvalue())
css+=f'--p-logo:url("data:image/png;base64,{base64.b64encode(b.getvalue()).decode()}");}}'
open('assets.css','w').write(css);print(tot//1024,'KB')
