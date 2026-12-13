# 앱 아이콘 생성: 남색 바탕, 금색 공(命) 둘레에 오행 다섯 색 공
import math, os
from PIL import Image, ImageDraw, ImageFont
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'android/app/src/main/res')
BG = (27, 36, 64)
EL = [(63, 143, 91), (210, 80, 58), (233, 180, 60), (236, 236, 240), (58, 110, 168)]  # 목 화 토 금 수
FONT = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'

def ball(d, cx, cy, r, col):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
    hl = tuple(min(255, int(c + (255 - c) * 0.45)) for c in col)
    d.ellipse([cx - r * 0.55, cy - r * 0.62, cx - r * 0.05, cy - r * 0.2], fill=hl)

def foreground(size, scale=1.0):
    """투명 배경의 전경. 내용은 가운데 원(지름 = size*0.58*scale) 안에 둔다."""
    S = size * 4
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    c = S / 2; R = S * 0.29 * scale
    for i, col in enumerate(EL):
        a = math.radians(-90 + i * 72)
        ball(d, c + R * 0.78 * math.cos(a), c + R * 0.78 * math.sin(a), R * 0.27, col)
    gr = R * 0.5
    d.ellipse([c - gr - S * 0.012, c - gr - S * 0.012, c + gr + S * 0.012, c + gr + S * 0.012], fill=BG)
    ball(d, c, c, gr, (240, 190, 60))
    f = ImageFont.truetype(FONT, int(gr * 1.25))
    bb = d.textbbox((0, 0), '命', font=f)
    d.text((c - (bb[0] + bb[2]) / 2, c - (bb[1] + bb[3]) / 2), '命', font=f, fill=(60, 36, 8))
    return im.resize((size, size), Image.LANCZOS)

def legacy(size, round_=False):
    S = size * 4
    bg = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(bg)
    if round_: d.ellipse([0, 0, S - 1, S - 1], fill=BG)
    else: d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.2), fill=BG)
    fg = foreground(S, scale=1.45)
    bg.alpha_composite(fg)
    return bg.resize((size, size), Image.LANCZOS)

DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for name, k in DENS.items():
    dst = os.path.join(RES, 'mipmap-' + name); os.makedirs(dst, exist_ok=True)
    foreground(int(108 * k)).save(os.path.join(dst, 'ic_launcher_foreground.png'))
    legacy(int(48 * k)).save(os.path.join(dst, 'ic_launcher.png'))
    legacy(int(48 * k), True).save(os.path.join(dst, 'ic_launcher_round.png'))
legacy(512).save(os.path.join(ROOT, 'assets/icon-512.png'))
# 적응형 아이콘 미리보기(원형 마스크)
p = Image.new('RGBA', (432, 432), BG + (255,)); p.alpha_composite(foreground(432))
m = Image.new('L', (432, 432), 0); ImageDraw.Draw(m).ellipse([72, 72, 360, 360], fill=255)
out = Image.new('RGBA', (432, 432), (245, 240, 230, 255)); out.paste(p, (0, 0), m); out.save('/tmp/icon_adaptive_preview.png')
print('icons written')
