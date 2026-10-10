from pathlib import Path
from shutil import copyfile
from PIL import Image, ImageDraw, ImageFilter

root = Path(__file__).resolve().parent.parent
source = Image.open(root / "icon.png").convert("RGBA")

# The supplied artwork is 1254px square. Crop the central rounded Muse tile,
# then use an antialiased rounded mask so Windows never renders a square icon.
scale = source.width / 1254
box = tuple(round(value * scale) for value in (145, 140, 1110, 1105))
tile = source.crop(box).resize((1024, 1024), Image.Resampling.LANCZOS)
mask_large = Image.new("L", (4096, 4096), 0)
draw = ImageDraw.Draw(mask_large)
draw.rounded_rectangle((10, 10, 4086, 4086), radius=900, fill=255)
mask = mask_large.resize((1024, 1024), Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(.25))
tile.putalpha(mask)

(root / "public").mkdir(exist_ok=True)
(root / "src-tauri" / "icons").mkdir(parents=True, exist_ok=True)

tile.save(root / "public" / "avatar.png", optimize=True)
tile.save(root / "public" / "icon.png", optimize=True)
tile.save(root / "src-tauri" / "icons" / "icon.ico", format="ICO", sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)])
tile.resize((32, 32), Image.Resampling.LANCZOS).save(root / "src-tauri" / "icons" / "32x32.png")
tile.resize((128, 128), Image.Resampling.LANCZOS).save(root / "src-tauri" / "icons" / "128x128.png")
tile.resize((256, 256), Image.Resampling.LANCZOS).save(root / "src-tauri" / "icons" / "128x128@2x.png")
tile.save(root / "src-tauri" / "icons" / "icon.png")

if (root / "cover.png").exists():
    copyfile(root / "cover.png", root / "public" / "cover.png")

print("Prepared rounded transparent Muse icon from icon.png, generated .ico and all platform icons.")
