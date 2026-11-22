#!/usr/bin/env python3
"""Screenshot every web game with headless Edge and store arcade-local card art.

Writes web/thumbs/<id>.jpg (1120px wide, JPEG q80). Skips captures that come out
near-black or tiny (SwiftShader failures) — the catalog falls back to its
filename-keyword scan for those. Also converts the hand-picked native shots.
"""
import json, os, subprocess, sys, time
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THUMBS = os.path.join(ROOT, "web", "thumbs")
os.makedirs(THUMBS, exist_ok=True)
QA = os.path.join(ROOT, "qa", "captures")
os.makedirs(QA, exist_ok=True)
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

BUDGET = {
    "noir-last-stand": 60000, "zenkai-busters": 45000, "mon-defense": 30000,
    "nulight": 20000, "night-plaza": 20000, "simple-dungeon": 6000,
}

NATIVE_PICKS = {
    "nyx": r"C:\Users\young\NYXJAM_59\Saved\QA\baseline_deferred\final.png",
    "nulight-ue5": r"C:\Users\young\shot-menu.png",
    "nova-dungeon": r"C:\Users\young\OneDrive\Documents\Desktop\GAME D3V\Unreal Projects\NovaDungeon\Saved\Screenshots\AuraScreenshots\window_20261020_030906_659.jpg",
    "duskmourne": r"C:\Users\young\OneDrive\Documents\Desktop\GAME D3V\WAIFU_APEX_ROYALE\Duskmourne\Builds\Captures\00_title.png",
    "apex-waifu-royale": r"C:\Users\young\mvp-gameplay.png",
}

def to_jpg(src, dst, width=1120):
    im = Image.open(src).convert("RGB")
    if im.width > width:
        im = im.resize((width, int(im.height * width / im.width)), Image.LANCZOS)
    im.save(dst, "JPEG", quality=80, optimize=True, progressive=True)
    return os.path.getsize(dst) // 1024

def brightness(path):
    im = Image.open(path).convert("L").resize((160, 90))
    return sum(im.getdata()) / (160 * 90)

def main():
    games = json.load(open(os.path.join(ROOT, "games.json"), encoding="utf-8"))["games"]
    web = [g for g in games if g["kind"] in ("web", "web-single")]
    if "--native-only" in sys.argv:
        web = []
    if "--only" in sys.argv:
        wanted = sys.argv[sys.argv.index("--only") + 1].split(",")
        web = [g for g in web if g["id"] in wanted]
    print("capturing %d web games..." % len(web))
    kept, skipped = 0, []
    for g in web:
        gid, port = g["id"], g.get("port")
        out = os.path.join(QA, gid + ".png")
        url = "http://127.0.0.1:%d/" % port
        budget = BUDGET.get(gid, 14000)
        t = time.time()
        try:
            subprocess.run([EDGE, "--headless=new", "--mute-audio", "--disable-gpu",
                            "--window-size=1600,900", "--virtual-time-budget=%d" % budget,
                            "--screenshot=%s" % out, url],
                           timeout=100, capture_output=True)
        except subprocess.TimeoutExpired:
            print("  %-26s TIMEOUT" % gid); skipped.append(gid); continue
        if not os.path.exists(out):
            print("  %-26s NO FILE" % gid); skipped.append(gid); continue
        b = brightness(out)
        kb = os.path.getsize(out) // 1024
        if kb < 15 or b < 14:
            print("  %-26s suspect (%dKB brightness=%.1f) — keeping fallback" % (gid, kb, b))
            skipped.append(gid); continue
        size = to_jpg(out, os.path.join(THUMBS, gid + ".jpg"))
        kept += 1
        print("  %-26s ok %dKB captured -> %dKB (brightness %.1f, %.1fs)" % (gid, kb, size, b, time.time() - t))
    print("web captures kept: %d, fallback needed: %s" % (kept, skipped))
    print("\nnative picks...")
    for gid, pick in NATIVE_PICKS.items():
        if os.path.isfile(pick):
            kb = to_jpg(pick, os.path.join(THUMBS, gid + ".jpg"))
            print("  %-26s ok %dKB -> %dKB   (%s)" % (gid, os.path.getsize(pick)//1024, kb, os.path.basename(pick)))
        else:
            print("  %-26s MISSING PICK %s" % (gid, pick))

if __name__ == "__main__":
    main()
