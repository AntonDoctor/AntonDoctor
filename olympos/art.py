"""Klipper ut figurerna ur de tre arken (3x3, magenta bakgrund) och sparar webp.
Kör: python3 art.py <mapp med ark1.jpg ark2.jpg ark3.jpg plan.png titel.png>"""
import sys, pathlib
import numpy as np
from PIL import Image
from scipy import ndimage as nd
src, out = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).parent / 'img'
SHEETS = [
    'hoplit orakel valnad hippokamp stymfal bronstjur guldhund siren harpya',
    'atalante kyklop kerberos pegasos medusa triton artemis erinys talos',
    'herakles minotauros skylla hermes zeus hades vildsvin kentaur hydra']
for n, names in enumerate(SHEETS, 1):
    if not (src / f'ark{n}.jpg').exists(): continue
    a = np.asarray(Image.open(src / f'ark{n}.jpg').convert('RGB')).astype(float); S = a.shape[0]
    key = np.median(np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3)]), axis=0)
    mag = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]; kmag = min(key[0], key[2]) - key[1]
    al = np.clip(1.12 - 1.25 * np.clip(mag / kmag, 0, 1), 0, 1); al[al < .12] = 0
    rgb = np.clip((a - (1 - al[..., None]) * key) / np.maximum(al[..., None], .2), 0, 255)
    lab, k = nd.label(nd.binary_dilation(al > .3, iterations=max(1, S // 300)))
    com = nd.center_of_mass(al > .3, lab, range(1, k + 1)); size = nd.sum(al > .3, lab, range(1, k + 1))
    cell = [min(2, int(y * 3 / S)) * 3 + min(2, int(x * 3 / S)) for y, x in com]
    for i, name in enumerate(names.split()):
        ids = [j + 1 for j in range(k) if cell[j] == i and size[j] > S * S / 40000]
        m = np.isin(lab, ids); ys, xs = np.where(m & (al > .2)); box = np.s_[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        if name == 'zeus':  # skenet runt blixten blir rosa mot magentan: ta bort det och gör blixten guldvit
            yy, xx = (np.arange(S)[:, None] - ys.min()) / np.ptp(ys), (np.arange(S)[None] - xs.min()) / np.ptp(xs)
            glow = ((yy < .19) & (xx < .33)) | ((xx < .1) & (yy < .42)) | ((yy < .27) & (xx < .15))
            al = np.where((yy < .42) & (xx < .36) & (rgb[..., 2] > rgb[..., 1] * 1.04) & (rgb[..., 0] > 150), 0, al)
            lum = rgb[..., 1:2] / 255; rgb = np.where(glow[..., None], np.dstack([np.full(lum.shape, 255), 205 + 50 * lum, 120 + 135 * lum]), rgb); al = np.where(glow, np.clip((a[..., 1] - 150) / 50, 0, 1), al)
        im = Image.fromarray(np.dstack([rgb, al * m * 255])[box].astype('uint8'), 'RGBA'); im.thumbnail((340, 340), Image.LANCZOS)
        im.save(out / f'{name}.webp', quality=86, method=6)
for name in ('plan', 'titel'):  # renderade ur spelets egen 3D-scen
    if (src / f'{name}.png').exists(): Image.open(src / f'{name}.png').convert('RGB').save(out / f'{name}.webp', quality=82, method=6)

# Tillfälliga medaljonger för figurer som ännu saknar bild
from PIL import ImageDraw, ImageFont
TEMP = dict(atalante='ΑΤΑ', kyklop='ΚΥΚ', kerberos='ΚΕΡ', pegasos='ΠΗΓ', medusa='ΜΕΔ', triton='ΤΡΙ', artemis='ΑΡΤ', erinys='ΕΡΙ', talos='ΤΑΛ')
for name, txt in TEMP.items():
    if (out / f'{name}.webp').exists(): continue
    Z = 680; im = Image.new('RGBA', (Z, Z)); d = ImageDraw.Draw(im)
    for r, c in ((330, '#3a1d12'), (318, '#c98a3c'), (286, '#5c2f18'), (276, '#b9532b')): d.ellipse([Z / 2 - r, Z / 2 - r, Z / 2 + r, Z / 2 + r], fill=c)
    for k in range(28):
        t = k * np.pi / 14; x, y = Z / 2 + 302 * np.cos(t), Z / 2 + 302 * np.sin(t); d.ellipse([x - 9, y - 9, x + 9, y + 9], fill='#f3cf85')
    d.text((Z / 2, Z / 2), txt, font=ImageFont.truetype('DejaVuSerif-Bold.ttf', 205), fill='#1f1412', anchor='mm')
    im = im.resize((250, 250), Image.LANCZOS); ut = Image.new('RGBA', (270, 340)); ut.paste(im, (10, 90)); ut.save(out / f'{name}.webp', quality=86)
