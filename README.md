# Azure Strike

Azure Strike is a **single-player prototype**, not the complete online game in the original specification. It contains a playable first-person arena against bots, survival waves, a timed training range, and local SQLite-backed profiles and cosmetics. See [FEATURE_STATUS.md](FEATURE_STATUS.md) for a detailed account of what is and is not implemented.

## Run

Requires Python and a desktop browser with WebGL and Pointer Lock support.

```text
pip install -r requirements.txt
python server.py
```

Open **http://localhost:8000**. The first run creates `azure_strike.sqlite3` next to `server.py`. The Three.js module and optional Google fonts are loaded from CDNs, so internet access is required. There is no JavaScript build step.

**Security:** the server listens on `0.0.0.0:8000` as requested but has no authentication. Its profiles, shop, and match results trust the client, and anyone who can reach the server can modify them. Run only on a trusted network; do not expose it to the internet or use its leaderboard competitively.

## Controls

| Action | Control |
|---|---|
| Move / sprint / crouch / jump | WASD / Shift / Ctrl or C / Space |
| Look / fire / aim | Mouse / left button / hold right button |
| Reload / switch weapon | R / 1–7 or mouse wheel |
| Scoreboard / pause | Hold Tab / Escape |

Click **Resume** after losing pointer lock. If pointer lock is denied, use a browser that supports it and allow the request. Settings can be changed in the main menu; graphics quality applies to the next match.

## Modes

- **Quick Play:** fight 1–11 bots, earn a point per elimination, and reach the selected score before time expires. This is not a full free-for-all: bots attack the player, not one another.
- **Survival Waves:** eliminate each wave and select one upgrade. Every fifth wave includes one larger, harder-hitting enemy. Death ends the run.
- **Training:** hit at least 30 moving targets in 60 seconds, with unlimited ammunition. Training results show accuracy.

Leaving a match using **End Match** records the result. Progress and purchases are stored on this server; the player ID and settings are stored in the browser's local storage. Clearing that storage disconnects the browser from its existing profile. Shop colors apply to the `/viewer` character, not the in-game first-person arms.

## Files

`server.py` serves the UI and REST API; `static/js` contains the procedural 3D world and gameplay modules; `static/css/base.css` contains the UI styles. Visit `/viewer` for the simplified character turntable. Map layouts share the same obstacle arrangement and differ primarily in palette and a few landmark primitives.

## Validation and known limitations

The REST profile, match, leaderboard and shop paths and the browser's menu, three mode starts, firing, match results and viewer were smoke-tested. In headless Chrome, Pointer Lock was denied, so the gameplay smoke test simulated that browser API; real desktop pointer lock still needs a manual check. Combat balance, all map paths, long survival runs, and performance on a midrange laptop have not been comprehensively tested.

This prototype has **no online multiplayer**, server-authoritative gameplay, daily challenges, achievements, full character/weapon customization, or the elaborate map-specific art requested. It is not a finished production game.
