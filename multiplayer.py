"""In-memory multiplayer rooms. This is a prototype, not an anti-cheat system."""
import asyncio
from dataclasses import dataclass, field
import json
import logging
import math
import random
import re
import secrets
import time
import uuid

from fastapi import WebSocket, WebSocketDisconnect

LOG = logging.getLogger("azure.multiplayer")
ROOM_CODE = re.compile(r"^[A-Z2-9]{5}$")
SPAWNS = [(0, 24), (0, -24), (-24, 0), (24, 0), (-13, 9), (13, -9), (-13, -9), (13, 9)]
WEAPONS = [
    dict(damage=26, rate=3, mag=12, reserve=72, reload=1.15, range=45, spread=.009),
    dict(damage=13, rate=10, mag=30, reserve=150, reload=1.5, range=32, spread=.024),
    dict(damage=20, rate=7, mag=30, reserve=150, reload=1.7, range=50, spread=.014),
    dict(damage=10, rate=1.1, mag=8, reserve=48, reload=2, range=20, spread=.065, pellets=8),
    dict(damage=80, rate=.7, mag=5, reserve=30, reload=2.1, range=90, spread=.002),
    dict(damage=65, rate=.8, mag=4, reserve=20, reload=2.3, range=55, spread=.005, rocket=True),
    dict(damage=50, rate=1.8, mag=1, reserve=0, reload=0, range=2.5, spread=.01, melee=True),
]


def obstacles(map_index):
    boxes = []
    def add(x, z, width, height, depth):
        boxes.append((x-width/2, 0, z-depth/2, x+width/2, height, z+depth/2))
    for x, z, w, d in [(0, -31, 64, 2), (0, 31, 64, 2),
                       (-31, 0, 2, 64), (31, 0, 2, 64)]:
        add(x, z, w, 1.15 if map_index == 0 else 3, d)
    positions = [(-17, -14), (-7, -18), (8, -18), (18, -13),
                 (-18, 1), (-7, 1), (7, 1), (18, 1),
                 (-17, 15), (-7, 18), (8, 18), (18, 14)]
    for i, (x, z) in enumerate(positions):
        add(x, z, 4 if i % 2 else 3, 2.2+(i % 3)*.65, 2.3 if i % 2 else 4)
    add(-25, -25, 3 if map_index == 0 else 2, 12 if map_index == 0 else 10,
        3 if map_index == 0 else 2)
    if map_index == 0:
        for x, z, w, h, d in [
            (-24, -9, 5, 3.5, 5),
            (-13, 24, 5, 3.4, 4), (13, -24, 5, 3.6, 4),
            (-22, -18, 1.6, 1.5, 1.6), (-11, 6, 1.5, 1.4, 1.5),
            (11, -6, 1.5, 1.4, 1.5), (22, 17, 1.5, 1.5, 1.5),
            (21, -24, 1.6, 1.5, 1.6),
            (24, -24, .65, 4.7, .65), (-25, 24, .65, 4.7, .65), (25, 24, .65, 4.7, .65),
        ]:
            add(x, z, w, h, d)
        for x, z in [(-5, 10), (5, -10)]:
            add(x, z, 2.1, .95, 4)
            boxes.append((x-.875, .95, z+.18-.95, x+.875, 1.55, z+.18+.95))
        # Enterable cafe: side walls, rear wall, split front wall, and counter.
        for x, z, w, h, d in [
            (21.64, 9, .28, 3.7, 5), (26.36, 9, .28, 3.7, 5),
            (24, 6.64, 5, 3.7, .28), (22.4, 11.36, 1.8, 3.7, .28),
            (25.6, 11.36, 1.8, 3.7, .28), (24, 7.4, 3, 1.05, .55),
        ]:
            add(x, z, w, h, d)
    return boxes


def ray_box(origin, direction, box, limit):
    near, far = 0.0, limit
    for axis in range(3):
        if abs(direction[axis]) < 1e-8:
            if not box[axis] <= origin[axis] <= box[axis+3]:
                return None
            continue
        a = (box[axis]-origin[axis])/direction[axis]
        b = (box[axis+3]-origin[axis])/direction[axis]
        near = max(near, min(a, b))
        far = min(far, max(a, b))
        if near > far:
            return None
    return near


def finite_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def direction(value):
    if not isinstance(value, list) or len(value) != 3 or not all(finite_number(v) for v in value):
        return None
    length = math.sqrt(sum(v*v for v in value))
    if length < .99 or length > 1.01:
        return None
    return [v/length for v in value]


def new_inventory():
    return [{"mag": w["mag"], "reserve": w["reserve"], "reloading": 0.0}
            for w in WEAPONS]


