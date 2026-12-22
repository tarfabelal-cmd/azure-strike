# Feature-by-feature status

`DONE` means the listed subset exists, not that the larger original requirement is complete. `NOT DONE` includes partial features that do not meet the requested specification.

## Foundation and UI

- **DONE:** Python FastAPI and uvicorn entry point, SQLite initialization, static serving, vanilla ES modules, Three.js CDN, no bundled art/audio, desktop keyboard/mouse interface, blue/black menu, fonts, map name/description and keyboard-accessible map arrows.
- **DONE:** editable player name, level, XP, credits, Quick Play, Survival Waves, Training, shop, progress, help and settings screens; difficulty, bot count, score limit and time limit controls.
- **DONE:** experimental Play with Friends menu and online lobby.
- **NOT DONE:** avatar color editor; pre-match mode/team/class/loadout controls; rotating 3D menu preview; actual map-specific preview imagery (the map art is a shared CSS illustration); menu particle animation and full transition polish.
- **NOT DONE:** requested exact multi-file structure; the smaller implementation groups related functionality into fewer modules and one stylesheet.

## Modes and networking

- **DONE:** player-versus-bots arena with score/time end, bot respawns, basic kill notification and match results; survival with increasingly numerous/tougher enemies, an enlarged stronger enemy every fifth wave, four upgrade choices, and saved best wave; 60-second/30-target training with moving targets and unlimited ammunition.
- **NOT DONE:** team deathmatch, true free-for-all between bots, team scores, MVP, detailed scoreboard characters, death camera or a solo respawn countdown; fully featured survival boss mechanics.
- **NOT DONE:** separate static, popping and strafing target types, training reset button, selectable infinite-ammo toggle, training DPS display and training headshot zones.
- **DONE:** experimental 2–8-player WebSocket free-for-all, five-character room codes, host settings, ready state, chat, basic remote interpolation, host migration, reconnect grace period, server-side health/shields/ammo/score/respawn, basic movement limits and weapon rate/range/line-of-sight validation.
- **NOT DONE:** online team modes, bot fill, sophisticated lag compensation, production-grade anti-cheat/authentication, guaranteed reconnect, a visible ping display or a competitive/trusted leaderboard. Client aim and aspects of movement/identity remain trusted.

## Weapons, player, AI and pickups

- **DONE:** seven distinct low-poly first-person weapon models with receivers, barrels, sights, grips, magazines, arm/glove shapes and simple muzzle flashes, switch/reload motion and ADS movement; different damage, rates, ammunition, reload and spread; shotgun pellets, sniper high damage, moving rockets with area damage, short-range knife, hitmarker, tracers, R reload, auto-reload and number/wheel switching.
- **NOT DONE:** production-quality weapon geometry and textures, distinct full third-person weapon models, weapon skins and patterns, damage falloff, sniper scope overlay or glint, bolt animation, realistic shell ejection, muzzle lights, impact decals/material effects, detailed reload mechanics, damage numbers, headshot-specific sound and positional gunfire. Offline rocket splash does not check cover.
- **DONE:** WASD movement, sprint, hold crouch, jump, mouse look, optional head bob, axis-separated wall sliding, health, shield regeneration after delay, respawn and two-second spawn protection.
- **NOT DONE:** step-up, death camera/countdown, detailed damage direction, low-health vignette, crouch toggle, complete collision handling for vertical geometry, and first-person arms matched to classes/skins.
- **DONE:** simple enemies wander, chase visible players, strafe, shoot using difficulty-dependent accuracy and timing, avoid obstacle AABBs and respawn in arena mode.
- **NOT DONE:** A*/waypoint navigation, pickup seeking, cover/flee/search behaviors, sound reactions, archetypes, varied enemy weapons, named bots and complete class/skin randomization.
- **DONE:** floating health, shield and ammunition pickups with respawn timers.
- **NOT DONE:** damage, speed, radar and overshield pickups; pedestal rings, pickup prompts and buff timers.

