"""WANCOM internal sentiment API. Customer App never calls this service directly."""
import os
import secrets
from contextlib import asynccontextmanager
from typing import List

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from predict_onnx import load_models, predict_review


@asynccontextmanager
async def lifespan(_: FastAPI):
    load_models()
    yield


app = FastAPI(title="WANCOM ISP Sentiment Service", version="4.0.0", lifespan=lifespan)


class TextIn(BaseModel):
    text: str = Field(min_length=1, max_length=5000)


class BatchIn(BaseModel):
    texts: List[str] = Field(min_length=1, max_length=100)


def internal_auth(x_service_secret: str | None = Header(default=None)):
    expected = os.getenv("SENTIMENT_SERVICE_SECRET", "")
    if not expected:
        raise HTTPException(status_code=503, detail="Sentiment service credential is not configured")
    if not x_service_secret or not secrets.compare_digest(expected, x_service_secret):
        raise HTTPException(status_code=401, detail="Invalid service credential")


@app.get("/health")
def health():
    bundle = load_models()
    return {"status": "ok", "model_version": bundle["model_version"], "topic_model": bundle["topic"] is not None}


@app.post("/predict", dependencies=[Depends(internal_auth)])
def predict(body: TextIn):
    return predict_review(body.text)


@app.post("/predict_batch", dependencies=[Depends(internal_auth)])
def predict_batch(body: BatchIn):
    return [predict_review(text) for text in body.texts]
