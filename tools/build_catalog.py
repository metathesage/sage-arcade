#!/usr/bin/env python3
"""Regenerate games.json for SAGE ARCADE.

Resolves per game: thumbnail, size on disk, first-commit year (git) else folder mtime,
AI-model signals (filename pattern scan), est. asset-generation API cost (range, USD),
and a 5-axis scorecard (est. by Sage's agent, marked as estimates).

Hand-edit GAMES below to add/remove/retag games; re-run to refresh.
Single-file games skip folder scans.
"""
import json, os, re, subprocess, time

HOME = r"C:\Users\young"
SAGEGAMES = os.path.join(HOME, r"OneDrive\Documents\Desktop\GAME D3V\GAMES\SAGEGAMES")
D3V = os.path.join(HOME, r"OneDrive\Documents\Desktop\GAME D3V")
DESK = os.path.join(HOME, r"OneDrive\Documents\Desktop")
ALCYONE = os.path.join(HOME, "Desktop", "ALCYONE INDUSTRIES", "Games")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_wa = os.path.join(D3V, "GAMES", "halo-waifu-arena")
_cands = [os.path.join(_wa, "halo-waifu-unity-webgl", "Build", "WebGL"), os.path.join(_wa, "halo-waifu-unity", "Build", "WebGL")]
UNITY_WEBGL = max(_cands, key=lambda d: os.path.getmtime(os.path.join(d, "index.html")) if os.path.isdir(d) else 0)