## HUD, progression, settings and audio

- **DONE:** health/shield values, ammo, weapon name, fixed crosshair, hitmarker, circular minimap, basic damage flash, kill text, timer/score/wave, simple Tab scoreboard, announcements and pause/resume/end-match.
- **NOT DONE:** damage arcs, detailed killfeed, custom crosshair, buffs, pickup prompts, FPS/ping, HUD scale, colorblind options, or settings access from the pause panel.
- **DONE:** SQLite-backed profile, XP and levels, credits, kills, deaths, wins, matches, best wave, accuracy/headshots/playtime, 22 threshold achievements with unlock toasts, three daily progress challenges resetting at midnight UTC, top-50 server leaderboard sorted by XP/kills/best wave, and four buy/equip cosmetic colors.
- **NOT DONE:** challenge rewards or rotating daily objectives, separate score leaderboard, requested shop categories/rarities/live preview, or applying equipped cosmetics in gameplay. Offline match results and account identities are client-reported and not cheat-resistant.
- **DONE:** locally saved sensitivity, FOV, invert Y, hold ADS/crouch, auto-reload, head bob, audio volume and low/medium/high renderer settings.
- **NOT DONE:** separate ADS sensitivity, toggles for ADS/crouch, key rebinding, advanced graphics/performance controls, fullscreen, individual audio channels, crosshair customization, live crosshair preview or HUD/minimap settings.
- **DONE:** synthesized shot, hit, reload and pickup tones, with audio suppressed while the document is hidden.
- **NOT DONE:** synthesized music, ambient audio, separate weapon sound designs, footsteps/surface audio, positional audio, UI sounds, dedicated headshot sound or audio channel controls.

## Rendering, characters and maps

- **DONE:** procedurally generated primitives and shared character builder, standard-material lighting, fog, fake ground shadows and optional real shadows, seven first-person weapon shapes, eight class-color selections in a rotating viewer, and simple idle/walk/sprint limb motion.
- **NOT DONE:** full articulated rig, characteristic class silhouettes, three skins per class, legendary effects, outlined hulls, decals, nametags/health bars, detailed anatomy/equipment, comprehensive animation states or viewer controls for weapons/skins/all animations.
- **DONE:** eight selectable arena palette variants with shared AABB cover, boundary walls and spawn points; Azure Bay adds original shops, an enterable café with a counter, parked vehicles, waterfront façades, kiosks, signs, palm trees, a pier, a boat, lighthouse, animated water texture, a procedural gradient sky and instanced decoration; a ninth range is used for training.
- **NOT DONE:** fully detailed interiors beyond the café, independent collision for small decorative props/roof overhangs, nine fully distinct map layouts and requested landmark/ambience details, sky shaders, vertical routes, teleporters, destructible props, environmental hazards, waypoints, spawn-room shields and environmental sounds.
- **NOT DONE:** post-processing/bloom, vignette and chromatic effects, hit/death/spawn particles, explosion debris/shockwave, comprehensive texture generation, full geometry merging, object pooling, LOD, complete quality presets and verified 60 FPS. The look remains simple, stylized and low-poly rather than production-grade or photorealistic.

## Backend and resilience

- **DONE:** `/`, `/viewer`, static files, `/api/profile`, `/api/profile/{id}`, `/api/match-result`, `/api/shop`, `/api/shop/buy`, `/api/shop/equip`, `/api/leaderboard`, `/api/daily` and experimental `/ws/{code}`; UUID validation, bounded result values, basic WebSocket message limits, SQLite transactions for purchases and visible client-side request errors.
- **NOT DONE:** robust authentication, comprehensive server-side match integrity or production security, or production-ready CORS/rate-limit policy.
- **DONE:** viewport resize, pointer-lock-loss pause, visibility pause and a visible module-load error.
- **NOT DONE:** complete accessibility audit, broad browser/device testing, full end-to-end manual verification of desktop Pointer Lock or performance profiling.
