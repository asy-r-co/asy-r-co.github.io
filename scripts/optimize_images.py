from pathlib import Path\n\n# Generated assets are rebuilt automatically by the optimize-images workflow.\n# Keep this script deterministic so the generated files can be reproduced.
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
source = ASSETS / "hero-architecture.png"
hero = Image.open(source).convert("RGB")

# Keep the original PNG and publish a responsive WebP.
webp = hero.copy()
webp.thumbnail((1920, 1920), Image.Resampling.LANCZOS)
webp.save(ASSETS / "hero-architecture.webp", "WEBP", quality=80, method=6)

# Exact 1200x630 Open Graph sharing card.
cover = ImageOps.fit(hero, (1200, 630), method=Image.Resampling.LANCZOS, centering=(0.58, 0.5)).convert("RGBA")
shade = Image.new("RGBA", cover.size, (0, 0, 0, 0))
pixels = shade.load()
for x in range(760):
    alpha = int(205 * (1 - x / 900))
    for y in range(630):
        pixels[x, y] = (8, 35, 58, alpha)
cover = Image.alpha_composite(cover, shade)
draw = ImageDraw.Draw(cover)
font_dir = Path("/usr/share/fonts/truetype/dejavu")
font_bold = ImageFont.truetype(str(font_dir / "DejaVuSans-Bold.ttf"), 68)
font_regular = ImageFont.truetype(str(font_dir / "DejaVuSans.ttf"), 28)
font_small = ImageFont.truetype(str(font_dir / "DejaVuSans.ttf"), 20)
draw.rounded_rectangle((78, 185, 86, 450), radius=4, fill=(92, 176, 224, 255))
draw.text((116, 205), "А.С.Ю.", font=font_bold, fill=(255, 255, 255, 255))
draw.text((120, 300), "Ріелторська Компанія", font=font_regular, fill=(244, 249, 253, 255))
draw.text((120, 365), "НЕРУХОМІСТЬ У ВІННИЦІ  ·  25+ РОКІВ ДОСВІДУ", font=font_small, fill=(215, 233, 246, 255))
cover.convert("RGB").save(ASSETS / "social-preview.jpg", "JPEG", quality=88, optimize=True, progressive=True)
print("Generated hero-architecture.webp and social-preview.jpg")
