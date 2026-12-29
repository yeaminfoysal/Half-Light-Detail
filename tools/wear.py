"""python tools/wear.py [truck suv interior]
Turns the clean photos in photos/ into matching "before" pictures and writes both halves of each pair to public/img.
Nothing moves between the halves: the wear is painted onto the clean photo, so the tape lines up exactly."""
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter as blur, binary_closing, binary_opening

W, H = 1536, 864
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)

def load(name): return np.asarray(Image.open(f'photos/{name}.png').convert('RGB').resize((W, H)), np.float32) / 255
def soft(a, s): return np.dstack([blur(a[..., i], s) for i in range(3)])
def poly(*shapes, minus=(), feather=1.2):
    m = Image.new('L', (W, H)); d = ImageDraw.Draw(m)
    for s in shapes: d.polygon(s, fill=255)
    for s in minus: d.polygon(s, fill=0)
    return blur(np.asarray(m, np.float32) / 255, feather)
def noise(rng, *sizes):
    n = sum(blur(rng.standard_normal((H, W)).astype(np.float32), s) * s * (0.6 ** i) for i, s in enumerate(sizes)); return (n - n.mean()) / n.std()
def spot(x, y, rx, ry, turn=0.0):
    c, s = np.cos(turn), np.sin(turn); dx, dy = XX - x, YY - y
    return np.hypot((dx * c + dy * s) / rx, (dy * c - dx * s) / ry)
def grip(x0, y0, x1, y1, cup):
    """Outline of a door handle: the bar plus the rounded cup behind it."""
    cx, cy = (x0 + x1) / 2 + cup[0], (y0 + y1) / 2 + cup[1]
    return [(x0, y0 + 4), (x0 + 6, y0), (x1 - 4, y0), (x1, y1 - 4), (x1 - 6, y1), (x0 + 4, y1)], [(cx + cup[2] * np.cos(t), cy + cup[3] * np.sin(t)) for t in np.linspace(0, 6.1, 20)]
def tidy(a, *hubs):
    """Wheel centers came out with scribbles that look like a badge. Smooth them away."""
    for x, y, r in hubs: m = np.clip((r - np.hypot(XX - x, YY - y)) / 4, 0, 1)[..., None]; a = a * (1 - m) + soft(a, 9) * m
    return a
def save(a, name): Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((1600, 900), Image.LANCZOS).save(f'public/img/pair-{name}.webp', quality=84, method=6)

def swirls(a, mask, light, tint, seed, reach=165, squash=0.86):
    """Hairline scratches only show where they run across the light, so they gather in rings around it."""
    rng = np.random.default_rng(seed); K = 3
    lum = a.mean(2); glow = blur(np.clip(lum - blur(lum, 26), 0, 1) * mask, 13); glow /= glow.max()
    lines = []
    for _ in range(15000):                                   # rings around the inspection lamp
        r, t = 7 + rng.gamma(1.55, reach * 0.5), rng.uniform(0, 2 * np.pi); x, y = light[0] + r * np.cos(t), light[1] + r * np.sin(t) * squash
        lines.append((x, y, np.arctan2(np.cos(t) * squash, -np.sin(t)) + rng.normal(0, 0.17), rng.uniform(8, 20 + r * 0.24), rng.normal(0, 0.007) + 0.55 / max(r, 30), rng.lognormal(-1.1, 0.6) * np.exp(-r / reach) * min(1, 0.45 + r / 90)))
    ys, xs = np.nonzero(glow > 0.05); p = glow[ys, xs]; pick = rng.choice(len(xs), 9000, p=p / p.sum())
    for i in pick:                                           # and a fainter fuzz beside every ceiling light
        lines.append((xs[i] + rng.normal(0, 7), ys[i] + rng.normal(0, 7), rng.uniform(0, np.pi), rng.uniform(6, 26), rng.normal(0, 0.012), rng.lognormal(-1.7, 0.5) * min(1, glow[ys[i], xs[i]] * 2)))
    for _ in range(46):                                      # a few deeper ones a fingernail would catch
        r, t = rng.uniform(25, reach * 1.9), rng.uniform(0, 2 * np.pi); lines.append((light[0] + r * np.cos(t), light[1] + r * np.sin(t) * squash, rng.uniform(0, np.pi), rng.uniform(30, 110), rng.normal(0, 0.002), rng.uniform(0.3, 0.75) * np.exp(-r / (reach * 1.7))))
    sheet = Image.new('L', (W * K, H * K)); d = ImageDraw.Draw(sheet)
    for x, y, ang, length, bend, v in sorted(lines, key=lambda l: l[5]):
        s = np.linspace(-0.5, 0.5, 7) * length; th = ang + bend * s; step = length / 6
        px = x + np.cumsum(np.cos(th)) * step - np.cos(ang) * length / 2; py = y + np.cumsum(np.sin(th)) * step - np.sin(ang) * length / 2
        d.line([(u * K, w * K) for u, w in zip(px, py)], fill=int(min(1, v * 1.25) * 255), width=2)
    marks = np.asarray(sheet.resize((W, H), Image.BOX), np.float32) / 255 * mask
    m = mask[..., None]; crisp = np.clip(a - soft(a, 7), 0, 1); hazy = a - crisp * 0.5 * m + soft(crisp, 5) * 1.5 * m     # worn paint smears the reflections
    d2 = np.hypot(XX - light[0], (YY - light[1]) / squash); bloom = (np.exp(-d2 / 30) * 0.26 + np.exp(-d2 / 130) * 0.11) * mask
    add = np.clip(marks[..., None] * 1.1 * tint + bloom[..., None] * tint + 0.008 * m * tint, 0, 1)
    return 1 - (1 - np.clip(hazy, 0, 1)) * (1 - add)

