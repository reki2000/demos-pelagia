"""Cut the reef photograph (src/r.webp) into parallax layers.

Writes src/b.webp (reef body with the moving corals removed and filled in) and
src/c.webp (atlas of cut-out corals), plus src/layers.json with their placement.
Needs: pip install opencv-contrib-python-headless pillow scipy
"""
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import cv2, numpy as np
from PIL import Image
from scipy import ndimage as nd

root = Path(__file__).resolve().parent.parent / 'src'
img = np.array(Image.open(root / 'r.webp').convert('RGB'))
H, W = img.shape[:2]
PAD = 300
f = img.astype(np.float32) / 255
r, g, b = f[..., 0], f[..., 1], f[..., 2]
hsv = cv2.cvtColor(f, cv2.COLOR_RGB2HSV)
hue, sat, val = hsv[..., 0], hsv[..., 1], hsv[..., 2]
step = lambda x, a, b_: np.clip((x - a) / (b_ - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b_ - a), 0, 1))

def poly(points):
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [np.array(points, np.int32)], 1)
    return m > 0

def grab(area, likely, unlikely, rounds=5):
    """GrabCut inside `area`, seeded by colour."""
    m = np.full((H, W), cv2.GC_BGD, np.uint8)
    m[area] = cv2.GC_PR_BGD
    m[area & likely] = cv2.GC_PR_FGD
    m[area & nd.binary_erosion(likely, iterations=3)] = cv2.GC_FGD
    m[area & unlikely] = cv2.GC_BGD
    ys, xs = np.nonzero(area)
    box = np.s_[max(0, ys.min() - 25):ys.max() + 25, max(0, xs.min() - 25):xs.max() + 25]
    part = m[box].copy()
    cv2.grabCut(img[box][..., ::-1].copy(), part, None, np.zeros((1, 65)), np.zeros((1, 65)), rounds, cv2.GC_INIT_WITH_MASK)
    m[box] = part
    out = ((m == 1) | (m == 3)) & area
    lab, n = nd.label(out)
    if n:
        size = nd.sum(out, lab, range(1, n + 1))
        out = np.isin(lab, 1 + np.flatnonzero(size > max(60, size.max() * .01)))
    return cv2.GaussianBlur(out.astype(np.float32), (0, 0), .9)

blue = (hue > 185) & (hue < 232) & (sat > .6)
purple = ((hue > 232) & (hue < 330)) & (sat > .18) & (val > .24)
orange = ((hue > 18) & (hue < 52)) & (sat > .3) & (val > .36)
pink = ((hue < 26) | (hue > 330)) & (val > .42) & (sat > .15)
green = (hue > 50) & (hue < 178) & (val > .30) & (sat < .72)
red = np.clip(r - np.maximum(g * 1.15, b * 1.0), 0, 1)

