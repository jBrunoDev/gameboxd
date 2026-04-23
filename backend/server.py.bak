from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import httpx
from pathlib import Path
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime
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

@api_router.get("/rawg/popular")
async def rawg_popular(page: int = 1, page_size: int = 12):
    data = await rawg_fetch("/games", {"ordering": "-metacritic", "page_size": page_size, "page": page, "metacritic": "75,100"})
    return {"results": [rawg_to_game(g) for g in data.get("results", [])]}

@api_router.get("/rawg/fps-games")
async def rawg_fps_games(page: int = 1, page_size: int = 12):
    data = await rawg_fetch("/games", {"ordering": "-added", "page_size": page_size, "page": page, "genres": "shooter", "tags": "multiplayer"})
    return {"results": [rawg_to_game(g) for g in data.get("results", [])]}

@api_router.get("/rawg/top-rated")
async def rawg_top_rated(page: int = 1, page_size: int = 12):
    data = await rawg_fetch("/games", {"ordering": "-added", "page_size": page_size, "page": page, "metacritic": "80,100"})
    return {"results": [rawg_to_game(g) for g in data.get("results", [])]}

@api_router.get("/rawg/search")
async def rawg_search(query: str, page: int = 1, page_size: int = 20):
    data = await rawg_fetch("/games", {"search": query, "page_size": page_size, "page": page})
    return {"results": [rawg_to_game(g) for g in data.get("results", [])]}

@api_router.get("/rawg/game/{game_id}")
async def rawg_game_detail(game_id: str):
    data = await rawg_fetch(f"/games/{game_id}")
    return rawg_to_game(data)

# ========== AUTH (CLERK SYNC) ==========
@api_router.post("/auth/clerk-sync")
async def clerk_sync(data: ClerkSyncRequest):
    existing = await db.users.find_one({"clerk_id": data.clerk_id})
    if existing:
        return {"user_id": str(existing['_id']), "username": existing['username']}
    
    display_name = data.username or (data.email.split('@')[0] if data.email else "User")
    user_dict = {
        "username": display_name,
        "email": data.email.lower().strip() if data.email else "",
        "clerk_id": data.clerk_id,
        "created_at": datetime.utcnow()
    }
    result = await db.users.insert_one(user_dict)
    return {"user_id": str(result.inserted_id), "username": display_name}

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