@dataclass
class Player:
    id: str
    name: str
    token: str
    ws: WebSocket | None
    slot: int
    ready: bool = False
    connected: bool = True
    disconnected_at: float = 0.0
    deployed: bool = False
    x: float = 0
    y: float = 1.65
    z: float = 0
    yaw: float = 0
    hp: float = 100
    shield: float = 50
    kills: int = 0
    deaths: int = 0
    shots: int = 0
    hits: int = 0
    headshots: int = 0
    respawn_at: float = 0
    protected_until: float = 0
    last_move: float = 0
    last_shot: float = 0
    last_damage: float = 0
    inventory: list = field(default_factory=new_inventory)
    message_times: list = field(default_factory=list)

    def public(self, now):
        return {"id": self.id, "name": self.name, "slot": self.slot, "ready": self.ready,
                "connected": self.connected, "deployed": self.deployed,
                "x": self.x, "y": self.y, "z": self.z, "yaw": self.yaw,
                "hp": max(0, self.hp), "shield": self.shield, "kills": self.kills,
                "deaths": self.deaths, "shots": self.shots, "hits": self.hits,
                "headshots": self.headshots, "alive": self.hp > 0,
                "respawn": max(0, self.respawn_at-now)}


@dataclass
class Room:
    code: str
    host: str
    players: dict = field(default_factory=dict)
    map: int = 0
    score_limit: int = 15
    minutes: int = 5
    phase: str = "lobby"
    started: float = 0
    winner: str | None = None
    projectiles: list = field(default_factory=list)
    pickups: list = field(default_factory=lambda: [
        {"x": -24, "z": -20, "type": "health", "available_at": 0.0},
        {"x": -24, "z": 20, "type": "shield", "available_at": 0.0},
        {"x": 24, "z": -20, "type": "ammo", "available_at": 0.0},
        {"x": 24, "z": 20, "type": "health", "available_at": 0.0},
    ])
    task: asyncio.Task | None = None

    def lobby(self):
        now = time.monotonic()
        return {"type": "lobby", "code": self.code, "host": self.host, "phase": self.phase,
                "map": self.map, "score_limit": self.score_limit, "minutes": self.minutes,
                "players": [p.public(now) for p in self.players.values()]}


rooms = {}


async def send(player, message):
    if not player.connected or player.ws is None:
        return
    try:
        await player.ws.send_json(message)
    except (RuntimeError, WebSocketDisconnect, OSError):
        LOG.info("Unable to send to disconnected player %s", player.id)


async def broadcast(room, message):
    await asyncio.gather(*(send(p, message) for p in list(room.players.values())))


def spawn(player, now):
    player.x, player.z = SPAWNS[player.slot]
    player.y = 1.65
    player.hp, player.shield = 100, 50
    player.respawn_at = 0
    player.protected_until = now+2
    player.last_move = now
    player.last_damage = now


def position_blocked(x, z, room):
    return any(x+.4 > b[0] and x-.4 < b[3] and z+.4 > b[2] and z-.4 < b[5]
               for b in obstacles(room.map))


def trace(room, origin, aim, distance, shooter_id):
    nearest, victim, headshot = distance, None, False
    for box in obstacles(room.map):
        hit = ray_box(origin, aim, box, nearest)
        if hit is not None:
            nearest, victim = hit, None
    if aim[1] < -1e-8:
        ground = -origin[1]/aim[1]
        if 0 <= ground < nearest:
            nearest, victim = ground, None
    now = time.monotonic()
    for other in room.players.values():
        if (other.id == shooter_id or not other.connected or not other.deployed
                or other.hp <= 0 or other.protected_until > now):
            continue
        feet = max(0.0, other.y-1.65)
        for low, high, head in [(0, 1.48, False), (1.48, 1.95, True)]:
            box = (other.x-.36, feet+low, other.z-.36,
                   other.x+.36, feet+high, other.z+.36)
            hit = ray_box(origin, aim, box, nearest)
            if hit is not None and hit < nearest:
                nearest, victim, headshot = hit, other, head
    return nearest, victim, headshot


async def apply_damage(room, shooter, target, amount, headshot=False):
    if target.hp <= 0 or target.protected_until > time.monotonic():
        return
    absorbed = min(target.shield, amount)
    target.shield -= absorbed
    target.hp -= amount-absorbed
    target.last_damage = time.monotonic()
    await send(shooter, {"type": "hit", "headshot": headshot, "damage": round(amount)})
    await send(target, {"type": "damaged", "attacker": shooter.name})
    if target.hp <= 0:
        target.hp = 0
        target.deaths += 1
        target.respawn_at = time.monotonic()+3
        shooter.kills += 1
        await broadcast(room, {"type": "elimination", "killer": shooter.name, "victim": target.name})
        if shooter.kills >= room.score_limit:
            room.winner = shooter.id


