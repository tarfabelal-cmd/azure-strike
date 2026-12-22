# Azure Strike

Azure Strike is a **playable prototype**, not the complete game in the original specification. Quick Play is its main focus: fight bots in the original, colorful Azure Bay harbor, with procedural buildings, vehicles and distinct first-person weapons. It also retains experimental online rooms, survival and training. See [FEATURE_STATUS.md](FEATURE_STATUS.md) for a detailed account of what is and is not implemented.

## Run

Requires Python 3.10+ and a desktop browser with WebGL and Pointer Lock support.

```text
pip install -r requirements.txt
python server.py
```

Open **http://localhost:8000**. The first run creates `azure_strike.sqlite3` next to `server.py`. The Three.js module and optional Google fonts are loaded from CDNs, so internet access is required. There is no JavaScript build step.

## Play on the web

The static browser build is published at **https://tarfabelal-cmd.github.io/azure-strike/**. It supports the single-player modes, with profiles and progress saved in that browser's local storage. Online rooms require the Python server and are disabled on the public static site; the site does not expose the unauthenticated API.

GitHub Pages is deployed from `static/` by `.github/workflows/pages.yml` after each push to `main`.

**Security:** the server listens on `0.0.0.0:8000` as requested but has no account authentication, TLS, or robust anti-cheat. The REST profiles, shop, and offline match results trust the client, and anyone who can reach the server can modify them. Multiplayer verifies several actions server-side, but it still trusts client movement and identity in important ways. Run only on a trusted network; do not expose it to the internet or use its leaderboard competitively.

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
- **Play with Friends (experimental):** create a five-character room, share the code with 1–7 friends connected to the same server, have guests ready up, and start a free-for-all. The host can set map, score and time. Players deploy individually; the timer starts at match start, and the match continues while a player is paused. Reconnection is attempted for roughly 14 seconds.
- **Survival Waves:** eliminate each wave and select one upgrade. Every fifth wave includes one larger, harder-hitting enemy. Death ends the run.
- **Training:** hit at least 30 moving targets in 60 seconds, with unlimited ammunition. Training results show accuracy.

Leaving a solo match using **End Match** records its result; leaving an online match early does not immediately record it. Progress and purchases are stored on this server; the player ID and settings are stored in the browser's local storage. Clearing that storage disconnects the browser from its existing profile. Shop colors apply to the `/viewer` character, not the in-game first-person arms. Three daily challenges reset at midnight UTC and have no extra rewards; training targets count toward eliminations.

## Files

`server.py` serves the UI and REST API; `multiplayer.py` implements experimental in-memory rooms; `static/js` contains the procedural world and gameplay modules. Visit `/viewer` for the simplified character turntable. Azure Bay has a coastal street, shops, parked cars, containers, a lighthouse, water and one enterable café. Other shops are solid façades; decorative small props and roof overhangs are not independently collidable. The other seven arena choices remain simpler variants of the shared obstacle layout.

## Validation and known limitations

The match was inspected in a headless browser, including all seven weapon switches and shots, entering the café, stopping at its counter and shooting through the doorway. The café and other Azure Bay collision footprints were compared with the server's copies. Two-browser multiplayer and the profile/progression APIs were previously smoke-tested. In headless Chrome, Pointer Lock was denied, so browser gameplay checks simulated that API; real desktop pointer lock still needs a manual check. Combat balance, all routes, and performance on a midrange laptop have not been comprehensively tested.

The original specification's detailed character customization, complete map set, advanced AI and production-level visual polish remain unfinished. The visual style is deliberately low-poly and stylized, not photorealistic; the guns are procedural rather than production art assets.
