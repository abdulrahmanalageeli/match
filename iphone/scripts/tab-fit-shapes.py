# Cuts the emblem into its two figures along one hand-drawn curve, and prints the two
# shaped edges used by src/mobile/tabFit.css. The curve runs past the end of his agal,
# between the two faces, through the heart and the knot, and down to the emblem's point.
# Run from iphone/: python3 scripts/tab-fit-shapes.py  (needs Pillow and numpy).
# Paste .tmp/tab-fit-masks.txt into --nf-fit-left and --nf-fit-right.
from PIL import Image
import numpy as np, urllib.parse, os

# Cubic Bezier segments in emblem units (0..1, y down). Tangents are continuous at each joint.
SEAM = [
    [(0.5, 0.0), (0.5, 0.1), (0.51, 0.17), (0.51, 0.255)],
    [(0.51, 0.255), (0.51, 0.36), (0.482, 0.5), (0.487, 0.64)],
    [(0.487, 0.64), (0.49, 0.69), (0.44, 0.695), (0.424, 0.75)],
    [(0.424, 0.75), (0.412, 0.79), (0.43, 0.84), (0.432, 1.0)],
]

def point(segment, t):
    p0, c1, c2, p1 = (np.array(p) for p in segment); u = 1 - t
    return u**3 * p0 + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t**3 * p1

source = 'public/brand/wudayn-emblem-v2.png'
image = Image.open(source).convert('RGBA'); N = image.size[0]
samples = np.concatenate([[point(s, t) for t in np.linspace(0, 1, 400)] for s in SEAM])
seam = np.interp(np.arange(N) + .5, samples[:, 1] * N, samples[:, 0] * N)  # x of the curve on each pixel row
xs = np.arange(N)[None, :] + .5
his = np.clip(seam[:, None] - xs + .5, 0, 1)  # antialiased by the curve's sub-pixel position
for name, weight in (('him', his), ('her', 1 - his)):
    out = np.array(image); out[:, :, 3] = (out[:, :, 3] * weight).astype(np.uint8)
    Image.fromarray(out).save(f'public/brand/wudayn-fit-{name}.webp', quality=92, method=6)

# The masks: a 40-unit-wide tile, the emblem occupying y 120..160, straight above and below.
W, TOP, H = 40, 120, 280
def to_svg(x, y, shift): return f'{x * W + shift:.3f} {TOP + y * W:.3f}'
def curve(shift):
    return ''.join('C' + ' '.join(to_svg(x, y, shift) for x, y in s[1:]) for s in SEAM)
end = SEAM[-1][-1][0] * W
left = f'M0 0H{W/2}V{TOP}{curve(0)}V{H}H0Z'
right = f'M{W} 0H{W/2 - .14:.2f}V{TOP}{curve(-.14)}V{H}H{W}Z'
def uri(path):
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" '
           f'preserveAspectRatio="none"><path d="{path}"/></svg>')
    return 'url("data:image/svg+xml,' + urllib.parse.quote(svg, safe="/:=' ") + '")'
os.makedirs('.tmp', exist_ok=True)
open('.tmp/tab-fit-masks.txt', 'w').write(uri(left) + '\n' + uri(right) + '\n')
print('bottom of the seam sits', round((.5 - SEAM[-1][-1][0]) * 100, 1), '% of the emblem left of centre')
