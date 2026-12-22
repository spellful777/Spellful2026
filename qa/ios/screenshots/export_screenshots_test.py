import json
from pathlib import Path
import struct
from tempfile import TemporaryDirectory
import unittest
import zlib

from export_screenshots import ROUTES, collect, inspect_png


SIZE = (32, 48)


def fixture_png(seed=0, blank=False, alpha=False):
    """Small synthetic format fixtures; never shipped as screenshot artifacts."""
    width, height = SIZE
    pixels = bytearray()
    for y in range(height):
        pixels.append(0)
        for x in range(width):
            pixels.extend((14, 13, 26) if blank else ((x * 8 + seed) % 256, (y * 5 + seed) % 256, (x * y + seed) % 256))
            if alpha:
                pixels.append(255)

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6 if alpha else 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(pixels)) + chunk(b"IEND", b"")


class ExportChecks(unittest.TestCase):
    def setUp(self):
        self.temporary = TemporaryDirectory(prefix="spellful-screenshot-validator-")
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)

    def png(self, **options):
        path = self.root / "capture.png"
        path.write_bytes(fixture_png(**options))
        return path

    def attachments(self, duplicate=False):
        rows = []
        for index, (stem, (route, heading)) in enumerate(ROUTES.items()):
            image = stem + ".png"
            ready = stem + ".json"
            (self.root / image).write_bytes(fixture_png(seed=0 if duplicate else index))
            (self.root / ready).write_text(json.dumps({"route": route, "expectedHeading": heading,
                "assertionsPassed": True, "signedIn": False, "width": SIZE[0], "height": SIZE[1]}))
            rows.append({"attachments": [
                {"exportedFileName": image, "suggestedHumanReadableName": "app-store-" + stem + "_1_UUID.png"},
                {"exportedFileName": ready, "suggestedHumanReadableName": "readiness-" + stem + "_1_UUID.json"},
            ]})
        (self.root / "manifest.json").write_text(json.dumps(rows))

    def test_genuine_format_checks_preserve_png_bytes(self):
        path = self.png()
        before = path.read_bytes()
        details = inspect_png(path, SIZE)
        self.assertEqual(details["pixelCount"], SIZE[0] * SIZE[1])
        self.assertFalse(details["alpha"])
        self.assertEqual(path.read_bytes(), before)

    def test_rejects_blank_alpha_wrong_size_and_corrupted_pngs(self):
        for options in ({"blank": True}, {"alpha": True}):
            with self.subTest(options=options), self.assertRaises(ValueError):
                inspect_png(self.png(**options), SIZE)
        with self.assertRaises(ValueError):
            inspect_png(self.png(), (48, 32))
        path = self.png()
        damaged = bytearray(path.read_bytes())
        damaged[45] ^= 1
        path.write_bytes(damaged)
        with self.assertRaises(ValueError):
            inspect_png(path, SIZE)
        path = self.png()
        path.write_bytes(path.read_bytes()[:-12])
        with self.assertRaises(ValueError):
            inspect_png(path, SIZE)

    def test_exports_four_distinct_routes_with_native_readiness(self):
        self.attachments()
        result = collect(self.root, self.root / "output", SIZE)
        self.assertEqual([item["route"] for item in result], [value[0] for value in ROUTES.values()])
        self.assertEqual(len(list((self.root / "output").glob("*.png"))), 4)

    def test_failed_readiness_fails_and_keeps_other_valid_captures(self):
        self.attachments()
        ready = self.root / "02-circles.json"
        evidence = json.loads(ready.read_text())
        evidence["assertionsPassed"] = False
        ready.write_text(json.dumps(evidence))
        with self.assertRaisesRegex(ValueError, "02-circles"):
            collect(self.root, self.root / "output", SIZE)
        self.assertEqual(len(list((self.root / "output").glob("*.png"))), 3)
        self.assertTrue((self.root / "output" / "validation.json").exists())

    def test_duplicate_screens_are_not_accepted_as_different_routes(self):
        self.attachments(duplicate=True)
        with self.assertRaisesRegex(ValueError, "identical PNGs"):
            collect(self.root, self.root / "output", SIZE)

    def test_attachment_cannot_escape_export_directory(self):
        self.attachments()
        path = self.root / "manifest.json"
        manifest = json.loads(path.read_text())
        manifest[0]["attachments"][0]["exportedFileName"] = "../private.png"
        path.write_text(json.dumps(manifest))
        with self.assertRaisesRegex(ValueError, "filename"):
            collect(self.root, self.root / "output", SIZE)


if __name__ == "__main__":
    unittest.main()