async def fire(room, player, message):
    now = time.monotonic()
    weapon = message.get("weapon")
    aim = direction(message.get("direction"))
    if (room.phase != "match" or not player.deployed or player.hp <= 0
            or not isinstance(weapon, int) or isinstance(weapon, bool)
            or not 0 <= weapon < len(WEAPONS) or aim is None):
        return
    spec, ammo = WEAPONS[weapon], player.inventory[weapon]
    if player.last_shot and now-player.last_shot < .85/spec["rate"]:
        return
    if ammo["reloading"] > now or (not spec.get("melee") and ammo["mag"] <= 0):
        return
    player.last_shot = now
    player.shots += 1
    if not spec.get("melee"):
        ammo["mag"] -= 1
    origin = [player.x, player.y, player.z]
    await broadcast(room, {"type": "shot", "id": player.id, "origin": origin, "direction": aim})
    if spec.get("rocket"):
        room.projectiles.append({"owner": player.id, "position": origin, "direction": aim, "distance": 0})
        return
    hit_any = False
    for _ in range(spec.get("pellets", 1)):
        # Server spread is independent of the client's cosmetic tracer.
        spread = spec["spread"]
        vec = [aim[i]+random.uniform(-spread/2, spread/2) for i in range(3)]
        length = math.sqrt(sum(v*v for v in vec))
        vec = [v/length for v in vec]
        _, target, head = trace(room, origin, vec, spec["range"], player.id)
        if target:
            if not hit_any:
                player.hits += 1
                if head:
                    player.headshots += 1
                hit_any = True
            await apply_damage(room, player, target, spec["damage"]*(1.5 if head else 1), head)
            if room.winner:
                break


async def update_rockets(room, dt):
    for rocket in room.projectiles[:]:
        owner = room.players.get(rocket["owner"])
        if not owner:
            room.projectiles.remove(rocket)
            continue
        step = 28*dt
        dist, victim, _ = trace(room, rocket["position"], rocket["direction"], step, owner.id)
        rocket["position"] = [rocket["position"][i]+rocket["direction"][i]*dist for i in range(3)]
        rocket["distance"] += dist
        if victim or dist < step or rocket["distance"] >= 55:
            room.projectiles.remove(rocket)
            point = rocket["position"]
            hit_any = False
            for target in room.players.values():
                if (target.id == owner.id or not target.connected or not target.deployed
                        or target.hp <= 0 or target.protected_until > time.monotonic()):
                    continue
                center = [target.x, max(0, target.y-1.65)+1, target.z]
                offset = [center[i]-point[i] for i in range(3)]
                distance = math.sqrt(sum(v*v for v in offset))
                if distance >= 3.5:
                    continue
                # Splash does not go through an obstacle.
                if distance > .01:
                    toward = [v/distance for v in offset]
                    start = [point[i]+toward[i]*.04 for i in range(3)]
                    if any(ray_box(start, toward, box, max(0, distance-.04)) is not None
                           for box in obstacles(room.map)):
                        continue
                if not hit_any:
                    owner.hits += 1
                    hit_any = True
                await apply_damage(room, owner, target, 65*(1-distance/7))
                if room.winner:
                    break


async def update_pickups(room, now):
    for pickup in room.pickups:
        if pickup["available_at"] > now:
            continue
        for player in room.players.values():
            if not player.connected or not player.deployed or player.hp <= 0 or player.y > 2.3:
                continue
            if math.hypot(player.x-pickup["x"], player.z-pickup["z"]) > 1.15:
                continue
            kind = pickup["type"]
            if kind == "health" and player.hp >= 100 or kind == "shield" and player.shield >= 50:
                continue
            if kind == "health":
                player.hp = min(100, player.hp+40)
            elif kind == "shield":
                player.shield = min(50, player.shield+35)
            else:
                for i, ammo in enumerate(player.inventory):
                    ammo["reserve"] += WEAPONS[i]["mag"]
            pickup["available_at"] = now+18
            await send(player, {"type": "pickup", "pickup": kind})
            break