def truck():
    a = tidy(load('truck'), (478, 671, 25), (1392, 603, 12)); save(a, 'truck-after')
    m = poly([(0, 262), (60, 243), (290, 229), (700, 234), (703, 300), (330, 302), (230, 299), (75, 305), (0, 290)],
             [(318, 305), (703, 302), (712, 312), (790, 306), (1020, 300), (1250, 308), (1510, 333), (1512, 480), (1500, 500), (1480, 440), (1430, 415), (1380, 420), (1345, 455), (1325, 510), (1312, 600), (1235, 590), (720, 630), (700, 640), (690, 560), (670, 480), (620, 415), (560, 385), (480, 382), (400, 405), (340, 440), (318, 455), (300, 400)],
             minus=(*grip(955, 344, 1024, 367, (0, 0, 22, 20)), *grip(1187, 352, 1242, 371, (0, 0, 19, 19)), [(715, 195), (900, 195), (900, 284), (788, 326), (730, 306)]))
    save(swirls(a, m, (800, 413), np.array([0.90, 0.97, 1.0]), 4), 'truck-before')

def suv():
    a = tidy(load('suv'), (806, 764, 22)); save(a, 'suv-after')
    r, g, b = soft(a, 1.5).transpose(2, 0, 1); red = (np.hypot(XX - 838, YY - 406) < 40) | binary_closing(binary_opening((r > 0.09) & (r > g * 1.9) & (r > b * 1.7), iterations=2), iterations=7)
    body = poly([(0, 330), (110, 318), (370, 292), (770, 258), (985, 215), (930, 88), (1060, 88), (1230, 240), (1400, 285), (1450, 520), (1440, 580), (1030, 712), (1030, 640), (960, 520), (860, 470), (740, 475), (640, 545), (580, 680), (20, 600), (0, 480)],
                minus=([(1092, 280), (1450, 280), (1450, 402), (1185, 397)], *grip(227, 356, 310, 381, (-9, 0, 22, 22)), *grip(609, 332, 731, 363, (-3, 2, 32, 28))))
    save(swirls(a, body * blur(red.astype(np.float32), 1.5), (838, 406), np.array([1.0, 0.74, 0.68]), 9), 'suv-before')

