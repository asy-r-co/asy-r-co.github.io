from pathlib import Path

# Generated assets are rebuilt automatically by the optimize-images workflow.
# Keep this script deterministic so the generated files can be reproduced.
from PIL import Image, ImageDraw, ImageFont, ImageOps
import pillow_avif  # Registers AVIF support with Pillow.

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
source = ROOT / ".github" / "source-assets" / "hero-architecture.png"
hero = Image.open(source).convert("RGB")

# Rebuild the 128x128 PNG favicon from the verified 48x48 source.
# The existing 128px file has a damaged PLTE chunk (invalid PNG CRC).
favicon_source = ROOT / "favicon-48x48.png"
favicon = Image.open(favicon_source).convert("RGBA")
favicon.resize((128, 128), Image.Resampling.LANCZOS).save(ROOT / "favicon.png", "PNG", optimize=True)

# Generate truthful responsive candidates based on the source image's real width.
# Keep the largest candidate's existing filename for backwards compatibility.
for width in (640, 960, hero.width):
    variant = hero.copy()
    if variant.width > width:
        height = round(variant.height * width / variant.width)
        variant = variant.resize((width, height), Image.Resampling.LANCZOS)
    filename = "hero-architecture.webp" if width == hero.width else f"hero-architecture-{width}.webp"
    variant.save(ASSETS / filename, "WEBP", quality=80, method=6)
    avif_filename = "hero-architecture.avif" if width == hero.width else f"hero-architecture-{width}.avif"
    variant.save(ASSETS / avif_filename, "AVIF", quality=55, speed=6)

# Remove the obsolete 1280px candidate; the source image is 1672px wide.
obsolete = ASSETS / "hero-architecture-1280.webp"
if obsolete.exists():
    obsolete.unlink()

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

# Matching English Open Graph card; same photograph, layout and visual identity.
cover_en = ImageOps.fit(hero, (1200, 630), method=Image.Resampling.LANCZOS, centering=(0.58, 0.5)).convert("RGBA")
cover_en = Image.alpha_composite(cover_en, shade)
draw_en = ImageDraw.Draw(cover_en)
draw_en.rounded_rectangle((78, 185, 86, 450), radius=4, fill=(92, 176, 224, 255))
draw_en.text((116, 205), "A.S.Y.", font=font_bold, fill=(255, 255, 255, 255))
draw_en.text((120, 300), "Realty Company", font=font_regular, fill=(244, 249, 253, 255))
draw_en.text((120, 365), "REAL ESTATE IN VINNYTSIA  ·  25+ YEARS OF EXPERIENCE", font=font_small, fill=(215, 233, 246, 255))
cover_en.convert("RGB").save(ASSETS / "social-preview-en.jpg", "JPEG", quality=88, optimize=True, progressive=True)
print(f"Generated responsive hero WebP + AVIF variants (640px, 960px, {hero.width}px) and Ukrainian/English social preview cards")
