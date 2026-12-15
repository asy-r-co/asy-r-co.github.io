from pathlib import Path
from tempfile import TemporaryDirectory
from PIL import Image, ImageChops, ImageStat
import pillow_avif  # Registers AVIF support with Pillow.

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
SOURCE = ROOT / ".github" / "source-assets" / "hero-architecture.png"
WIDTHS = (640, 960, 1672)
QUALITIES = (45, 50, 55, 60)

source = Image.open(SOURCE).convert("RGB")
print("AVIF EXPERIMENT — no production HTML/CSS is changed")
print(f"Source: {source.width}x{source.height}, {SOURCE.stat().st_size:,} bytes")
print("width,quality,avif_bytes,webp_bytes,savings_vs_webp,rmse_vs_source")

with TemporaryDirectory(prefix="avif-test-") as temp:
    temp_dir = Path(temp)
    for width in WIDTHS:
        height = round(source.height * width / source.width)
        reference = source.resize((width, height), Image.Resampling.LANCZOS) if source.width != width else source.copy()
        webp_name = "hero-architecture.webp" if width == source.width else f"hero-architecture-{width}.webp"
        webp_path = ASSETS / webp_name
        if not webp_path.exists():
            raise FileNotFoundError(f"Missing WebP comparison file: {webp_path}")
        webp_bytes = webp_path.stat().st_size
        for quality in QUALITIES:
            output = temp_dir / f"hero-{width}-q{quality}.avif"
            reference.save(output, format="AVIF", quality=quality, speed=6)
            with Image.open(output) as decoded:
                decoded.load()
                if decoded.size != reference.size:
                    raise RuntimeError(f"Unexpected dimensions in {output}: {decoded.size}")
                decoded_rgb = decoded.convert("RGB")
            diff = ImageChops.difference(reference, decoded_rgb)
            channel_rms = ImageStat.Stat(diff).rms
            rmse = (sum(v * v for v in channel_rms) / 3) ** 0.5
            avif_bytes = output.stat().st_size
            saving = (1 - avif_bytes / webp_bytes) * 100
            print(f"{width},{quality},{avif_bytes},{webp_bytes},{saving:.1f}%,{rmse:.3f}")
print("PASS: all AVIF files encoded, decoded and dimension-checked.")
