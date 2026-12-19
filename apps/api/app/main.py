from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.celestial import router as celestial_router


app = FastAPI(title="Physics Lab API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["POST"],
    allow_headers=["*"],
)
app.include_router(celestial_router)


@app.get("/healthz", include_in_schema=False)
def health():
    return {"status": "ok"}
