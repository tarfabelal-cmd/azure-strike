"""Azure Strike's local profile and static-file server."""
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
import logging
import sqlite3
import uuid

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parent
DB = ROOT / "azure_strike.sqlite3"
logging.basicConfig(level=logging.INFO)
app = FastAPI(title="Azure Strike")


class RevalidatingStaticFiles(StaticFiles):
    async def get_response(self, path, scope):
        response = await super().get_response(path, scope)
        response.headers["Cache-Control"] = "no-cache"
        return response


app.mount("/static", RevalidatingStaticFiles(directory=ROOT / "static"), name="static")

CATALOG = [
    {"id": "azure", "name": "Azure", "color": "#2f7bff", "price": 0},
    {"id": "glacier", "name": "Glacier", "color": "#8be9ff", "price": 100},
    {"id": "violet", "name": "Violet", "color": "#ae79ff", "price": 160},
    {"id": "solar", "name": "Solar", "color": "#ffc34d", "price": 220},
]
ACHIEVEMENTS = [
    ("First Contact", "kills", 1), ("Sharp Start", "kills", 10), ("Eliminator", "kills", 25),
    ("Veteran", "kills", 50), ("Century", "kills", 100), ("First Win", "wins", 1),
    ("Winning Ways", "wins", 5), ("Champion", "wins", 10), ("Legend", "wins", 25),
    ("First Drop", "matches", 1), ("Regular", "matches", 5), ("Committed", "matches", 10),
    ("Arena Expert", "matches", 25), ("Arena Veteran", "matches", 50),
    ("Survivor", "best_wave", 1), ("Wave Breaker", "best_wave", 5),
    ("Unstoppable", "best_wave", 10), ("Last Stand", "best_wave", 15),
    ("Rising Star", "level", 5), ("Elite", "level", 10),
    ("Precision", "headshots", 10), ("Deadeye", "headshots", 50),
]


