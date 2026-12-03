# Cuts the emblem into its two figures and prints the two shaped edges used by src/mobile/tabFit.css.
# Run from iphone/: python3 scripts/tab-fit-shapes.py  (needs Pillow, numpy, scipy). Paste .tmp/tab-fit-masks.txt into --nf-fit-left/right.
from PIL import Image
import numpy as np, urllib.parse
src='public/brand/wudayn-emblem-v2.png'
im=Image.open(src).convert('RGBA'); N=im.size[0]; a=np.array(im).astype(float)
lum=.3*a[:,:,0]+.59*a[:,:,1]+.11*a[:,:,2]; al=a[:,:,3]>60
xs=np.arange(N)[None,:].repeat(N,0); ys=np.arange(N)[:,None].repeat(N,1)
hers=(xs>N*.5)|((ys>N*.6)&(xs>N*.41))
him=al&((lum<95)|((lum>200)&(xs<N*.5))|((lum>=95)&(lum<=200)&~hers))
her=al&~him
seam=np.full(N,N/2.)
for r in range(N):
    hx=np.where(him[r])[0]; fx=np.where(her[r])[0]
    if len(hx) and len(fx):
        ch=np.cumsum(him[r]); cf=np.cumsum(her[r][::-1])[::-1]; seam[r]=int(np.argmax(ch[:-1]+cf[1:]))+.5
    elif len(hx): seam[r]=hx.max()+3
    elif len(fx): seam[r]=fx.min()-3
def smooth(v,k):
    p=np.pad(v,(k,k),mode='edge'); return np.convolve(p,np.ones(2*k+1)/(2*k+1),mode='same')[k:-k]
seam=smooth(seam,9)
E=28  # rows over which the seam eases back to the centre line at the box edges
for r in range(E):
    t=r/E; t=t*t*(3-2*t)
    seam[r]=N/2+(seam[r]-N/2)*t; seam[N-1-r]=N/2+(seam[N-1-r]-N/2)*t
seam=smooth(seam,3); seam[0]=seam[-1]=N/2
# figures, cut exactly along the seam so each rides its own piece
cut=np.clip(seam[:,None]-xs+.5,0,1)
from scipy import ndimage
A=np.array(im)[:,:,3]/255.
herA=A*(1-cut); lab,n=ndimage.label(herA>.25)
sizes=ndimage.sum(herA>.25,lab,range(1,n+1)); big=1+int(np.argmax(sizes))
stray=np.zeros_like(herA,bool)
for i in range(1,n+1):
    if i!=big and sizes[i-1]<900: stray|=ndimage.binary_dilation(lab==i,iterations=2)
mh=np.where(stray,1.,cut)
for name,m in (('him',mh),('her',1-mh)):
    o=np.array(im); o[:,:,3]=(o[:,:,3]*m).astype(np.uint8)
    Image.fromarray(o).save(f'public/brand/wudayn-fit-{name}.webp',quality=92,method=6)
print('components',n,sorted(sizes.astype(int))[-4:])
U=40/N; top=120
pts=[(seam[r]*U, top+r*U) for r in range(0,N,4)]+[(20,top+40)]
def path(side):
    off=0 if side=='l' else -.14
    d=''.join(f'L{x+off:.2f} {y:.2f}' for x,y in pts)
    return (f'M0 0H20V{top}{d}V280H0Z' if side=='l' else f'M40 0H{20+off:.2f}V{top}{d}V280H40Z')
def uri(side):
    svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="40" height="280" viewBox="0 0 40 280" preserveAspectRatio="none"><path d="{path(side)}"/></svg>'
    return 'url("data:image/svg+xml,'+urllib.parse.quote(svg,safe="/:=' ")+'")'
open('.tmp/tab-fit-masks.txt','w').write(uri('l')+'\n'+uri('r')+'\n')
print(len(uri('l')), seam[::48].round(1))
