# WANCOM Sentiment Service

Internal FastAPI/ONNX service for classifying customer complaints by sentiment, topic, certainty and priority. Customer App submits complaints to Customer Service; Customer Service calls this API.

```bash
cd sentiment-service
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
set -a
source ../customer-service/.env
set +a
export SENTIMENT_SERVICE_SECRET="$INTERNAL_SERVICE_SECRET"
python -m uvicorn server:app --host 127.0.0.1 --port 8000
```

Health check:

```bash
curl http://127.0.0.1:8000/health
```

The API is internal. Do not expose port 8000 to the mobile app or public internet.