def interior():
    a = load('interior'); save(a, 'interior-after'); rng = np.random.default_rng(3); lum = a.mean(2)
    r, g, b = soft(a, 1.2).transpose(2, 0, 1); hide = blur(binary_opening((r > 0.10) & (r - b > r * 0.24) & (r > g * 1.08) & (poly([(862, 405), (900, 405), (920, 480), (890, 480)]) < 0.5), iterations=2).astype(np.float32), 1.6)
    out = a.copy(); big, mid, fine = noise(rng, 60, 24), noise(rng, 16, 6), noise(rng, 2.2, 1)
    # Leather: body oil and jeans dye where people slide in, dirt packed into the seams, a spilled coffee.
    grime = np.clip(0.36 + big * 0.045 + mid * 0.05, 0, 1)
    for x, y, rx, ry, t, v in ((640, 545, 120, 75, 0.2, 0.55), (790, 650, 270, 48, 0.17, 0.6), (870, 560, 150, 60, 0.3, 0.42), (1175, 470, 60, 210, 0.45, 0.6), (1000, 410, 60, 130, 0.3, 0.35), (1230, 110, 130, 80, 0, 0.3), (900, 305, 90, 26, 0, 0.6)):
        grime += 0.62 * v * np.exp(-spot(x, y, rx, ry, t) ** 2) * np.clip(1 + mid * 0.16, 0.2, 2)
    seams = np.clip((blur(lum, 5) - lum) * 16, 0, 1); grime = np.clip(grime + seams * 0.8, 0, 1.25) * hide
    gray = out.mean(2, keepdims=True); out = out + (gray * np.array([1.04, 1.0, 0.95]) - out) * (grime * 0.5)[..., None]; out *= 1 - grime[..., None] * np.array([0.46, 0.43, 0.38])
    ring = spot(845, 545, 62, 30, 0.22) + mid * 0.05; spill = (np.exp(-((ring - 1) / 0.075) ** 2) * 0.55 + (ring < 1) * 0.26 + np.exp(-((spot(930, 590, 26, 13, 0.2) + mid * 0.06 - 1) / 0.13) ** 2) * 0.4) * hide
    out *= 1 - spill[..., None] * np.array([0.55, 0.68, 0.8])
    crack = np.exp(-(noise(rng, 5, 2.5) / 0.055) ** 2) * np.clip(np.exp(-spot(790, 655, 230, 30, 0.17) ** 2) + np.exp(-spot(1150, 500, 38, 160, 0.45) ** 2), 0, 1) * hide; out *= 1 - crack[..., None] * 0.34
    # Floor: dried mud, sand and the outline of a boot.
    floor = poly([(275, 622), (512, 626), (550, 665), (492, 852), (205, 836), (126, 800)], [(300, 470), (545, 455), (545, 560), (550, 622), (290, 620), (215, 525)], [(545, 690), (585, 700), (570, 790), (640, 830), (800, 862), (500, 862)])
    lamp = np.clip(blur(lum, 40) * 3.2, 0.16, 0.5); boot = np.maximum(spot(330, 735, 88, 33, -0.28) < 1, spot(445, 700, 34, 27, -0.28) < 1).astype(np.float32); tread = (np.sin((XX * 0.96 - YY * 0.28) * 0.42) > -0.35).astype(np.float32)
    mud = np.clip((mid * 0.6 + big * 0.5 + fine * 0.3 - 0.9) * 0.9, 0, 1) + blur(boot * tread, 1.3) * np.clip(0.8 + mid * 0.22 + fine * 0.1, 0, 1); mud = np.clip(mud, 0, 1) * floor
    out = out * (1 - mud[..., None] * 0.86) + (np.array([0.66, 0.53, 0.38]) * (lamp * (1 + fine * 0.16))[..., None]) * mud[..., None] * 0.86
    # Dust settles on everything that faces up.
    dust = poly([(108, 128), (165, 52), (275, 24), (398, 26), (432, 58), (380, 62), (250, 112), (138, 166)], [(415, 335), (520, 352), (800, 344), (950, 336), (945, 352), (820, 372), (640, 388), (520, 384)], [(590, 655), (1000, 716), (1160, 662), (1140, 700), (1010, 742), (620, 690)], [(205, 295), (335, 272), (335, 292), (215, 325)], feather=6)
    out += (np.clip(0.10 + mid * 0.010 + fine * 0.024, 0, 1) * dust)[..., None] * np.array([1.0, 0.95, 0.86]) * 1.15
    # Crumbs, grit and dog hair, each with its own small shadow.
    K = 3; grit = Image.new('L', (W * K, H * K)); d = ImageDraw.Draw(grit)
    def scatter(n, x, y, sx, sy, size, slope=0.0):
        for _ in range(n):
            u = rng.normal(0, sx); px, py, s = (x + u) * K, (y + rng.normal(0, sy) + u * slope) * K, rng.gamma(2.2, size / 2.2) * K
            d.polygon([(px + np.cos(t) * s * rng.uniform(0.5, 1), py + np.sin(t) * s * rng.uniform(0.4, 0.8)) for t in np.linspace(0, 5.4, 6)], fill=int(rng.uniform(50, 215)))
    scatter(1100, 330, 730, 120, 62, 0.62); scatter(260, 420, 560, 90, 40, 0.6); scatter(260, 860, 575, 95, 34, 0.55, 0.2); scatter(30, 850, 580, 80, 26, 1.1, 0.2); scatter(230, 985, 590, 12, 44, 0.75, 0.35); scatter(90, 640, 805, 60, 16, 0.7, 0.1)
    for _ in range(170):
        x, y, t, n = rng.normal(850, 130), rng.normal(575, 40), rng.uniform(0, np.pi), rng.uniform(9, 26); s = np.linspace(0, 1, 6); th = t + s * rng.normal(0, 1.3)
        d.line([((x + u) * K, (y + w) * K) for u, w in zip(np.cumsum(np.cos(th)) * n / 6, np.cumsum(np.sin(th)) * n / 9)], fill=int(rng.uniform(70, 150)), width=1)
    where = np.clip(hide + floor + dust, 0, 1); g1 = np.asarray(grit.resize((W, H), Image.BOX), np.float32) / 255 * where
    out *= 1 - np.clip(np.roll(blur(g1, 0.6), (1, 1), (0, 1)) * 0.6, 0, 0.55)[..., None]; light = np.clip(blur(out.mean(2), 12) * 2.0 + 0.06, 0.12, 0.7)
    out = out * (1 - g1[..., None]) + (np.array([0.98, 0.86, 0.68]) * light[..., None]) * g1[..., None]
    save(out, 'interior-before')

for job in sys.argv[1:] or ['truck', 'suv', 'interior']: globals()[job](); print(job, 'done')
