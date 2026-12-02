"""Validate native XCTest PNG attachments and copy the four deliverable captures.

Only reads pixel data. Image composition/encoding happens in the native test,
which also retains the original XCUIScreen PNG for review.
"""
from __future__ import annotations

from collections import Counter
import hashlib
import json
from pathlib import Path
import shutil
import struct
import zlib


ROUTES = {
    "01-home": ("/", "Find your magic. Find your people."),
    "02-tarot": ("/tarot", "Your free tarot reading"),
    "03-moon-calendar": ("/moon-calendar", "Discover Your Moon"),
    "04-spell-library": ("/spells", "What Are You Calling Into Your Life?"),
}


def inspect_png(path: Path, expected_size: tuple[int, int]) -> dict:
    """Check dimensions, opaque RGB encoding, integrity and nonblank pixels."""
    data = path.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("The capture is not a PNG")
    offset, header, compressed, ended = 8, None, bytearray(), False
    while offset < len(data):
        if offset + 12 > len(data):
            raise ValueError("Truncated PNG chunk")
        length = struct.unpack(">I", data[offset:offset + 4])[0]
        kind = data[offset + 4:offset + 8]
        end = offset + 8 + length
        if end + 4 > len(data):
            raise ValueError("Truncated PNG payload")
        payload = data[offset + 8:end]
        crc = struct.unpack(">I", data[end:end + 4])[0]
        if zlib.crc32(kind + payload) & 0xFFFFFFFF != crc:
            raise ValueError("PNG checksum mismatch")
        if kind == b"IHDR":
            header = struct.unpack(">IIBBBBB", payload)
        elif kind == b"IDAT":
            compressed.extend(payload)
        elif kind == b"tRNS":
            raise ValueError("App Store screenshots must not contain transparency")
        offset = end + 4
        if kind == b"IEND":
            ended = True
            break
    if header is None or not ended:
        raise ValueError("PNG has no complete header/end marker")
    width, height, depth, color, compression, filtering, interlace = header
    if (width, height) != expected_size:
        raise ValueError(f"Wrong native size: {width}x{height}; expected {expected_size}")
    if (depth, color, compression, filtering, interlace) != (8, 2, 0, 0, 0):
        raise ValueError("Capture must be noninterlaced, 8-bit RGB PNG with no alpha channel")
    stride = width * 3
    raw = zlib.decompress(compressed)
    if len(raw) != height * (stride + 1):
        raise ValueError("Unexpected decoded PNG size")

    previous = bytearray(stride)
    sample = Counter()
    low, high = 255, 0
    row_step, column_step = max(1, height // 96), max(1, width // 96)
    for y in range(height):
        start = y * (stride + 1)
        filter_type = raw[start]
        row = bytearray(raw[start + 1:start + 1 + stride])
        if filter_type not in (0, 1, 2, 3, 4):
            raise ValueError("Unknown PNG filter")
        if filter_type:
            for i in range(stride):
                left = row[i - 3] if i >= 3 else 0
                up = previous[i]
                upper_left = previous[i - 3] if i >= 3 else 0
                if filter_type == 1:
                    predictor = left
                elif filter_type == 2:
                    predictor = up
                elif filter_type == 3:
                    predictor = (left + up) // 2
                else:
                    estimate = left + up - upper_left
                    a, b, c = abs(estimate - left), abs(estimate - up), abs(estimate - upper_left)
                    predictor = left if a <= b and a <= c else up if b <= c else upper_left
                row[i] = (row[i] + predictor) & 255
        if y % row_step == 0:
            for x in range(0, width, column_step):
                r, g, b = row[x * 3:x * 3 + 3]
                sample[(r // 16, g // 16, b // 16)] += 1
                low, high = min(low, r, g, b), max(high, r, g, b)
        previous = row
    non_dominant = 1 - max(sample.values()) / sum(sample.values())
    if len(sample) < 12 or high - low < 32 or non_dominant < 0.008:
        raise ValueError("Screenshot appears blank or almost uniform")
    return {
        "width": width, "height": height, "pixelCount": width * height,
        "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(),
        "alpha": False, "sampledColorCount": len(sample),
        "nonDominantPixelFraction": round(non_dominant, 5),
    }


def attachment_path(root: Path, attachment: dict) -> Path:
    name = attachment.get("exportedFileName", "")
    if not isinstance(name, str) or not name or Path(name).name != name:
        raise ValueError("Invalid exported attachment filename")
    path = root / name
    if not path.is_file():
        raise ValueError("Exported attachment is missing")
    return path


def collect(attachments: Path, destination: Path, expected_size: tuple[int, int]) -> list[dict]:
    manifest = json.loads((attachments / "manifest.json").read_text())
    images, evidence = {}, {}
    for test in manifest:
        for attachment in test.get("attachments", []):
            name = attachment.get("suggestedHumanReadableName", "")
            for stem in ROUTES:
                # xcresulttool may append an index and UUID to the readable name.
                for prefix, collection in (("app-store-", images), ("readiness-", evidence)):
                    expected = prefix + stem
                    if name == expected or name.startswith(expected + "_") or name.startswith(expected + "."):
                        if stem in collection:
                            raise ValueError(f"Duplicate capture evidence: {stem}")
                        collection[stem] = attachment_path(attachments, attachment)
    destination.mkdir(parents=True, exist_ok=True)
    result, errors = [], []
    for stem, (route, heading) in ROUTES.items():
        try:
            if stem not in images or stem not in evidence:
                raise ValueError("Missing PNG or passing native readiness evidence")
            ready = json.loads(evidence[stem].read_text())
            if (ready.get("route"), ready.get("expectedHeading"), ready.get("assertionsPassed"), ready.get("signedIn")) != (route, heading, True, False):
                raise ValueError("Native page readiness evidence does not match")
            details = inspect_png(images[stem], expected_size)
            if (ready.get("width"), ready.get("height")) != expected_size:
                raise ValueError("Native capture dimensions disagree with the PNG")
            filename = stem + ".png"
            shutil.copyfile(images[stem], destination / filename)
            result.append({"file": filename, "route": route, "readiness": ready, **details})
        except (ValueError, KeyError, OSError, zlib.error) as error:
            errors.append(f"{stem}: {error}")
    if len({item["sha256"] for item in result}) != len(result):
        errors.append("Different routes produced identical PNGs")
    (destination / "validation.json").write_text(json.dumps({"screenshots": result, "errors": errors}, indent=2) + "\n")
    if errors:
        raise ValueError("; ".join(errors))
    return result