pieces = {}
pool = ThreadPoolExecutor(4)
pieces['stagL'] = pool.submit(grab, poly([(0, 85), (45, 88), (110, 145), (190, 165), (212, 215), (232, 245), (268, 350), (262, 378), (205, 392), (130, 402), (60, 372), (0, 372)]), purple, blue & (val > .35))
pieces['branchL'] = pool.submit(grab, poly([(196, 222), (250, 215), (318, 238), (375, 268), (420, 315), (460, 358), (440, 412), (385, 418), (305, 404), (270, 385), (262, 330), (236, 290), (215, 262)]), orange, blue)
pieces['fanL'] = step(red, .10, .30) * cv2.GaussianBlur(poly([(248, 545), (262, 470), (310, 420), (380, 408), (490, 412), (540, 520), (535, 610), (480, 672), (415, 668), (365, 645), (330, 660), (318, 640), (335, 600), (300, 566)]).astype(np.float32), (0, 0), 2)
pieces['anemone'] = pool.submit(grab, poly([(0, 765), (30, 690), (70, 680), (150, 686), (215, 715), (300, 755), (338, 815), (330, 872), (290, 858), (200, 850), (188, 896), (112, 920), (95, 880), (0, 885)]), pink, blue | (val < .12))
pieces['fanR'] = step(r - np.maximum(g * 1.12, b * .8), .015, .12) * cv2.GaussianBlur(poly([(1078, 765), (1096, 690), (1190, 678), (1232, 700), (1268, 780), (1235, 806), (1232, 850), (1150, 850), (1138, 815), (1088, 800)]).astype(np.float32), (0, 0), 2)
pieces['tableA'] = pool.submit(grab, poly([(1255, 640), (1300, 610), (1400, 594), (1500, 596), (1566, 622), (1560, 645), (1480, 664), (1430, 672), (1424, 690), (1372, 692), (1350, 664), (1262, 655)]), green & (val > .36), blue)
pieces['tableB'] = pool.submit(grab, poly([(1172, 676), (1200, 662), (1300, 662), (1364, 680), (1364, 696), (1308, 706), (1300, 728), (1284, 728), (1250, 702), (1190, 696)]), green & (val > .36), blue)
pieces['tableC'] = pool.submit(grab, poly([(1304, 728), (1330, 706), (1420, 694), (1490, 700), (1528, 728), (1512, 752), (1452, 760), (1440, 780), (1408, 778), (1385, 756), (1322, 750)]), green & (val > .36), blue)
pieces['stagR'] = pool.submit(grab, poly([(1500, 560), (1560, 505), (1600, 480), (1671, 480), (1671, 640), (1640, 652), (1612, 640), (1600, 612), (1530, 594)]), (r > b * 1.12) & (r > g * 1.02) & (val > .3), (b > r * 1.35))
pieces['purpleR'] = pool.submit(grab, poly([(1418, 830), (1450, 760), (1530, 740), (1580, 765), (1671, 800), (1671, 940), (1525, 940), (1490, 890), (1432, 890)]), purple, blue & (val > .5))

pieces = {k: v.result() if hasattr(v, 'result') else v for k, v in pieces.items()}
ext = lambda a: np.pad(a, [(0, 0), (PAD, PAD)] + [(0, 0)] * (a.ndim - 2), mode='symmetric')
# Outline of the reef once the corals standing in front of it are gone.
outline = [(0, 352), (90, 372), (180, 380), (235, 362), (275, 372), (318, 408), (338, 470), (372, 545), (405, 560), (432, 505), (462, 474), (500, 452), (545, 456), (575, 462), (620, 478), (612, 520), (660, 532), (700, 560), (705, 620), (728, 640), (750, 690),
           (738, 748), (738, 775), (690, 782), (668, 806), (548, 808), (536, 860), (505, 880), (512, 905), (590, 925), (590, 941), (0, 941)]
right = [(1672, 640), (1610, 632), (1560, 625), (1500, 585), (1470, 566), (1400, 566), (1380, 590), (1375, 640), (1300, 672), (1180, 640), (1150, 630), (1090, 632), (1070, 660), (1062, 690),
         (1010, 700), (1018, 725), (1080, 722), (1100, 770), (1070, 800), (1052, 860), (1070, 892), (1150, 893), (1165, 941), (1672, 941)]
sand = (val > .5) & (hue > 165) & (hue < 215) & (sat < .85)
solid = poly(outline) | poly(right)
seed = nd.binary_erosion(solid, iterations=12)
m = np.where(solid, cv2.GC_PR_FGD, cv2.GC_BGD).astype(np.uint8)
m[seed] = cv2.GC_FGD
edge = solid & ~seed & ((sand & (np.arange(H)[:, None] > 690)) | (blue & (val > .56)))
m[edge] = cv2.GC_PR_BGD
cv2.grabCut(img[..., ::-1].copy(), m, None, np.zeros((1, 65)), np.zeros((1, 65)), 3, cv2.GC_INIT_WITH_MASK)
taken = np.max([nd.maximum_filter(p, 7) for p in pieces.values()], axis=0) > .12
body = ((m == 1) | (m == 3) | (solid & taken))
body = nd.binary_opening(body, iterations=2)
body = nd.binary_fill_holes(body)