async def finish(room, save_results):
    if room.phase != "match":
        return
    room.phase = "finished"
    players = list(room.players.values())
    if not room.winner and players:
        room.winner = max(players, key=lambda p: (p.kills, -p.deaths)).id
    try:
        rewards = save_results(players, room.winner, time.monotonic()-room.started)
    except Exception:
        LOG.exception("Could not save online match results for room %s", room.code)
        rewards = {}
    board = [p.public(time.monotonic()) for p in sorted(players, key=lambda p: (-p.kills, p.deaths))]
    for player in players:
        await send(player, {"type": "match_end", "winner": room.winner, "board": board,
                            "reward": rewards.get(player.id), "saved": player.id in rewards})


async def tick(room, save_results):
    previous = time.monotonic()
    try:
        while rooms.get(room.code) is room:
            await asyncio.sleep(.05)
            now = time.monotonic()
            dt = min(.1, now-previous)
            previous = now
            removed = [p for p in room.players.values() if not p.connected and now-p.disconnected_at > 15]
            for p in removed:
                room.players.pop(p.id, None)
            if not room.players:
                rooms.pop(room.code, None)
                return
            connected = [p for p in room.players.values() if p.connected]
            if room.host not in room.players or not room.players[room.host].connected:
                if connected:
                    room.host = connected[0].id
                    await broadcast(room, room.lobby())
            if removed and room.phase == "lobby":
                await broadcast(room, room.lobby())
            if room.phase != "match":
                continue
            for p in room.players.values():
                if p.connected and p.deployed and p.hp <= 0 and p.respawn_at and now >= p.respawn_at:
                    spawn(p, now)
                    await send(p, {"type": "respawn", "x": p.x, "z": p.z, "y": p.y})
                if p.connected and p.deployed and p.hp > 0 and now-p.last_damage > 6:
                    p.shield = min(50, p.shield+5*dt)
                for i, ammo in enumerate(p.inventory):
                    if ammo["reloading"] and now >= ammo["reloading"]:
                        n = min(WEAPONS[i]["mag"]-ammo["mag"], ammo["reserve"])
                        ammo["mag"] += n
                        ammo["reserve"] -= n
                        ammo["reloading"] = 0
            await update_rockets(room, dt)
            await update_pickups(room, now)
            if room.winner or now-room.started >= room.minutes*60:
                await finish(room, save_results)
                continue
            public = [p.public(now) for p in room.players.values()]
            remaining = max(0, room.minutes*60-(now-room.started))
            await asyncio.gather(*(send(p, {"type": "state", "players": public,
                "remaining": remaining, "score_limit": room.score_limit,
                "inventory": p.inventory,
                "pickups": [pickup["available_at"] <= now for pickup in room.pickups]}) for p in connected))
    except asyncio.CancelledError:
        raise
    except Exception:
        LOG.exception("Room %s tick failed", room.code)
        await broadcast(room, {"type": "error", "message": "Room simulation stopped."})
        rooms.pop(room.code, None)


async def command(room, player, data):
    now = time.monotonic()
    kind = data.get("type")
    if kind == "ping":
        await send(player, {"type": "pong", "sent": data.get("sent")})
    elif kind == "chat":
        text = data.get("text")
        if isinstance(text, str) and text.strip():
            await broadcast(room, {"type": "chat", "name": player.name, "text": text.strip()[:160]})
    elif kind == "ready" and room.phase == "lobby":
        player.ready = bool(data.get("ready"))
        await broadcast(room, room.lobby())
    elif kind == "config" and room.phase == "lobby" and room.host == player.id:
        values = [data.get("map"), data.get("score_limit"), data.get("minutes")]
        if all(isinstance(v, int) and not isinstance(v, bool) for v in values):
            room.map = max(0, min(7, values[0]))
            room.score_limit = max(1, min(100, values[1]))
            room.minutes = max(1, min(30, values[2]))
            await broadcast(room, room.lobby())
    elif kind == "start" and room.phase == "lobby" and room.host == player.id:
        connected = [p for p in room.players.values() if p.connected]
        if len(connected) < 2:
            await send(player, {"type": "error", "message": "At least two connected players are required."})
        elif any(not p.ready for p in connected if p.id != room.host):
            await send(player, {"type": "error", "message": "All guests must be ready."})
        else:
            room.phase, room.started = "match", now
            for p in room.players.values():
                spawn(p, now)
            await broadcast(room, {"type": "start", "map": room.map, "score_limit": room.score_limit,
                                   "minutes": room.minutes, "players": [p.public(now) for p in room.players.values()]})
    elif kind == "deploy" and room.phase == "match" and not player.deployed:
        player.deployed = True
        spawn(player, now)
        await send(player, {"type": "respawn", "x": player.x, "y": player.y, "z": player.z})
    elif kind == "move" and room.phase == "match" and player.deployed and player.hp > 0:
        values = [data.get(key) for key in ("x", "y", "z", "yaw")]
        if not all(finite_number(v) for v in values):
            return
        x, y, z, yaw = values
        elapsed = min(.25, max(0, now-player.last_move))
        if (.9 <= y <= 3.2 and abs(x) <= 30 and abs(z) <= 30
                and abs(yaw) <= 100000 and math.hypot(x-player.x, z-player.z) <= .35+12*elapsed
                and not position_blocked(x, z, room)):
            player.x, player.y, player.z, player.yaw = x, y, z, yaw
        player.last_move = now
    elif kind == "shoot":
        await fire(room, player, data)
    elif kind == "reload" and room.phase == "match" and player.hp > 0:
        index = data.get("weapon")
        if isinstance(index, int) and not isinstance(index, bool) and 0 <= index < len(WEAPONS):
            ammo, spec = player.inventory[index], WEAPONS[index]
            if not spec.get("melee") and not ammo["reloading"] and ammo["mag"] < spec["mag"] and ammo["reserve"] > 0:
                ammo["reloading"] = now+spec["reload"]


