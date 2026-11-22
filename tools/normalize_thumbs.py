#!/usr/bin/env python3
"""One-time card-art normalization for SAGE ARCADE.

Backs up every original thumb to web/thumbs/_orig/ (untouched), then grades each
image onto a uniform art-deco bed:
  1. grayscale
  2. per-image brightness pulled toward a fixed target mean (clamped, so moody
     shots stay moody but blinding multi-panel shots are pulled down)
  3. mild autocontrast (cutoff=1) + slight contrast gain
  4. saved as JPEG q90

Re-run any time; originals are never overwritten. To restore, copy _orig/* back.

Usage:  python tools/normalize_thumbs.py
"""
import os, shutil
from PIL import Image, ImageOps, ImageEnhance, ImageStat

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THUMBS = os.path.join(ROOT, "web", "thumbs")
ORIG = os.path.join(THUMBS, "_orig")
TARGET_MEAN = 108.0   # 0-255 bed target
MIN_SCALE, MAX_SCALE = 0.65, 1.7

def grade(im: Image.Image) -> Image.Image:
    im = im.convert("L")
    im = ImageOps.autocontrast(im, cutoff=1)
    m = ImageStat.Stat(im).mean[0]
    if m > 1:
        scale = max(MIN_SCALE, min(MAX_SCALE, TARGET_MEAN / m))
        im = im.point(lambda v, s=scale: max(0, min(255, int(v * s))))
    im = ImageEnhance.Contrast(im).enhance(1.04)
    return im.convert("RGB")

def main():
    changed = skipped = 0
    os.makedirs(ORIG, exist_ok=True)
    if not os.path.isdir(ORIG) or not os.listdir(ORIG):
        # first run ever — snapshot current art, then grade from the snapshot
        for name in sorted(os.listdir(THUMBS)):
            src = os.path.join(THUMBS, name)
            if os.path.isfile(src) and name.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
                shutil.copy2(src, os.path.join(ORIG, name))
    for name in sorted(os.listdir(ORIG)):
        src, dst = os.path.join(ORIG, name), os.path.join(THUMBS, name)
        if not os.path.isfile(src) or not name.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
            continue
        try:
            im = Image.open(src)
            before = ImageStat.Stat(im.convert("L")).mean[0]
            out = grade(im)
            after = ImageStat.Stat(out.convert("L")).mean[0]
            out.save(dst, "JPEG", quality=90)
            changed += 1
            print(f"normalized {name:32s} mean {before:6.1f} -> {after:6.1f}")
        except Exception as e:
            skipped += 1
            print(f"skipped {name}: {e}")
    print(f"done — {changed} normalized, {skipped} skipped; originals safe in {ORIG}")

if __name__ == "__main__":
    main()