# (playability, systems, content, polish, tooling) — ESTIMATES by Hermes, 0-100
GAMES = [
    dict(id="nulight", title="NU LIGHT", subtitle="Web Arena Shooter // FINAL", engine="Three.js",
         path=os.path.join(HOME, "NU-LIGHT-DEV", "nulightfinal"), status="playable", kind="web",
         tags=["FPS","Arena","4v4"], url="https://nulight-7xg.pages.dev/",
         score=(85,80,85,75,70),
         desc="Celestial 4v4 arena shooter: Search & Destroy with a full buy economy, Slayer, Domination and more; 11 cyber-angel operators, bots or online friends. Live on the web."),
    dict(id="nyx", title="NYX: CONTINGENCY", subtitle="Director's Cut // UE 5.9 WebGPU", engine="Unreal Engine 5.9",
         path=None, scan_path=os.path.join(HOME, "NYXJAM_59"), git_path=os.path.join(HOME, "NYXJAM_59"), status="playable", kind="native",
         launch=os.path.join(DESK, "PLAY_NYX_DIRECTORS_CUT.bat"),
         tags=["Action","Jam 2026","Epic MegaJam"],
         extra_thumb_dir=os.path.join(HOME, r"NYXJAM_59\Saved\QA"),
         score=(80,72,78,75,70),
         desc="The Epic AI MegaJam 2026 entry. Live on itch.io (v0.17.0). Local Wasm staging was purged for disk space; PLAY opens the Director's Cut build."),
    dict(id="noir-last-stand", title="NOIR: LAST STAND", subtitle="Waifu Horde Survivor", engine="Three.js + esbuild",
         path=os.path.join(SAGEGAMES, "spooky-waifu-laststand"), status="playable", kind="web",
         tags=["Horde Survivor","Waves","Roguelite"],
         score=(88,85,80,78,92),
         desc="Brutalist-luxury horde survivor: 8 biomes, shop/augment greed phases, rigged GLB roster, LOS, hazards. Strongest test harness on this PC (~2,900 assertions)."),
    # bikini-royal-waifus removed 2026-11-21 (owner: no NSFW games in the arcade)
    dict(id="mon-defense", title="MON DEFENSE", subtitle="Cozy Monster Tower Defense", engine="Vanilla JS",
         path=None, status="playable", kind="web-single",
         single_file=os.path.join(SAGEGAMES, "MON FENSE STORY.html"),
         tags=["Tower Defense","Cozy"],
         score=(78,62,75,80,55),
         desc="Story-mode monster tower defense (6.9 MB self-contained build). Sister builds/iterations: MON FENSE STORY, mon dfns 1, index (3-9).html."),
    dict(id="zenkai-busters", title="ZENKAI BUSTERS", subtitle="Isometric Horde Defense", engine="Three.js",
         path=None, status="playable", kind="web-single",
         single_file=os.path.join(SAGEGAMES, "DBZFENSE.html"),
         tags=["Tower Defense","Isometric","Horde"],
         score=(72,65,70,72,60),
         desc="40 MB self-contained isometric horde-defense build. Source project: isometric-pixel-horde-game/."),
    dict(id="muse-zen-garden", title="MUSE ZEN GARDEN", subtitle="FPS Match (Lucy)", engine="Three.js",
         path=None, status="playable", kind="web-single",
         single_file=os.path.join(SAGEGAMES, "muse-graybox-fps.html"),
         tags=["FPS","Match"],
         score=(55,40,35,50,40),
         desc="8.8 MB self-contained graybox FPS match with Lucy."),
    dict(id="ashfall-county", title="ASHFALL COUNTY", subtitle="YEAR 3000", engine="Web",
         path=os.path.join(SAGEGAMES, "ashfall-county"), status="playable", kind="web",
         tags=["Open World","Wasteland"],
         score=(35,28,30,30,25),
         desc="Year-3000 wasteland outside the dead cities."),
    dict(id="ashveil", title="ASHVEIL: THE DROWNED REACH", subtitle="Mission 01", engine="WebGPU",
         path=os.path.join(SAGEGAMES, "sci-fi-webgpu-game-mission", "dist"), status="playable", kind="web",
         tags=["Sci-Fi","WebGPU","Mission"],
         score=(40,35,40,45,40),
         desc="WebGPU mission build — Ashveil, the Drowned Reach."),
    dict(id="hexbound", title="HEXBOUND // THE LAST COVEN", subtitle="Pixel Roguelite", engine="Three.js",
         path=os.path.join(SAGEGAMES, "threejs-pixel-roguelite-game", "dist"), status="playable", kind="web",
         tags=["Roguelite","Pixel"],
         score=(45,40,45,45,40),
         desc="Pixel-art roguelite, Three.js."),
    dict(id="arcana-hollow-vale", title="ARCANA: HOLLOW VALE", subtitle="Tarot Roguelite", engine="Web",
         path=os.path.join(SAGEGAMES, "tarot-wizard-roguelite-adventure", "dist"), status="playable", kind="web",
         tags=["Roguelite","Tarot"],
         score=(40,35,40,40,35),
         desc="Tarot-driven wizard roguelite adventure."),
    dict(id="dead-girl-walking", title="DEAD GIRL WALKING", subtitle="Outpost 7", engine="Three.js",
         path=os.path.join(SAGEGAMES, "dead girl walking"), status="playable", kind="web",
         tags=["Survival FPS","Undead"],
         score=(62,55,55,60,55),
         desc="Waifu-vs-undead round-based survival FPS. Twin copy in zombie-waifu-survival/."),
    dict(id="yuuka-arena", title="YUUKA ARENA", subtitle="Pit FPS", engine="React + Three Fiber + TS",
         path=os.path.join(SAGEGAMES, "yuuka-arena-next", "dist"), status="alpha", kind="web",
         tags=["FPS","Arena"],
         score=(44,25,30,40,45),
         desc="Earliest-stage arena scaffold with a committed dist/ build — playable pit match, very much in progress."),
    dict(id="goodneighbor", title="GOODNEIGHBOR", subtitle="Small Acts. Big Heart.", engine="Three.js + TS",
         path=os.path.join(D3V, "GAMES", "city-cleanup-game-development", "dist"), status="playable", kind="web",
         tags=["Cozy","3D"],
         score=(70,60,70,75,60),
         desc="Cozy 3D litter-cleanup sim in Sunnyvale. A quieter kind of hero."),
    dict(id="halloween-battle-royale", title="HALLOWEEN PROTOCOL", subtitle="Battle Royale", engine="Three.js",
         path=os.path.join(HOME, "halloween-battle-royale", "dist"), status="playable", kind="web",
         tags=["Battle Royale","Halloween"],
         score=(60,55,60,60,55),
         desc="Halloween-branded battle royale, Vite + Three.js, committed dist/."),
    dict(id="sakura-protocol", title="SAKURA PROTOCOL", subtitle="Anime Zombie Operations", engine="Phaser 3",
         path=os.path.join(HOME, "sakura-protocol"), status="playable", kind="web",
         tags=["Zombies","Ops"],
         score=(58,55,60,60,50),
         desc="Phaser 3 anime zombie-operations game. CDN Phaser vendored locally so it runs fully offline."),
    dict(id="arena-ixara", title="ARENA // IXARA", subtitle="Team Deathmatch", engine="Three.js",
         path=os.path.join(HOME, "ARENA-IXARA"), status="playable", kind="web",
         tags=["TDM","Arena"],
         score=(52,55,45,55,45),
         desc="Team deathmatch arena. Solo static build works from here; `node server.mjs` adds the match server on :8092."),
    dict(id="simple-dungeon", title="SIMPLE DUNGEON CRAWLER", subtitle="Reach the Gold", engine="Vanilla Canvas",
         path=os.path.join(D3V, "GAMES", "simple-dungeon-game"), status="playable", kind="web",
         tags=["Dungeon","Toy"],
         score=(55,20,25,55,60),
         desc="161-line finished toy: WASD dungeon, reach the gold square. The 'does the browser work' smoke test."),
    dict(id="agi-combat-matrix", title="AGI COMBAT MATRIX", subtitle="25 Fighters Sandbox Arena", engine="Web",
         path=os.path.join(SAGEGAMES, "AGI_ARENA"), status="playable", kind="web",
         tags=["Arena","Sandbox","Fighters"],
         score=(50,45,60,55,40),
         desc="25-fighter sandbox combat arena with portrait roster."),
    dict(id="waifu-destiny", title="WAIFU DESTINY", subtitle="Aurelia Firing Range // Alpha", engine="Three.js",
         path=os.path.join(SAGEGAMES, "waifu-destiny-(4.3)"), status="alpha", kind="web",
         tags=["FPS","Gacha","Firing Range"],
         score=(68,55,75,65,45),
         desc="Destiny-lite Aurelia firing range shell (inline JS). Godot 4.3 source alongside; CDN three.js vendored locally for offline play."),
    dict(id="night-plaza", title="NU LIGHT: NIGHT PLAZA", subtitle="Demo // Archive", engine="Web",
         path=None, status="alpha", kind="web-single",
         single_file=os.path.join(SAGEGAMES, "index.html"),
         tags=["Demo","Archive"],
         score=(48,30,35,45,30),
         desc="Early Night Plaza web demo (SAGEGAMES archive copy)."),
    dict(id="nulight-ue5", title="NU LIGHT — REVISION", subtitle="UE 5.8 // TDM Lockout Arena", engine="Unreal Engine 5.8",
         path=None, status="archived", kind="none",
         tags=["FPS","UE5","TDM"],
         extra_thumb_dir=HOME, extra_thumb_depth=0,
         score=(55,70,60,45,50),
         desc="The UE5 Revision: 4v4 team slayer (Lockout), SKYDECK, LUCY combat, STRIKE mission, campaign M01. ARCHIVED 2026-11-23: the UE 5.8 engine and project tree were removed in the disk cleanup; its systems live on in NU LIGHT REDUX (UE 5.9)."),
    dict(id="nova-dungeon", title="NOVA DUNGEON", subtitle="The Dune Tomb // Lost Sector", engine="Unreal Engine 5.8",
         path=None, scan_path=os.path.join(D3V, r"Unreal Projects\NovaDungeon"), git_path=os.path.join(D3V, r"Unreal Projects\NovaDungeon"), status="archived", kind="none",
         extra_thumb_dir=HOME, extra_thumb_depth=0,
         tags=["Dungeon","UE5"],
         score=(48,45,50,45,40),
         desc="UE 5.8 dungeon crawler: Lucy & Nova, 1st/3rd-person toggle, Diablo-style inventory. ARCHIVED: project kept, but UE 5.8 was removed 2026-11-23 — needs a 5.9 port to run again."),
    dict(id="duskmourne", title="DUSKMOURNE", subtitle="Desktop Build", engine="Unity 6000",
         path=None, scan_path=os.path.join(D3V, r"WAIFU_APEX_ROYALE\Duskmourne"), git_path=os.path.join(D3V, r"WAIFU_APEX_ROYALE\Duskmourne"), status="playable", kind="native",
         launch=os.path.join(D3V, r"WAIFU_APEX_ROYALE\Duskmourne\Builds\Duskmourne.exe"),
         extra_thumb_dir=os.path.join(D3V, r"WAIFU_APEX_ROYALE\Duskmourne\Builds"),
         tags=["Horror","Unity"],
         score=(42,40,45,45,40),
         desc="Unity 6000 desktop build (Builds/Duskmourne.exe)."),
    dict(id="apex-waifu-royale", title="WAIFU APEX ROYALE", subtitle="Desktop Build // Testing Ground", engine="Unity",
         path=None, scan_path=os.path.join(D3V, "WAIFU_APEX_ROYALE"), git_path=os.path.join(D3V, "WAIFU_APEX_ROYALE"), status="playable", kind="native",
         launch=os.path.join(D3V, r"WAIFU_APEX_ROYALE\ApexWaifuRoyale.exe"),
         tags=["Royale","Unity"],
         extra_thumb_dir=HOME, extra_thumb_depth=0,
         score=(45,60,60,40,45),
         desc="The big testing-ground BR build (Unity, 111 MB exe, Oct 2026). Source in WAIFU_APEX_ROYALE/."),
    dict(id="projrvsn", title="NU LIGHT REDUX", subtitle="PROJRVSN // In Development", engine="Unreal Engine 5.9",
         path=os.path.join(HOME, "PROJRVSN"), status="indev", kind="none", feature=True,
         tags=["RPG","Open World","UE5"],
         score=(20,15,10,15,15),
         desc="The Redux: open-world cell-shaded action RPG on the Alcyone canon, UE 5.9 C++. Chapter One slice: Dead Field → Passage → Alcyone gate."),
    dict(id="vanguardshift", title="VANGUARDSHIFT", subtitle="In Development", engine="Unreal Engine",
         path=os.path.join(HOME, "VanguardShift"), status="indev", kind="none",
         tags=["UE5"],
         score=(15,10,10,10,10),
         desc="Active UE project — specs and loop log in-repo."),
    dict(id="taygeta", title="TAYGETA", subtitle="UE 5.9 // Third-Person Arena", engine="Unreal Engine 5.9",
         path=os.path.join(D3V, r"GAMES\TAYGETA"), status="indev", kind="none",
         tags=["Shooter","Third-Person","UE5"],
         score=(30,40,25,25,35),
         desc="UE 5.9 C++ arena project named for the Pleiades sister: over-the-shoulder third-person mode, operator as a live body, bots with hit reactions, headless test tools."),
    dict(id="sage-strike", title="SAGE STRIKE", subtitle="Counter-Strike: Source — Rewritten in Rust", engine="Rust",
         path=os.path.join(DESK, r"rea\sage strike\sage strike"), status="indev", kind="none",
         tags=["FPS","Rust","CS"],
         score=(25,45,15,20,35),
         desc="Ground-up Rust rewrite of CS:S (physics, netcode, HUD). Cargo workspace under rea/sage strike/."),
    # ---------- ADDED 2026-11-24 ----------
    dict(id="aetherveil", title="PROJECT VOID: AETHERVEIL", subtitle="Open-World Survival", engine="Three.js",
         path=os.path.join(HOME, "AETHERVEIL"), status="alpha", kind="web", feature=True,
         tags=["Open World","Survival","Extraction"],
         score=(58,66,60,58,55),
         desc="Open-world extraction survival on Aetherveil: scavenge, survive, extract if you dare. Operator customisation, stash and fabricator, 54 discoveries, ten weapons and a cast of operators. Blender + Higgsfield 3D Jutsu + three.js r187."),
    dict(id="project-void", title="PROJECT VOID", subtitle="Open-World Survival", engine="Three.js",
         path=os.path.join(HOME, "Documents", "Qoder", "2026-11-24", "46fa8b17"), status="alpha", kind="web", feature=True,
         tags=["Open World","Survival","Procedural"],
         score=(50,62,48,40,60),
         desc="Procedural open-world survival in three.js: vitality, blood and stamina, crafting from scavenged scrap, campfires, day/night weather and five regional wardens guarding the Void Sigils. Built with Qoder."),
    # Frostline: owner approved 2026-11-24 as the one mature (17+) exception to the no-NSFW rule
    dict(id="frostline", title="FROSTLINE", subtitle="Permafrost // Winter Battle Royale // 17+", engine="Three.js + Vite",
         path=os.path.join(HOME, "Documents", "Qoder", "2026-11-10", "5b67797a"), status="playable", kind="web",
         tags=["Royale","Cel-Shaded","Online","17+"], url="https://frostline.aoxmetatron.workers.dev/",
         score=(72,75,68,72,70),
         desc="MATURE 17+. Black, white and hot-pink manga cel battle royale on Sakura Isle: solo vs 32, 12 operators with ability kits, grapple and impulse, storm circle, Duos via 5-letter lobby codes on a Cloudflare Durable Object relay. Live on the web."),
    dict(id="nyx-lush-sector", title="NYX // LUSH SECTOR", subtitle="Jungle Battle Royale", engine="Three.js",
         path=os.path.join(HOME, "NYXJUNGLE3D"), page="br.html", status="playable", kind="web",
         tags=["Royale","Jungle","Cel-Shaded"],
         score=(62,60,58,60,50),
         desc="Lush futuristic jungle mini-BR: lobby, bus, skydive, POI bunkers with beacons, ping system, killcam, cel-shaded CC0 Poly Haven world, 8 bots, controller support."),
    # ---------- ADDED 2026-11-18 (gap census of GAME D3V) ----------
    dict(id="aetherbloom", title="AETHERBLOOM", subtitle="Viceroy of the Verdant Sea", engine="Vanilla JS",
         path=os.path.join(D3V, r"sophos\aetherbloom"), status="playable", kind="web",
         tags=["Pixel","Fantasy"],
         score=(75,55,70,78,50),
         desc="Pixel-art verdant-sea fantasy, vanilla JS (no build step)."),
    dict(id="elysium-null-protocol", title="ELYSIUM // NULL PROTOCOL", subtitle="Waifu Platformer", engine="Three.js + Vite",
         path=os.path.join(D3V, r"sophos\waifu-style-platformer-game\dist"), status="playable", kind="web",
         tags=["Platformer","Waifu"],
         score=(62,60,60,65,58),
         desc="Elysium null-protocol waifu platformer; committed dist/."),
    dict(id="silent-gardens", title="ECHOES OF ELYSIUM", subtitle="The Silent Gardens", engine="Three.js + Vite",
         path=os.path.join(D3V, r"sophos\pnthrgarden\dist"), status="playable", kind="web",
         tags=["Story","Garden","3D"],
         score=(66,58,68,70,60),
         desc="Silent Gardens — an Elysium echo, in Three.js. Committed dist/. (Twin copies: sophos/yooooooo — same build.)"),
    dict(id="astraea", title="ASTRAEA: AETHER RESISTANCE", subtitle="Neo-Imperial Waifu Platformer", engine="Three.js + Vite",
         path=os.path.join(D3V, r"sophos\snes-lucy\dist"), status="playable", kind="web",
         tags=["Platformer","SNES","Waifu"],
         score=(64,62,66,68,58),
         desc="SNES-style waifu platformer, Three.js. Committed dist/."),
    dict(id="halo-light", title="HALO//LIGHT", subtitle="Ringfall Dungeons — Top-Down Sci-Fi ARPG", engine="Three.js + Vite",
         path=os.path.join(D3V, r"assets\BUILDINGS AND PROPS\sci-fi-top-down-arpg\dist"), status="playable", kind="web",
         tags=["ARPG","Top-Down","Sci-Fi"],
         score=(58,55,62,60,55),
         desc="Top-down sci-fi ARPG — Halo ringfall dungeons. Committed dist/."),
    dict(id="daybreak-plaza", title="NU LIGHT: DAYBREAK PLAZA", subtitle="Early Hub Build", engine="Three.js",
         path=os.path.join(SAGEGAMES, r"AGI_ARENA\agi-graybox-demo (1)\agi-graybox-demo\daybreak-protocol-demo\daybreak-plaza-demo"),
         status="alpha", kind="web",
         tags=["Hub","Archive","NU LIGHT"],
         score=(40,30,35,40,25),
         desc="Early Daybreak Plaza hub build — an ancestor of Night Plaza. Deep inside a worktree tree (AGI_ARENA/agi-graybox-demo)."),
    dict(id="waifu-arena-halo", title="WAIFU ARENA // HALO HAVEN", subtitle="Tactical PvP", engine="Three.js",
         path=os.path.join(D3V, "GAMES", "halo-waifu-arena"), status="playable", kind="web",
         tags=["FPS","PvP","Halo"],
         score=(55,50,55,55,45),
         desc="Tactical Halo-Haven PvP arena. Moved mid-session to GAMES/halo-waifu-arena; Unity WebGL twin below."),
    dict(id="waifu-arena-unity", title="WAIFU ARENA — UNITY", subtitle="Unity WebGL Build", engine="Unity 6000 WebGL",
         path=UNITY_WEBGL, status="alpha", kind="web",
         tags=["FPS","Unity","WebGL"],
         score=(45,55,40,45,40),
         desc="Committed Unity WebGL build (halo-waifu-unity*/Build/WebGL). Served with gzip content-encoding."),
    dict(id="arrakis", title="ARRRAKIS: THE SPICE TRIALS", subtitle="Arrakis Roguelite FPS", engine="Three.js + Vite",
         path=os.path.join(D3V, "GAMES", "dune-inspired-fps-roguelite", "dist"), status="playable", kind="web",
         tags=["FPS","Roguelite","Spice"],
         score=(55,50,55,55,45),
         desc="Dune-inspired Arrakis roguelite FPS. Committed dist/. (Twin 'SPICEBORNE' copy nested inside.)"),
    dict(id="overwatch", title="OVERWATCH", subtitle="Tactical Shooter", engine="Three.js + Vite",
         path=os.path.join(D3V, r"WAIFU_APEX_ROYALE\tools\claude_of_duty\Claude-of-Duty-main"),
         status="indev", kind="none",
         tags=["FPS","Tactical"],
         score=(25,40,30,20,20),
         desc="Tactical shooter, source only — needs npm install && npm run build. In WAIFU_APEX_ROYALE/tools/claude_of_duty/."),
    dict(id="fpsdev", title="FPS DEV", subtitle="UE 5.8 Arena-Shooter Prototype", engine="Unreal Engine 5.8",
         path=os.path.join(D3V, r"Unreal Projects\fpsDEV"), status="archived", kind="none",
         tags=["FPS","Arena","UE5"],
         score=(18,15,15,12,12),
         desc="UE 5.8 first-person/arena-shooter prototype (Lvl_ArenaShooter). Dormant: UE 5.8 removed 2026-11-23."),
    dict(id="tfpfl-viewmodel", title="TFPFL", subtitle="FPS Viewmodel Demo (UE 5.3)", engine="Unreal Engine 5.3",
         path=os.path.join(D3V, r"FPS_VIEWMODEL_KIT\FPS UNREAL DEMO\TFPFL_Example"), status="indev", kind="none",
         tags=["FPS","Viewmodel","UE5"],
         score=(22,30,12,15,25),
         desc="Showcase demo for the FPS viewmodel kit (L_Default_* maps)."),
    dict(id="nulight-demo-deadfield", title="NU LIGHT DEMO", subtitle="The Dead Field Slice", engine="Unreal Engine 5.8",
         path=os.path.join(D3V, r"NU-LIGHT-DEV\NuLightDemo"), status="archived", kind="none",
         tags=["NU LIGHT","UE5"],
         score=(30,35,30,25,20),
         desc="Early UE dead-field slice (Lvl_DeadField) — the proof of concept the Redux is built from. Dormant: UE 5.8 removed 2026-11-23."),
    dict(id="waifu-royale-unreal", title="WAIFU ROYALE — UNREAL", subtitle="NuLightBR // Pine Ridge", engine="Unreal Engine 5.8",
         path=os.path.join(D3V, r"WAIFU_APEX_ROYALE\WAIFU ROYALE UNREAL"), status="archived", kind="none",
         tags=["Royale","UE5"],
         score=(15,20,15,12,15),
         desc="BR in Unreal (NuLightBR.uproject, PineRidge map). Dormant: UE 5.8 removed 2026-11-23."),
    dict(id="frontier-survival", title="FRONTIER SURVIVAL", subtitle="UE 5.8 // Fresh Project", engine="Unreal Engine 5.8",
         path=os.path.join(D3V, r"WAIFU_APEX_ROYALE\dev\frontier-survival"), status="archived", kind="none",
         tags=["Survival","UE5"],
         score=(12,12,12,10,12),
         desc="Early survival prototype, no maps yet. Dormant: UE 5.8 removed 2026-11-23."),
    # --- Alcyone Industries folder, added 2026-12-22. raw=True: host_games copies every file (Marble Hall loads .txt data)
    dict(id="ten-moons", title="TEN MOONS", subtitle="Ink & Cel Moon-Hunting FPS", engine="Three.js",
         path=os.path.join(ALCYONE, "Ten Moons"), status="playable", kind="web", raw=True,
         tags=["FPS","Roguelite","Story"],
         score=(82,82,74,82,72),
         desc="Ten moons rise over a snowbound shrine and nine are lying. Fight yokai for moonsilver, then shoot the false moons down: each one is a Fate card with a gift and a price. Three bosses, seven operators, two endings, full Xbox pad support."),
    dict(id="oxblood", title="OXBLOOD", subtitle="One Ox, Ten Thousand Porcelain Soldiers", engine="Three.js",
         path=os.path.join(ALCYONE, "Oxblood"), status="playable", kind="web", raw=True,
         tags=["Horde","Roguelite","Action"],
         score=(84,78,72,86,65),
         desc="Play Beko, an ox-horned girl with a temple bell for a hammer, and break an army of exactly ten thousand porcelain soldiers on a giant painted plate. Three bosses, glaze upgrades and fusions, two endings. Pad, keyboard or touch."),
    dict(id="marble-hall", title="MARBLE HALL .50", subtitle="First-Person Reload Lab", engine="Three.js",
         path=os.path.join(ALCYONE, "Marble Hall"), status="playable", kind="web", raw=True,
         tags=["FPS","Firing Range"],
         score=(76,74,48,88,68),
         desc="A .50 pistol reload lab in a white marble sculpture hall. Shoot plaster casts, run five kinds of reload, then replay any of them in study mode: orbit it, step it frame by frame, or take the pistol apart."),
    dict(id="nu-light-labs", title="NU LIGHT LABS", subtitle="TL-9 Tilly // Cel-Shaded Shooter", engine="Three.js",
         path=os.path.join(ALCYONE, "Nu Light Labs v63"), status="playable", kind="web", url="https://nulight-labs.aoxmetatron.workers.dev/",
         tags=["FPS","Horde","Story"],
         score=(88,86,86,84,80),
         desc="The cel-shaded shooter behind NU LIGHT: a firing range, horde nights, Frostbloom valley, Host Match, the painted Fate Deck, a story campaign and Lantern Dawn, ten minutes to hold the line until sunrise."),
    dict(id="celestial-reach", title="CELESTIAL REACH", subtitle="NU LIGHT Arena Walkthrough", engine="Three.js",
         path=None, scan_path=os.path.join(ALCYONE, "Celestial Reach"), status="alpha", kind="web-single",
         single_file=os.path.join(ALCYONE, "Celestial Reach", "index.html"),
         tags=["Arena","Procedural"],
         score=(58,40,45,84,50),
         desc="A floating NU LIGHT arena under a ringed moon. Orbit the whole map, then drop in and run its bridges between Zenith Tower, Frostspire and the Lunar Gardens. A map to explore, no combat yet."),
    dict(id="winter-collection", title="WINTER COLLECTION", subtitle="Snow Bestiary & Ice Armory", engine="Three.js",
         path=os.path.join(ALCYONE, "Winter Collection"), status="playable", kind="web", raw=True,
         tags=["Garden","Showcase"],
         score=(60,50,70,82,55),
         desc="An interactive 3D gallery of TL-9's winter creatures and ice weapons. Turn each one, play its moves and read how it fights, from the nine-tailed Frostfang Fox to the Frostbound sniper. A viewer, not a match."),
]

