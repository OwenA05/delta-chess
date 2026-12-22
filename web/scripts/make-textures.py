# Makes the board textures in public/looks/textures: gray pictures that are blended onto the
# colors of the squares. Needs numpy, scipy and pillow. Run it from that folder.
import numpy as np
from scipy.ndimage import gaussian_filter as G, map_coordinates
from PIL import Image
N=1024
def noise(rng,sx,sy): 
    a=G(rng.standard_normal((N,N)),(sy,sx),mode='wrap'); return a/a.std()
def fbm(rng,s,o=6,p=.55): return sum(noise(rng,s/2**i,s/2**i)*p**i for i in range(o))
def warp(a,dx,dy):
    y,x=np.mgrid[:N,:N]; return map_coordinates(a,[(y+dy)%N,(x+dx)%N],order=1,mode='wrap')
def save(a,name,lo=0,hi=255):
    Image.fromarray(np.clip(a,lo,hi).astype('uint8')).save(name+'.webp',quality=60,method=6); print(name,round(a.mean()),round(a.std()))
r=np.random.default_rng(7)
# marble: soft clouds with thin veins
c=fbm(r,70); c/=c.std()
def vein(s,w,seed):
    q=np.random.default_rng(seed); f=fbm(q,s,7,.6); f/=f.std(); return np.exp(-(f/w)**2)*np.clip(.5+noise(q,60,60)*.5,0,1.3)
cl=np.tanh(c*.8); cl=np.where(cl<0,cl*20,cl*34)
save(132+cl-42*vein(110,.03,1)-26*vein(60,.02,5)+40*vein(80,.024,2)+noise(r,.8,.8)*2,'marble')
# wood: long grain, bent a little, with growth rings
y,x=np.mgrid[:N,:N]; b=noise(r,220,90)
ring=np.sin((y/N*22*2*np.pi)+b*7+noise(r,340,26)*1.6)
pores=np.clip(noise(r,26,.9)-1.5,0,2)
save(132+11*ring+6*noise(r,200,2.2)+4*noise(r,90,1.2)+10*noise(r,260,90)-13*pores,'wood')
# stone: granite speckles
g=noise(r,2.2,2.2); g2=noise(r,4,4); 
save(131+7*noise(r,1.3,1.3)+20*np.clip(g-1.1,0,2)-30*np.clip(g2-1.4,0,2)+9*noise(r,50,50),'stone')
