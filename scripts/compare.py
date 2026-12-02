"""Put each poster crop next to its render: docs/spike/compare-<scene>.png.
Usage: python3 scripts/compare.py [shotsDir]   (after node scripts/shoot.cjs)"""
import sys
from PIL import Image, ImageDraw

d = sys.argv[1] if len(sys.argv) > 1 else 'docs/spike'
for s in ['ring', 'pair']:
    a = Image.open(f'public/reference/{s}.jpg').convert('RGB').resize((800, 800), Image.LANCZOS)
    b = Image.open(f'{d}/render-{s}.png').convert('RGB').resize((800, 800), Image.LANCZOS)
    c = Image.new('RGB', (1620, 840), 'white')
    c.paste(a, (0, 40))
    c.paste(b, (820, 40))
    dr = ImageDraw.Draw(c)
    dr.text((8, 12), 'Poster crop', fill=(60, 50, 70))
    dr.text((828, 12), 'Render (export quality)', fill=(60, 50, 70))
    c.save(f'{d}/compare-{s}.jpg', quality=90)
    print('wrote', f'{d}/compare-{s}.jpg')
