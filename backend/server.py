from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import httpx
import re
from pathlib import Path
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime, timedelta
from bson import ObjectId

# Configurar Logging primeiro para evitar erros de contexto
logging.basicConfig(level=logging.INFO, format='%(asctime )s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ.get('MONGO_URL', '')
db_name = os.environ.get('DB_NAME', 'gameboxd')
client = AsyncIOMotorClient(mongo_url)
db = client[db_name]

RAWG_API_KEY = os.environ.get('RAWG_API_KEY', '')
RAWG_BASE = "https://api.rawg.io/api"

app = FastAPI( )
api_router = APIRouter(prefix="/api")

# ========== MODELS ==========
class ClerkSyncRequest(BaseModel):
    clerk_id: str
    email: Optional[str] = None
    username: Optional[str] = None

class GameLogCreate(BaseModel):
    game_id: str
    status: str
    rating: Optional[float] = None

class ReviewCreate(BaseModel):
    game_id: str
    rating: float
    text: str

# ========== HELPERS ==========
def serialize_doc(doc):
    if doc is None: return None
    doc = dict(doc)
    if '_id' in doc:
        doc['id'] = str(doc['_id'])
        del doc['_id']
    for k, v in doc.items():
        if isinstance(v, ObjectId): doc[k] = str(v)
        elif isinstance(v, datetime): doc[k] = v.isoformat()
    return doc

# ========== RAWG API INTEGRATION ==========
async def rawg_fetch(endpoint: str, params: Optional[dict] = None):
    if params is None:
        params = {}
    params['key'] = RAWG_API_KEY
    async with httpx.AsyncClient(timeout=15.0 ) as c:
        r = await c.get(f"{RAWG_BASE}{endpoint}", params=params)
        try:
            r.raise_for_status()
        except Exception as e:
            logger.error(f"RAWG API Error: {r.status_code} - Endpoint: {endpoint}")
            raise
        return r.json()

def rawg_to_game(g: dict) -> dict:
    return {
        "id": str(g.get("id", "")),
        "title": g.get("name", ""),
        "cover_url": g.get("background_image", ""),
        "genres": [genre["name"] for genre in g.get("genres", [])],
        "avg_rating": g.get("rating", 0),
        "source": "rawg"
    }

def _franchise_key(name: str) -> str:
    """Heuristic key to avoid repeated games from the same franchise."""
    if not name:
        return ""
    cleaned = re.sub(r"[^a-z0-9\s]", " ", name.lower())
    tokens = [t for t in cleaned.split() if t]
    if not tokens:
        return ""

    stopwords = {
        "the", "a", "an", "edition", "complete", "definitive", "remastered",
        "ultimate", "enhanced", "game", "year", "goty", "wild", "hunt",
        "directors", "cut", "collection", "trilogy",
        "blood", "wine", "hearts", "stone", "expansion", "dlc", "pack",
        "bonus", "digital", "deluxe", "royal", "version",
    }
    roman = {"i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"}
    # Keep numbers (e.g., "witcher 3"), remove DLC/edition noise.
    filtered = [t for t in tokens if t not in stopwords and t not in roman]
    if not filtered:
        filtered = tokens

    # Use up to first 2 meaningful tokens as franchise identity.
    return " ".join(filtered[:2])

def _franchise_key_from_game(game: dict) -> str:
    # Prefer slug when available; it is more stable than name.
    slug = (game.get("slug") or "").replace("-", " ").strip()
    if slug:
        return _franchise_key(slug)
    return _franchise_key(game.get("name") or "")

def _append_unique_games(
    destination: list,
    candidates: list,
    max_items: int,
    selected_ids: set,
    selected_titles: set,
    selected_covers: set,
    selected_franchises: set,
    require_cover: bool = True,
):
    for game in candidates:
        game_id = game.get("id")
        title = (game.get("name") or "").strip().lower()
        cover = (game.get("background_image") or "").strip().lower()
        franchise = _franchise_key_from_game(game)
        if (
            not game_id
            or game_id in selected_ids
            or (title and title in selected_titles)
            or (cover and cover in selected_covers)
            or (franchise and franchise in selected_franchises)
            or (require_cover and not cover)
        ):
            continue

        destination.append(game)
        selected_ids.add(game_id)
        if title:
            selected_titles.add(title)
        if cover:
            selected_covers.add(cover)
        if franchise:
            selected_franchises.add(franchise)
        if len(destination) >= max_items:
            break

@api_router.get("/rawg/popular")
async def rawg_popular(page: int = 1, page_size: int = 12):
    try:
        # Blend "new" + "famous":
        # 1) Recently released games ordered by added count (strong popularity signal)
        # 2) High-rated fallback to keep quality if recent pool is too small
        today = datetime.utcnow().date()
        one_year_ago = today - timedelta(days=365)
        dates_window = f"{one_year_ago.isoformat()},{today.isoformat()}"

        recent_params = {
            "ordering": "-added",
            "page_size": max(page_size * 2, 20),
            "page": page,
            "dates": dates_window,
            "metacritic": "70,100",
        }

        # Primary query: recent + popular + solid quality.
        try:
            recent_data = await rawg_fetch("/games", recent_params)
        except Exception as recent_error:
            logger.warning(f"Popular primary query failed, using fallback: {recent_error}")
            # Fallback query without dates/metacritic constraints (more permissive).
            recent_data = await rawg_fetch(
                "/games",
                {
                    "ordering": "-added",
                    "page_size": max(page_size * 2, 20),
                    "page": page,
                },
            )

        selected = []
        selected_ids = set()
        selected_titles = set()
        selected_covers = set()
        selected_franchises = set()
        _append_unique_games(
            destination=selected,
            candidates=recent_data.get("results", []),
            max_items=page_size,
            selected_ids=selected_ids,
            selected_titles=selected_titles,
            selected_covers=selected_covers,
            selected_franchises=selected_franchises,
            require_cover=True,
        )

        if len(selected) < page_size:
            try:
                famous_data = await rawg_fetch(
                    "/games",
                    {
                        "ordering": "-rating",
                        "page_size": page_size,
                        "page": page,
                        "metacritic": "85,100",
                    },
                )
            except Exception as famous_error:
                logger.warning(f"Popular famous query failed, using fallback: {famous_error}")
                famous_data = await rawg_fetch(
                    "/games",
                    {
                        "ordering": "-metacritic",
                        "page_size": page_size,
                        "page": page,
                    },
                )
            _append_unique_games(
                destination=selected,
                candidates=famous_data.get("results", []),
                max_items=page_size,
                selected_ids=selected_ids,
                selected_titles=selected_titles,
                selected_covers=selected_covers,
                selected_franchises=selected_franchises,
                require_cover=True,
            )

        return {"results": [rawg_to_game(g) for g in selected]}
    except Exception as e:
        logger.error(f"Error in popular: {str(e)}")
        raise HTTPException(status_code=502, detail=f"RAWG API error: {str(e)}")

@api_router.get("/rawg/fps-games")
async def rawg_fps_games(page: int = 1, page_size: int = 12):
    try:
        data = await rawg_fetch("/games", {"ordering": "-added", "page_size": page_size, "page": page, "genres": "shooter", "tags": "multiplayer"})
        return {"results": [rawg_to_game(g) for g in data.get("results", [])]}
    except Exception as e:
        logger.error(f"Error in fps-games: {str(e)}")
        raise HTTPException(status_code=502, detail=f"RAWG API error: {str(e)}")

@api_router.get("/rawg/top-rated")
async def rawg_top_rated(page: int = 1, page_size: int = 12):
    try:
        selected = []
        selected_ids = set()
        selected_titles = set()
        selected_covers = set()
        selected_franchises = set()

        # Primary: acclaimed + popular right now
        try:
            data = await rawg_fetch(
                "/games",
                {"ordering": "-rating", "page_size": max(page_size * 2, 20), "page": page, "metacritic": "80,100"},
            )
        except Exception as primary_error:
            logger.warning(f"Top-rated primary query failed, using fallback: {primary_error}")
            # Fallback: pure metacritic ranking
            data = await rawg_fetch(
                "/games",
                {"ordering": "-metacritic", "page_size": max(page_size * 2, 20), "page": page},
            )
        _append_unique_games(
            destination=selected,
            candidates=data.get("results", []),
            max_items=page_size,
            selected_ids=selected_ids,
            selected_titles=selected_titles,
            selected_covers=selected_covers,
            selected_franchises=selected_franchises,
            require_cover=True,
        )

        # Final fallback if still short: popular by added, still unique.
        if len(selected) < page_size:
            fallback_data = await rawg_fetch(
                "/games",
                {"ordering": "-added", "page_size": page_size, "page": page},
            )
            _append_unique_games(
                destination=selected,
                candidates=fallback_data.get("results", []),
                max_items=page_size,
                selected_ids=selected_ids,
                selected_titles=selected_titles,
                selected_covers=selected_covers,
                selected_franchises=selected_franchises,
                require_cover=True,
            )

        return {"results": [rawg_to_game(g) for g in selected]}
    except Exception as e:
        logger.error(f"Error in top-rated: {str(e)}")
        raise HTTPException(status_code=502, detail=f"RAWG API error: {str(e)}")

@api_router.get("/rawg/search")
async def rawg_search(query: str, page: int = 1, page_size: int = 20):
    data = await rawg_fetch("/games", {"search": query, "page_size": page_size, "page": page})
    return {"results": [rawg_to_game(g) for g in data.get("results", [])]}

@api_router.get("/rawg/game/{game_id}")
async def rawg_game_detail(game_id: str):
    data = await rawg_fetch(f"/games/{game_id}")
    return rawg_to_game(data)

# ========== AUTH (CLERK SYNC) ==========

# ========== AUTH (CLERK SYNC) ==========
@api_router.post("/auth/clerk-sync")
async def clerk_sync(data: ClerkSyncRequest):
    """Sync Clerk user to MongoDB and create/return user record."""
    existing = await db.users.find_one({"clerk_id": data.clerk_id})
    if existing:
        return {"user_id": str(existing['_id']), "username": existing['username']}
    
    # Generate username from email if not provided
    display_name = data.username or (data.email.split('@')[0] if data.email else "User")
    # Ensure username is unique by appending a number if needed
    base_name = display_name
    counter = 1
    while await db.users.find_one({"username": display_name}):
        display_name = f"{base_name}{counter}"
        counter += 1
    user_dict = {
        "username": display_name,
        "email": data.email.lower().strip() if data.email else "",
        "clerk_id": data.clerk_id,
        "created_at": datetime.utcnow()
    }
    result = await db.users.insert_one(user_dict)
    return {"user_id": str(result.inserted_id), "username": display_name}

@api_router.patch("/auth/username")
async def update_username(clerk_id: str, new_username: str):
    """Update user's username after registration. Clerk ID is required for authentication."""
    if not new_username or len(new_username) < 3:
        raise HTTPException(status_code=400, detail="Username must be at least 3 characters")
    # Check if username already exists for another user
    existing = await db.users.find_one({"username": new_username})
    if existing and existing['clerk_id'] != clerk_id:
        raise HTTPException(status_code=400, detail="Username already taken")
    result = await db.users.update_one(
        {"clerk_id": clerk_id},
        {"$set": {"username": new_username, "updated_at": datetime.utcnow()}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"username": new_username, "status": "updated"}

# ========== REVIEWS & LOGS ==========
@api_router.post("/logs")
async def create_log(log: GameLogCreate, user_id: str):
    log_dict = {"user_id": user_id, "game_id": log.game_id, "status": log.status, "rating": log.rating, "updated_at": datetime.utcnow()}
    result = await db.game_logs.insert_one(log_dict)
    return serialize_doc(log_dict)

@api_router.get("/health")
async def health_check():
    return {"status": "ok", "backend": "FastAPI + MongoDB + Clerk Sync"}

app.include_router(api_router)
app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)