# Fill what the corals used to hide, borrowing only from the reef itself.
full, full_body, full_taken = ext(img), ext(body), ext(taken)
hole = full_body & full_taken
usable = full_body & ~full_taken
small = cv2.resize(full, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)
ok = cv2.resize(nd.binary_erosion(usable, iterations=2).astype(np.uint8), (small.shape[1], small.shape[0]), interpolation=cv2.INTER_NEAREST) > 0
need = cv2.resize(hole.astype(np.uint8), (small.shape[1], small.shape[0]), interpolation=cv2.INTER_NEAREST) > 0

def quilt(src, ok, need, size=23, seed=5):
    """Greedy exemplar fill: copy best matching patches inward from the rim."""
    rng = np.random.default_rng(seed)
    out = src.astype(np.float32).copy(); known = ok.copy(); todo = need & ~ok
    half = size // 2; h, w = known.shape
    whole = nd.minimum_filter(ok.astype(np.uint8), size, mode='constant') > 0
    sy, sx = np.nonzero(whole)
    keep = rng.permutation(len(sy))[:26000]; sy, sx = sy[keep], sx[keep]
    feather = np.outer(np.hanning(size + 2)[1:-1], np.hanning(size + 2)[1:-1])[..., None]
    while todo.any():
        score = nd.uniform_filter(known.astype(np.float32), size) * todo
        y, x = np.unravel_index(score.argmax(), score.shape)
        if score[y, x] <= 0: break
        y = int(np.clip(y, half, h - half - 1)); x = int(np.clip(x, half, w - half - 1))
        win = np.s_[y - half:y + half + 1, x - half:x + half + 1]
        mask = known[win]; yy, xx = np.nonzero(mask)
        pick = rng.permutation(len(yy))[:70]; yy, xx = yy[pick], xx[pick]
        near = np.flatnonzero(np.abs(sy - y) < 130)
        ref = out[win][yy, xx]
        cand = out[sy[near, None] - half + yy, sx[near, None] - half + xx]
        err = ((cand - ref) ** 2).mean((1, 2))
        best = near[rng.choice(np.argsort(err)[:3])]
        patch = out[sy[best] - half:sy[best] + half + 1, sx[best] - half:sx[best] + half + 1]
        blend = np.where(mask[..., None], (feather * .5) * (todo[win] | ~ok[win])[..., None], 1)
        out[win] = out[win] * (1 - blend) + patch * blend
        known[win] = True; todo[win] = False
    return out

filled = quilt(small, ok, need)
filled = cv2.resize(filled, (full.shape[1], H), interpolation=cv2.INTER_CUBIC)
w = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 1.5)[..., None]
clean = full * (1 - w) + np.clip(filled, 0, 255) * .84 * w

# Let the mirrored margins slope down to the sand in a broken line.
x = np.arange(full.shape[1]); yy = np.arange(H)[:, None]
away = np.maximum(PAD - x, x - (W + PAD - 1)).clip(0) / PAD
lump = 60 * np.sin(x * .037) + 34 * np.sin(x * .09 + 1) + 13 * np.sin(x * .23) + 6 * np.sin(x * .6)
base = np.where(x < W / 2, 350, 620)
top = base + (H - base) * away ** 1.5 + lump * np.clip(away * 5, 0, 1)
full_body = full_body & ((away == 0) | (yy > top))
alpha = cv2.GaussianBlur(nd.binary_erosion(full_body, iterations=1).astype(np.float32), (0, 0), 1.1)
# Spread interior colour across the edge so filtering never picks up the backdrop.
def bleed(rgb, a, cut=.9):
    idx = nd.distance_transform_edt(a < cut, return_distances=False, return_indices=True)
    return rgb[tuple(idx)]
clean = bleed(clean, alpha)