def install(app, save_results):
    @app.websocket("/ws/{code}")
    async def websocket_room(ws: WebSocket, code: str):
        await ws.accept()
        player = room = None
        try:
            code = code.upper()
            if not ROOM_CODE.fullmatch(code):
                await ws.send_json({"type": "error", "message": "Room codes must contain five letters or digits 2–9."})
                await ws.close(code=1008)
                return
            raw = await asyncio.wait_for(ws.receive_text(), 10)
            if len(raw) > 4096:
                await ws.close(code=1009)
                return
            data = json.loads(raw)
            if not isinstance(data, dict) or data.get("type") != "join":
                await ws.close(code=1008)
                return
            try:
                player_id = str(uuid.UUID(data.get("id", "")))
            except (ValueError, TypeError, AttributeError):
                await ws.close(code=1008)
                return
            name = data.get("name")
            if not isinstance(name, str) or not name.strip() or len(name.strip()) > 20:
                await ws.close(code=1008)
                return
            room = rooms.get(code)
            if data.get("create") is True:
                if room:
                    await ws.send_json({"type": "error", "message": "Room code already in use."})
                    await ws.close(code=1008)
                    return
                room = Room(code, player_id)
                rooms[code] = room
                room.task = asyncio.create_task(tick(room, save_results))
            elif room is None:
                await ws.send_json({"type": "error", "message": "Room not found."})
                await ws.close(code=1008)
                return
            existing = room.players.get(player_id)
            if existing:
                if existing.connected or not secrets.compare_digest(str(data.get("token", "")), existing.token):
                    await ws.send_json({"type": "error", "message": "Player already in room or reconnect token is invalid."})
                    await ws.close(code=1008)
                    return
                player = existing
                player.ws, player.connected, player.disconnected_at = ws, True, 0
            else:
                if len(room.players) >= 8 or room.phase != "lobby":
                    await ws.send_json({"type": "error", "message": "Room is full or the match has started."})
                    await ws.close(code=1008)
                    return
                slot = next(i for i in range(8) if all(p.slot != i for p in room.players.values()))
                player = Player(player_id, name.strip(), secrets.token_urlsafe(24), ws, slot)
                room.players[player_id] = player
            await send(player, {"type": "joined", "code": code, "id": player.id, "token": player.token,
                                "phase": room.phase})
            await broadcast(room, room.lobby())
            if room.phase == "match":
                await send(player, {"type": "start", "map": room.map, "score_limit": room.score_limit,
                                    "minutes": room.minutes,
                                    "players": [p.public(time.monotonic()) for p in room.players.values()],
                                    "reconnected": True})
            while True:
                raw = await ws.receive_text()
                if len(raw) > 4096:
                    await ws.close(code=1009)
                    break
                now = time.monotonic()
                player.message_times = [t for t in player.message_times if now-t < 1]
                player.message_times.append(now)
                if len(player.message_times) > 60:
                    await ws.close(code=1008)
                    break
                data = json.loads(raw)
                if isinstance(data, dict):
                    await command(room, player, data)
        except WebSocketDisconnect:
            pass
        except (json.JSONDecodeError, asyncio.TimeoutError):
            await ws.close(code=1008)
        except Exception:
            LOG.exception("WebSocket room error")
            try:
                await ws.close(code=1011)
            except RuntimeError:
                pass
        finally:
            if player and player.ws is ws:
                player.connected, player.ws, player.disconnected_at = False, None, time.monotonic()
                if room:
                    await broadcast(room, room.lobby())