IMG_EXT = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}
MODEL_EXT = {".glb", ".vrm", ".fbx"}
AUDIO_EXT = {".mp3", ".wav", ".ogg"}
SKIP_DIRS = {"node_modules",".git","library","intermediate","deriveddatacache","binaries",".godot",".next",".cache","temp","__pycache__","logs",".venv","saved","target","artifacts","captures"}
KW = [("shot-menu",110),("main-menu",110),("mainmenu",110),("menu",90),("keyart",105),("key-art",105),("cover",100),("splash",95),
      ("gameplay",85),("shot-ingame",85),("ingame",80),("screenshot",75),("shot-",70),("screen",60),("preview",60),("render",45),
      ("hud",55),("lobby",65),("final_",50),("verify",35),("match",40),("arena",35),("title",60)]

MODEL_PATTERNS = [
    (r"meshy", "Meshy"),
    (r"triposr|tripo_|tripo3d", "TripoSR / Tripo3D"),
    (r"hyper3d|rodin", "Hyper3D Rodin"),
    (r"hunyuan", "Hunyuan3D"),
    (r"comfyui", "ComfyUI"),
    (r"gpt[-_]?image|dalle|dall[-_]?e|sunburst", "GPT-Image"),
    (r"sdxl|stable[-_ ]?diffusion|sd_xl", "Stable Diffusion"),
    (r"flux", "FLUX"),
    (r"midjourney|mj_", "Midjourney"),
    (r"suno|(?<!a)udio", "Suno/Udio"),
    (r"elevenlabs", "ElevenLabs"),
]
COST_IMAGE = (0.02, 0.13)
COST_MODEL = (0.30, 1.50)
COST_AUDIO = (0.05, 0.12)