# Each column stands on the sand where its lowest reef pixel meets it.
foot = np.where(full_body.any(0), H - 1 - full_body[::-1].argmax(0), 0)
foot = np.where(away > 0, H - 1, foot)
rgba = np.dstack([clean, alpha * 255]).round().clip(0, 255).astype(np.uint8)
Image.fromarray(rgba).save(root / 'b.webp', quality=80, alpha_quality=80, method=6, exact=False)

# Far mounds: mostly haze, so a soft hand-drawn matte is enough.
far = {'farL': [(600, 700), (610, 500), (640, 470), (700, 478), (708, 512), (752, 508), (800, 512), (826, 560), (836, 600), (880, 580), (905, 582), (945, 610), (968, 640), (968, 652), (890, 666), (840, 700)],
       'farR': [(960, 662), (975, 624), (1010, 575), (1030, 545), (1080, 506), (1120, 504), (1165, 520), (1190, 545), (1220, 540), (1290, 552), (1330, 525), (1385, 520), (1430, 545), (1500, 560), (1530, 590), (1480, 590), (1380, 592), (1290, 604), (1235, 640), (1100, 668)]}
for k, pts in far.items():
    a = cv2.GaussianBlur(poly(pts).astype(np.float32), (0, 0), 6)
    low = max(y for _, y in pts)
    pieces[k] = np.clip(a * 1.5 - .25, 0, 1) * step(low - np.arange(H)[:, None], 0, 45)

cells, x0, y0, row = {}, 4, 4, 0
sheet = np.zeros((2048, 2048, 4), np.uint8)
for name, a in sorted(pieces.items(), key=lambda kv: -np.ptp(np.nonzero(kv[1] > .1)[0])):
    a = ext(a); mirrored = name in ('stagL', 'anemone', 'stagR', 'purpleR')
    span = np.arange(a.shape[1])
    if mirrored:
        limit = 170 if name != 'anemone' else 210
        a = a * ((span > PAD - limit) if name in ('stagL', 'anemone') else (span < W + PAD + limit))
        # Round off the mirrored end so it never shows a straight cut.
        rows = np.arange(H)[:, None]
        hit = np.nonzero((a > .3).any(1))[0]; mid, tall = hit.max(), np.ptp(hit) + 1
        out_ = np.maximum(PAD - span, span - (W + PAD - 1)).clip(0)[None]
        rim = limit * np.sqrt(np.clip(1 - ((mid - rows) / tall) ** 2, 0, 1)) - 14 - 12 * np.sin(rows * .23) - 9 * np.sin(rows * .57)
        a = a * np.where(out_ > 0, step(rim - out_, 0, 7), 1)
    else:
        a = a * ((span >= PAD) & (span < W + PAD))
    ys, xs = np.nonzero(a > .1)
    l, t, rr, bb = max(0, xs.min() - 5), max(0, ys.min() - 5), min(a.shape[1], xs.max() + 6), min(H, ys.max() + 6)
    crop = bleed(ext(img)[t:bb, l:rr], a[t:bb, l:rr], .8)
    cw, ch = rr - l, bb - t
    if x0 + cw + 4 > 2048: x0, y0, row = 4, y0 + row + 8, 0
    sheet[y0:y0 + ch, x0:x0 + cw] = np.dstack([crop, a[t:bb, l:rr] * 255]).astype(np.uint8)
    cells[name] = dict(atlas=[int(q) for q in (x0, y0, cw, ch)], photo=[int(q) for q in (l - PAD, t, cw, ch)])
    x0 += cw + 8; row = max(row, ch)
used = 1 << int(np.ceil(np.log2(y0 + row + 4)))
Image.fromarray(sheet[:used]).save(root / 'c.webp', quality=82, alpha_quality=85, method=6)
ks = list(range(0, full.shape[1], 12))
smooth = nd.median_filter(foot, 41)
json.dump(dict(width=W, height=H, pad=PAD, atlas=[2048, used], cells=cells, foot=[int(smooth[k]) for k in ks], footStep=12), open(root / 'layers.json', 'w'))
print(used, {k: v['photo'] for k, v in cells.items()})