def connect():
    db = sqlite3.connect(DB, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    return db


def initialize():
    with closing(connect()) as db, db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS profiles (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, xp INTEGER NOT NULL DEFAULT 0,
          coins INTEGER NOT NULL DEFAULT 0, kills INTEGER NOT NULL DEFAULT 0,
          deaths INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0,
          matches INTEGER NOT NULL DEFAULT 0, best_wave INTEGER NOT NULL DEFAULT 0,
          equipped TEXT NOT NULL DEFAULT 'azure'
        );
        CREATE TABLE IF NOT EXISTS ownership (
          player_id TEXT NOT NULL REFERENCES profiles(id), item_id TEXT NOT NULL,
          PRIMARY KEY (player_id, item_id)
        );
        CREATE TABLE IF NOT EXISTS daily_progress (
          player_id TEXT NOT NULL REFERENCES profiles(id), day TEXT NOT NULL,
          kills INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0,
          matches INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (player_id, day)
        );
        """)
        existing = {row[1] for row in db.execute("PRAGMA table_info(profiles)")}
        for column in ("shots", "hits", "headshots", "playtime"):
            if column not in existing:
                db.execute(f"ALTER TABLE profiles ADD COLUMN {column} INTEGER NOT NULL DEFAULT 0")


initialize()


class ProfileInput(BaseModel):
    id: str
    name: str = Field(default="Pilot", min_length=1, max_length=20)


class MatchInput(BaseModel):
    player_id: str
    kills: int = Field(ge=0, le=500)
    deaths: int = Field(ge=0, le=500)
    wave: int = Field(default=0, ge=0, le=1000)
    won: bool = False
    shots: int = Field(default=0, ge=0, le=100000)
    hits: int = Field(default=0, ge=0, le=100000)
    headshots: int = Field(default=0, ge=0, le=100000)
    playtime: int = Field(default=0, ge=0, le=86400)


class ShopInput(BaseModel):
    player_id: str
    item_id: str


def check_id(value: str) -> str:
    try:
        return str(uuid.UUID(value))
    except (ValueError, AttributeError):
        raise HTTPException(400, "Invalid player ID")


def profile(db, player_id):
    row = db.execute("SELECT * FROM profiles WHERE id=?", (check_id(player_id),)).fetchone()
    if row is None:
        raise HTTPException(404, "Profile not found")
    result = dict(row)
    result["owned"] = [r[0] for r in db.execute(
        "SELECT item_id FROM ownership WHERE player_id=?", (result["id"],))]
    result["level"] = 1 + result["xp"] // 500
    result["achievements"] = [{"name": name, "progress": min(target, result[field]),
                                "target": target, "complete": result[field] >= target}
                               for name, field, target in ACHIEVEMENTS]
    return result


def update_daily(db, player_id, kills, won):
    day = datetime.now(timezone.utc).date().isoformat()
    db.execute("""INSERT INTO daily_progress(player_id,day,kills,wins,matches) VALUES (?,?,?,?,1)
      ON CONFLICT(player_id,day) DO UPDATE SET kills=kills+excluded.kills,
      wins=wins+excluded.wins,matches=matches+1""", (player_id, day, kills, int(won)))


@app.get("/")
def index():
    return FileResponse(ROOT / "static" / "index.html")


@app.get("/viewer")
def viewer():
    return FileResponse(ROOT / "static" / "viewer.html")


@app.post("/api/profile")
def create_profile(data: ProfileInput):
    player_id = check_id(data.id)
    name = data.name.strip()
    if not name:
        raise HTTPException(400, "Name cannot be blank")
    with closing(connect()) as db, db:
        db.execute("""INSERT INTO profiles(id,name) VALUES (?,?)
          ON CONFLICT(id) DO UPDATE SET name=excluded.name""", (player_id, name))
        db.execute("INSERT OR IGNORE INTO ownership VALUES (?,?)", (player_id, "azure"))
        return profile(db, player_id)


@app.get("/api/profile/{player_id}")
def get_profile(player_id: str):
    with closing(connect()) as db:
        return profile(db, player_id)


@app.post("/api/match-result")
def match_result(data: MatchInput):
    if data.hits > data.shots or data.headshots > data.hits:
        raise HTTPException(400, "Invalid accuracy statistics")
    player_id = check_id(data.player_id)
    with closing(connect()) as db, db:
        profile(db, player_id)
        xp = data.kills * 25 + (100 if data.won else 25) + data.wave * 10
        coins = data.kills * 5 + (30 if data.won else 10) + data.wave * 2
        db.execute("""UPDATE profiles SET xp=xp+?, coins=coins+?, kills=kills+?,
          deaths=deaths+?, wins=wins+?, matches=matches+1,
          best_wave=MAX(best_wave,?),shots=shots+?,hits=hits+?,headshots=headshots+?,
          playtime=playtime+? WHERE id=?""",
                   (xp, coins, data.kills, data.deaths, int(data.won), data.wave,
                    data.shots, data.hits, data.headshots, data.playtime, player_id))
        update_daily(db, player_id, data.kills, data.won)
        return {"profile": profile(db, player_id), "xp_earned": xp, "coins_earned": coins}


@app.get("/api/shop")
def shop():
    return CATALOG


def find_item(item_id):
    item = next((item for item in CATALOG if item["id"] == item_id), None)
    if item is None:
        raise HTTPException(404, "Item not found")
    return item


@app.post("/api/shop/buy")
def buy(data: ShopInput):
    item = find_item(data.item_id)
    player_id = check_id(data.player_id)
    with closing(connect()) as db, db:
        db.execute("BEGIN IMMEDIATE")
        current = profile(db, player_id)
        if item["id"] in current["owned"]:
            raise HTTPException(400, "Already owned")
        if current["coins"] < item["price"]:
            raise HTTPException(400, "Not enough coins")
        db.execute("UPDATE profiles SET coins=coins-? WHERE id=?", (item["price"], player_id))
        db.execute("INSERT INTO ownership VALUES (?,?)", (player_id, item["id"]))
        return profile(db, player_id)


@app.post("/api/shop/equip")
def equip(data: ShopInput):
    item = find_item(data.item_id)
    player_id = check_id(data.player_id)
    with closing(connect()) as db, db:
        current = profile(db, player_id)
        if item["id"] not in current["owned"]:
            raise HTTPException(400, "Item not owned")
        db.execute("UPDATE profiles SET equipped=? WHERE id=?", (item["id"], player_id))
        return profile(db, player_id)


@app.get("/api/leaderboard")
def leaderboard(sort: str = "xp"):
    if sort not in ("xp", "kills", "best_wave"):
        raise HTTPException(400, "Invalid leaderboard sort")
    with closing(connect()) as db:
        return [dict(row) for row in db.execute(
            f"SELECT name,kills,wins,best_wave,xp FROM profiles ORDER BY {sort} DESC LIMIT 50")]


@app.get("/api/daily")
def daily(player_id: str):
    player_id = check_id(player_id)
    with closing(connect()) as db:
        profile(db, player_id)
        day = datetime.now(timezone.utc).date().isoformat()
        row = db.execute("SELECT kills,wins,matches FROM daily_progress WHERE player_id=? AND day=?",
                         (player_id, day)).fetchone()
        values = dict(row) if row else {"kills": 0, "wins": 0, "matches": 0}
        tasks = [("Score 10 eliminations or targets", "kills", 10), ("Finish 3 matches", "matches", 3),
                 ("Win a match", "wins", 1)]
        return {"date": day, "challenges": [{"name": name, "progress": min(values[key], goal),
                 "target": goal, "complete": values[key] >= goal} for name, key, goal in tasks]}


def save_online_results(players, winner, duration):
    results = {}
    with closing(connect()) as db, db:
        for player in players:
            if not db.execute("SELECT 1 FROM profiles WHERE id=?", (player.id,)).fetchone():
                continue
            won = player.id == winner
            xp = player.kills*25 + (100 if won else 25)
            coins = player.kills*5 + (30 if won else 10)
            db.execute("""UPDATE profiles SET xp=xp+?, coins=coins+?, kills=kills+?,
              deaths=deaths+?, wins=wins+?, matches=matches+1, shots=shots+?, hits=hits+?,
              headshots=headshots+?, playtime=playtime+? WHERE id=?""",
                       (xp, coins, player.kills, player.deaths, int(won), player.shots,
                        player.hits, player.headshots, max(0, min(86400, int(duration))), player.id))
            update_daily(db, player.id, player.kills, won)
            results[player.id] = {"profile": profile(db, player.id), "xp_earned": xp, "coins_earned": coins}
    return results


import multiplayer
multiplayer.install(app, save_online_results)


if __name__ == "__main__":
    import uvicorn
    print("Azure Strike: http://localhost:8000", flush=True)
    uvicorn.run(app, host="0.0.0.0", port=8000)