def kw_score(name: str) -> int:
    n = name.lower()
    return max([w for kw, w in KW if kw in n] or [0])

def scan_tree(root, file_budget=20000, max_depth=None):
    if not root or not os.path.isdir(root):
        return
    base = root.rstrip("\\/")
    n = 0
    for r, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if d.lower() not in SKIP_DIRS]
        if max_depth is not None:
            rel = os.path.relpath(r, base)
            depth = 0 if rel == "." else rel.count(os.sep) + 1
            if depth >= max_depth:
                dirs[:] = []
        for f in files:
            yield os.path.join(r, f), f
            n += 1
            if n >= file_budget:
                return

def analyze(path, extra_thumb_dir=None, extra_depth=2):
    stats = dict(bytes=0, files=0, models3d=0, images=0, audio=0, model_hits={}, thumb=None)
    best = (0, None)
    roots = ([(path, None)] if path else []) + ([(extra_thumb_dir, extra_depth)] if extra_thumb_dir else [])
    for root, depth in roots:
        for fp, name in scan_tree(root, max_depth=depth):
            try:
                sz = os.path.getsize(fp)
            except OSError:
                continue
            stats["bytes"] += sz
            stats["files"] += 1
            ext = os.path.splitext(name)[1].lower()
            if ext in MODEL_EXT: stats["models3d"] += 1
            elif ext in IMG_EXT: stats["images"] += 1
            elif ext in AUDIO_EXT: stats["audio"] += 1
            low = name.lower()
            for pat, label in MODEL_PATTERNS:
                if re.search(pat, low):
                    stats["model_hits"][label] = stats["model_hits"].get(label, 0) + 1
            if ext in IMG_EXT and 25_000 < sz < 60_000_000:
                s = kw_score(name) + min(20, sz // 400_000)
                if s > 0 and s > best[0]:
                    best = (s, fp)
    stats["thumb"] = best[1]
    return stats

def git_first_year(git_path):
    if not git_path or not os.path.isdir(git_path):
        return None
    try:
        out = subprocess.run(["git", "-C", git_path, "log", "--reverse", "--format=%cs"],
                             capture_output=True, text=True, timeout=20).stdout.strip()
        if out:
            return out.splitlines()[0][:4]
    except Exception:
        pass
    return None

def cost_range(st):
    lo = st["images"]*COST_IMAGE[0] + st["models3d"]*COST_MODEL[0] + st["audio"]*COST_AUDIO[0]
    hi = st["images"]*COST_IMAGE[1] + st["models3d"]*COST_MODEL[1] + st["audio"]*COST_AUDIO[1]
    return round(lo, 2), round(hi, 2)

def main():
    out, port = [], 8901
    for g in GAMES:
        g = dict(g)
        walk_root = g.get("scan_path", g.get("path"))
        if g["kind"] == "web-single":
            walk_root = None  # never walk the shared SAGEGAMES root
        st = analyze(walk_root, g.get("extra_thumb_dir"), g.get("extra_thumb_depth", 2))
        if g["kind"] == "web-single" and g.get("single_file") and os.path.isfile(g["single_file"]):
            st["bytes"] = os.path.getsize(g["single_file"]); st["files"] = 1
        g["size_bytes"] = st["bytes"]; g["file_count"] = st["files"]
        local_thumb = os.path.join(ROOT, "web", "thumbs", g["id"] + ".jpg")
        g["thumb"] = local_thumb if os.path.isfile(local_thumb) else st["thumb"]
        g["assets"] = {"models3d": st["models3d"], "images": st["images"], "audio": st["audio"]}
        g["models_detected"] = sorted(st["model_hits"].items(), key=lambda kv: -kv[1])
        lo, hi = cost_range(st)
        g["api_cost_est"] = {"low": lo, "high": hi,
                              "note": "Asset-generation only (images/3D/audio). Upper bound counts pack & reference art too. LLM coding/subscriptions not measurable offline — excluded."}
        year = git_first_year(g.get("git_path") or g.get("path"))
        if not year:
            src = g.get("path") or g.get("single_file")
            if src and os.path.exists(src):
                year = time.strftime("%Y", time.localtime(os.path.getmtime(src)))
        g["year"] = year or "2026"
        sc = g.pop("score")
        g["scorecard"] = dict(zip(["playability","systems","content","polish","tooling"], sc))
        g["scorecard"]["overall"] = round(sum(sc) / len(sc))
        if g["kind"] in ("web", "web-single"):
            g["port"] = port; port += 1
        g.pop("git_path", None); g.pop("extra_thumb_dir", None); g.pop("extra_thumb_depth", None); g.pop("scan_path", None)
        out.append(g)
        print(f"{g['id']:24} thumb={'Y' if g['thumb'] else '-'} size={g['size_bytes']/1e6:9.1f}MB files={g['file_count']:6} models={g['models_detected'][:2]} cost=${lo}-${hi}")
    dst = os.path.join(ROOT, "games.json")
    with open(dst, "w", encoding="utf-8") as f:
        json.dump({"generated": time.strftime("%Y-%m-%d %H:%M"), "games": out}, f, indent=2)
    tot_lo = sum(g["api_cost_est"]["low"] for g in out); tot_hi = sum(g["api_cost_est"]["high"] for g in out)
    tot_b = sum(g["size_bytes"] for g in out)
    print(f"\nwrote {dst} — {len(out)} games, {tot_b/1e9:.1f} GB total, est. API asset cost ${tot_lo:.0f}–${tot_hi:.0f}")

if __name__ == "__main__":
    main()
