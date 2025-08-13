from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Literal, Dict, Any
import uuid
from datetime import datetime, timedelta, timezone


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")


# -------------------- MODELS --------------------
EntryType = Literal["Skill", "Tool", "Library", "Framework", "Concept", "Project"]


class EntryBase(BaseModel):
    title: str
    type: EntryType
    date: datetime
    tags: List[str] = Field(default_factory=list)
    timeSpentMinutes: int = Field(ge=0)
    notes: str = ""


class EntryCreate(EntryBase):
    pass


class EntryUpdate(BaseModel):
    title: Optional[str] = None
    type: Optional[EntryType] = None
    date: Optional[datetime] = None
    tags: Optional[List[str]] = None
    timeSpentMinutes: Optional[int] = Field(default=None, ge=0)
    notes: Optional[str] = None


class Entry(EntryBase):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    createdAt: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class StatusCheck(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    client_name: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class StatusCheckCreate(BaseModel):
    client_name: str


# -------------------- HELPERS --------------------

def to_datetime(value: Any) -> datetime:
    if isinstance(value, datetime):
        return value
    if isinstance(value, str):
        # Accept both date-only and iso datetime
        try:
            if len(value) == 10:
                return datetime.fromisoformat(value + "T00:00:00+00:00")
            return datetime.fromisoformat(value)
        except Exception:
            # Fallback to parse without timezone and set UTC
            dt = datetime.fromisoformat(value.replace("Z", "+00:00").split(".")[0])
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    raise ValueError("Invalid date format")


def week_start(dt: datetime) -> datetime:
    # Normalize to UTC and Monday start
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    dt = dt.astimezone(timezone.utc)
    monday = dt - timedelta(days=dt.weekday())
    return monday.replace(hour=0, minute=0, second=0, microsecond=0)


# -------------------- ROUTES --------------------

@api_router.get("/")
async def root():
    return {"message": "Hello World"}


# Health/sample endpoints (kept)
@api_router.post("/status", response_model=StatusCheck)
async def create_status_check(input: StatusCheckCreate):
    status_obj = StatusCheck(client_name=input.client_name)
    await db.status_checks.insert_one(status_obj.model_dump())
    return status_obj


@api_router.get("/status", response_model=List[StatusCheck])
async def get_status_checks():
    status_checks = await db.status_checks.find({}, {"_id": 0}).to_list(1000)
    return [StatusCheck(**status_check) for status_check in status_checks]


# --------- Learning Entries CRUD ---------
@api_router.post("/entries", response_model=Entry)
async def create_entry(payload: EntryCreate):
    try:
        dt = to_datetime(payload.date)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid date format")

    entry = Entry(
        title=payload.title.strip(),
        type=payload.type,
        date=dt,
        tags=[t.strip() for t in payload.tags if t.strip()],
        timeSpentMinutes=payload.timeSpentMinutes,
        notes=payload.notes or "",
    )
    await db.entries.insert_one(entry.model_dump())
    return entry


@api_router.get("/entries", response_model=List[Entry])
async def list_entries():
    items = await db.entries.find({}, {"_id": 0}).sort("date", -1).to_list(1000)
    return [Entry(**it) for it in items]


@api_router.put("/entries/{entry_id}", response_model=Entry)
async def update_entry(entry_id: str, payload: EntryUpdate):
    existing = await db.entries.find_one({"id": entry_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Entry not found")

    update_doc: Dict[str, Any] = {}
    for field, value in payload.model_dump(exclude_unset=True).items():
        if field == "date" and value is not None:
            update_doc[field] = to_datetime(value)
        elif field == "tags" and value is not None:
            update_doc[field] = [t.strip() for t in value if t and t.strip()]
        elif value is not None:
            update_doc[field] = value

    if not update_doc:
        return Entry(**existing)

    await db.entries.update_one({"id": entry_id}, {"$set": update_doc})
    updated = await db.entries.find_one({"id": entry_id}, {"_id": 0})
    return Entry(**updated)


@api_router.delete("/entries/{entry_id}")
async def delete_entry(entry_id: str):
    res = await db.entries.delete_one({"id": entry_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Entry not found")
    return {"ok": True}


@api_router.get("/entries/weekly-stats")
async def weekly_stats(weeks: int = 12):
    weeks = max(1, min(weeks, 52))
    now = datetime.now(timezone.utc)
    current_week_start = week_start(now)
    start = current_week_start - timedelta(weeks=weeks - 1)

    cursor = db.entries.find({"date": {"$gte": start}}, {"_id": 0, "date": 1, "timeSpentMinutes": 1})
    rows = await cursor.to_list(5000)

    buckets: Dict[str, int] = {}
    for r in rows:
        dt = to_datetime(r["date"]) if isinstance(r["date"], str) else r["date"]
        ws = week_start(dt)
        key = ws.date().isoformat()
        buckets[key] = buckets.get(key, 0) + int(r.get("timeSpentMinutes", 0))

    # Build ordered series for each week window
    series = []
    max_minutes = 0
    ws = start
    for _ in range(weeks):
        key = ws.date().isoformat()
        total = buckets.get(key, 0)
        max_minutes = max(max_minutes, total)
        series.append({
            "weekStart": key,
            "totalMinutes": total,
        })
        ws = ws + timedelta(days=7)

    return {"series": series, "maxMinutes": max_minutes}


# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()