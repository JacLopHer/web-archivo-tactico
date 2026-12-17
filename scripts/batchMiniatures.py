"""Recorte automático por lotes de miniaturas (fondo uniforme → transparente).

Uso:
  python scripts/batchMiniatures.py <carpeta_origen> <carpeta_salida> [--height 272] [--sheet hoja.png]

Cada archivo <slug>.<ext> de origen genera <slug>.png. El fondo se estima con el color
mediano del borde de la imagen y se elimina por inundación desde los bordes; después se
conserva el conjunto de regiones más grande cercano a la figura principal. Revisar siempre
el resultado (hoja de contacto con --sheet) y repetir a mano con cropMiniature.py los casos dudosos.
Requiere: pip install pillow numpy scipy
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

parser = argparse.ArgumentParser()
parser.add_argument('source')
parser.add_argument('output')
parser.add_argument('--height', type=int, default=272)
parser.add_argument('--sheet')
parser.add_argument('--cols', type=int, default=6)
parser.add_argument('--single', action='store_true', help='descarta logos, fichas y grupos (solo figuras más altas que anchas)')
parser.add_argument('--tolerance', type=float, default=38)
args = parser.parse_args()

out_dir = Path(args.output)
out_dir.mkdir(parents=True, exist_ok=True)
results = []


def cut(path: Path):
    source = Image.open(path)
    rgba = source.convert('RGBA')
    if rgba.width > 1400:
        rgba = rgba.resize((1400, round(rgba.height * 1400 / rgba.width)), Image.LANCZOS)
    rgb = np.asarray(rgba.convert('RGB')).astype(float)
    existing = np.asarray(rgba.getchannel('A'))
    if existing.min() < 250:
        alpha_mask = existing > 20
    else:
        edge = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
        background_color = np.median(edge, axis=0)
        distance = np.linalg.norm(rgb - background_color, axis=-1)
        near_bg = distance < args.tolerance
        labels, _ = ndimage.label(near_bg)
        border = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
        background = np.isin(labels, border[border > 0])
        alpha_mask = ~background
    alpha_mask = ndimage.binary_opening(alpha_mask, iterations=1)
    joined = ndimage.binary_dilation(alpha_mask, iterations=max(3, rgb.shape[0] // 120))
    labels, count = ndimage.label(joined)
    if count == 0:
        return None
    sizes = ndimage.sum(alpha_mask, labels, range(1, count + 1))
    keep = labels == (int(np.argmax(sizes)) + 1)
    final = alpha_mask & keep
    final = ndimage.binary_fill_holes(final) | final
    alpha = np.clip(ndimage.gaussian_filter(final.astype(float), 0.8) * 255, 0, 255).astype(np.uint8)
    image = Image.fromarray(np.dstack([rgb.astype(np.uint8), alpha]), 'RGBA')
    bounds = image.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    if not bounds:
        return None
    image = image.crop(bounds)
    width = max(1, round(image.width * args.height / image.height))
    return image.resize((width, args.height), Image.LANCZOS)


for path in sorted(Path(args.source).iterdir()):
    if path.suffix.lower() not in {'.png', '.jpg', '.jpeg', '.webp'}:
        continue
    try:
        result = cut(path)
    except Exception as error:  # noqa: BLE001
        print(f'{path.name}: ERROR {error}')
        continue
    if result is None:
        print(f'{path.name}: sin figura')
        continue
    result.save(out_dir / f'{path.stem}.png', optimize=True)
    if args.single:
        alpha = np.asarray(result.getchannel('A')) > 40
        if result.width / result.height > 0.95 or alpha.mean() > 0.72:
            print(f'{path.stem}: descartada (no parece una figura individual)')
            (out_dir / f'{path.stem}.png').unlink()
            continue
    results.append((path.stem, result))
    print(f'{path.stem}: {result.width}x{result.height}')

if args.sheet and results:
    cols, cell_w, cell_h = args.cols, 200, 230
    rows = (len(results) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * cell_w, rows * cell_h), (38, 48, 62))
    draw = ImageDraw.Draw(sheet)
    for index, (name, image) in enumerate(results):
        thumb = image.copy()
        thumb.thumbnail((cell_w - 10, cell_h - 30))
        x, y = (index % cols) * cell_w, (index // cols) * cell_h
        draw.text((x + 4, y + 3), name[:40], fill=(255, 235, 120))
        sheet.paste(thumb, (x + (cell_w - thumb.width) // 2, y + 20), thumb)
    sheet.save(args.sheet)
