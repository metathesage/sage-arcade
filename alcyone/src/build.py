#!/usr/bin/env python3
"""Build index.html from src/template.html + games.json. Run: python3 src/build.py"""
import json, html, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
d = json.loads((root / "games.json").read_text())
G = d["games"]
tpl = (root / "src/template.html").read_text()
ld = {"@context": "https://schema.org", "@type": "ItemList", "name": "Sage Arcade",
      "description": "Browser games by Sage, published under Alcyone Industries.",
      "itemListElement": [{"@type": "ListItem", "position": i + 1, "item": {
          "@type": "VideoGame", "name": g["title"], "url": g["url"], "description": g["desc"],
          "gamePlatform": "Web browser", "genre": g["cat"], "author": {"@type": "Person", "name": "Sage"}}}
          for i, g in enumerate(G)]}
nos = "".join(f'<li><a href="{html.escape(g["url"])}">{html.escape(g["title"])}</a> {html.escape(g["sub"])}</li>' for g in G)
safe = lambda o: json.dumps(o, ensure_ascii=False).replace("</", "<\\/")
out = (tpl.replace("__DATA__", safe(d)).replace("__JSONLD__", safe(ld)).replace("__NOSCRIPT__", nos)
          .replace("__COUNT__", str(len(G))).replace("__ENGINES__", str(len({g["engine"].split()[0] for g in G})))
          .replace("__GENRES__", str(len({g["cat"] for g in G if g["cat"] != "archive"})))
          .replace("__TOP__", str(max(g["score"]["overall"] for g in G))))
assert "__" not in out.replace("__proto__", ""), [l for l in out.splitlines() if "__" in l][:3]
(root / "index.html").write_text(out)
used = {pathlib.Path(x["thumb"]).name for x in G + d["workshop"] if x.get("thumb")}
for f in (root / "assets/covers").iterdir():
    if f.name not in used: print("unused thumb:", f.name)
print("index.html", len(out) // 1024, "KB,", len(G), "games")
