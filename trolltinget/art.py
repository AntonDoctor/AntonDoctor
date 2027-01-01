"""Klipper ut figurerna ur de tre arken (3x3, magenta bakgrund) och sparar webp.
Kör: python3 art.py <mapp med ark1.jpg ark2.jpg ark3.jpg plan.jpg titel.jpg>"""
import sys, pathlib
import numpy as np
from PIL import Image
from scipy import ndimage as nd
src, out = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).parent / 'img'
SHEETS = [
    'tomte vatte alva gast backahast skidlopare dvarg nacken varulv',
    'skogsra bergatroll draug barsark volva havsfru valkyria nattramn runsten',
    'lindorm rimturs kraken loke oden hel ratta ulv drake']
for n, names in enumerate(SHEETS, 1):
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
        im = Image.fromarray(np.dstack([rgb, al * m * 255])[box].astype('uint8'), 'RGBA'); im.thumbnail((340, 340), Image.LANCZOS)
        im.save(out / f'{name}.webp', quality=86, method=6)
for name, w in (('plan', 1920), ('titel', 1920)):
    im = Image.open(src / f'{name}.jpg').convert('RGB'); im.thumbnail((w, w), Image.LANCZOS); im.save(out / f'{name}.webp', quality=80, method=6)
