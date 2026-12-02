"""Size the bundled copy of large illustrations for phone and tablet displays."""
from pathlib import Path
from PIL import Image

public = Path("android/app/src/main/assets/public")
assets = public / "assets"
for path in (assets / "media").rglob("*.png"):
    if path.stat().st_size < 1_000_000:
        continue
    with Image.open(path) as source:
        if max(source.size) <= 1280 or getattr(source, "is_animated", False):
            continue
        source.thumbnail((1280, 1280), Image.Resampling.LANCZOS)
        source.save(path)
# The source project includes internal planning documents among its public files.
# They aren't referenced by the app or needed in a Play download.
for path in public.rglob("*.docx"):
    path.unlink()
for filename in ("Updates .pdf", "Spellful_Website_Upgrade_Requirements.pdf"):
    (public / "data" / filename).unlink(missing_ok=True)
