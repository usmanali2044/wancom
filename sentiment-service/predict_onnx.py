"""
ISP feedback sentiment + topic prediction (v4, ONNX version).

Needs only:  numpy, onnxruntime   (python -m pip install numpy onnxruntime)
Files needed in the same folder: sentiment_model.onnx, topic_model.onnx, preprocess.py, predict_onnx.py
(model_meta.json is optional; the same values are also stored inside the .onnx metadata)

    from predict_onnx import predict_review
    predict_review("net nahi chal raha")
    -> {"label": "negative", "confidence": 0.93, "probs": {...}, "priority": "HIGH",
        "model_version": "...", "certainty": "high", "uncertain": False,
        "topic": "outage", "topic_confidence": 0.81}

label      ALWAYS exactly one of negative | neutral | positive
certainty  "high"   confidence >= high_threshold (0.80)
           "medium" uncertain_threshold (0.60) <= confidence < high_threshold
           "low"    confidence < uncertain_threshold OR (top1 - top2) < margin (0.15)
uncertain  True when certainty == "low"
priority   HIGH  negative, confidence >= 0.70 and not uncertain
           LOW   positive, confidence >= 0.70 and not uncertain
           NORMAL otherwise (uncertain -> NORMAL)
topic      billing | slow_speed | outage | technician | package | support | other
Empty / unusable input (None, "", numbers, bool, NaN ...) -> neutral, confidence 0.0, certainty "low",
uncertain True, topic "other", topic_confidence 0.0.
"""
import json
import math
import os
import sys
import threading
import warnings

_HERE = os.path.dirname(os.path.abspath(__file__))
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)

import numpy as np  # noqa: E402

from preprocess import normalize_text  # noqa: E402  (same function used in training)

LABELS = ("negative", "neutral", "positive")
TOPICS = ("billing", "slow_speed", "outage", "technician", "package", "support", "other")
PRIORITY_CONF_THRESHOLD = 0.70
DEFAULT_UNCERTAIN_THRESHOLD = 0.60
DEFAULT_HIGH_THRESHOLD = 0.80
DEFAULT_MARGIN = 0.15
CHUNK = 32          # onnxruntime returns dense TF-IDF internally -> keep batches small

_CACHE = {}
_LOCK = threading.Lock()


def _path(name, folder=None):
    folder = os.fspath(folder) if folder else _HERE
    return os.path.join(os.path.expanduser(folder), name)


def load_models(folder=None, use_cache=True):
    """Load (and cache) both ONNX sessions + metadata. Thread-safe."""
    key = os.path.abspath(folder or _HERE)
    if use_cache and key in _CACHE:
        return _CACHE[key]
    with _LOCK:
        if use_cache and key in _CACHE:
            return _CACHE[key]
        import onnxruntime as ort
        so = ort.SessionOptions()
        so.log_severity_level = 3
        sp, tp = _path("sentiment_model.onnx", folder), _path("topic_model.onnx", folder)
        if not os.path.isfile(sp):
            raise FileNotFoundError("Model file not found: %s" % sp)
        sent = ort.InferenceSession(sp, so, providers=["CPUExecutionProvider"])
        topic = ort.InferenceSession(tp, so, providers=["CPUExecutionProvider"]) if os.path.isfile(tp) else None
        meta = dict(sent.get_modelmeta().custom_metadata_map)
        mp = _path("model_meta.json", folder)
        if os.path.isfile(mp):
            with open(mp, encoding="utf-8") as f:
                meta.update({k: v if isinstance(v, str) else json.dumps(v) for k, v in json.load(f).items()})
        labels = json.loads(meta.get("labels", json.dumps(list(LABELS))))
        tlabels = json.loads(dict(topic.get_modelmeta().custom_metadata_map).get("labels", "[]")) if topic else []
        bundle = {"sent": sent, "topic": topic, "labels": [str(x) for x in labels], "topic_labels": [str(x) for x in tlabels],
                  "model_version": meta.get("model_version", "unknown")}
        if use_cache:
            _CACHE[key] = bundle
    return bundle


def clear_cache():
    with _LOCK:
        _CACHE.clear()


def _num(x, default):
    """Threshold argument -> float in [0, 1]; bad values fall back to the default (never crash)."""
    try:
        v = float(x)
    except (TypeError, ValueError):
        return default
    if isinstance(x, bool) or math.isnan(v):
        return default
    return min(1.0, max(0.0, v))


def _thresholds(uncertain_threshold, high_threshold, margin):
    return (_num(uncertain_threshold, DEFAULT_UNCERTAIN_THRESHOLD), _num(high_threshold, DEFAULT_HIGH_THRESHOLD),
            _num(margin, DEFAULT_MARGIN))


def certainty_from_probs(probs, uncertain_threshold=DEFAULT_UNCERTAIN_THRESHOLD,
                         high_threshold=DEFAULT_HIGH_THRESHOLD, margin=DEFAULT_MARGIN):
    ut, ht, mg = _thresholds(uncertain_threshold, high_threshold, margin)
    vals = sorted((float(probs.get(lab, 0.0)) for lab in LABELS), reverse=True)
    conf, gap = vals[0], vals[0] - vals[1]
    if conf < ut or gap < mg:
        return "low"
    if conf >= ht:
        return "high"
    return "medium"


def priority_of(label, conf, uncertain):
    if uncertain:
        return "NORMAL"
    if label == "negative" and conf >= PRIORITY_CONF_THRESHOLD:
        return "HIGH"
    if label == "positive" and conf >= PRIORITY_CONF_THRESHOLD:
        return "LOW"
    return "NORMAL"


def _empty_result(model_version):
    return {"label": "neutral", "confidence": 0.0, "probs": {lab: 0.0 for lab in LABELS}, "priority": "NORMAL",
            "model_version": model_version, "certainty": "low", "uncertain": True, "topic": "other",
            "topic_confidence": 0.0}


def _build(probs, topic_probs, version, th):
    label = max(LABELS, key=lambda lab: probs[lab])
    conf = probs[label]
    cert = certainty_from_probs(probs, *th)
    uncertain = cert == "low"
    if topic_probs:
        topic = max(topic_probs, key=topic_probs.get)
        tconf = round(float(topic_probs[topic]), 4)
    else:
        topic, tconf = "other", 0.0
    return {"label": label, "confidence": round(conf, 4), "probs": probs,
            "priority": priority_of(label, conf, uncertain), "model_version": version,
            "certainty": cert, "uncertain": uncertain, "topic": topic, "topic_confidence": tconf}


def _run(sess, cleaned):
    out = []
    for i in range(0, len(cleaned), CHUNK):
        arr = np.array(cleaned[i:i + CHUNK], dtype=object).reshape(-1, 1)
        out.append(sess.run(["probabilities"], {"input": arr})[0])
    return np.concatenate(out)


def _probs_rows(sess, cleaned, classes, allowed):
    rows = []
    for row in _run(sess, cleaned):
        d = {lab: 0.0 for lab in allowed}
        for cls, p in zip(classes, row):
            if cls in d:
                d[cls] = round(float(p), 4)
        rows.append(d)
    return rows


def _predict_cleaned(cleaned, bundle, th):
    probs = _probs_rows(bundle["sent"], cleaned, bundle["labels"], LABELS)
    if bundle["topic"] is not None:
        tprobs = _probs_rows(bundle["topic"], cleaned, bundle["topic_labels"], TOPICS)
    else:
        tprobs = [None] * len(cleaned)
    return [_build(p, t, bundle["model_version"], th) for p, t in zip(probs, tprobs)]


def _warn_failure(exc):
    warnings.warn("predict failed, returned neutral with confidence 0.0 (%s: %s)" % (type(exc).__name__, exc),
                  RuntimeWarning, stacklevel=3)


def predict_review(text, folder=None, use_cache=True, uncertain_threshold=DEFAULT_UNCERTAIN_THRESHOLD,
                   high_threshold=DEFAULT_HIGH_THRESHOLD, margin=DEFAULT_MARGIN):
    """Predict sentiment + topic for ONE feedback text. Never crashes on bad input."""
    bundle = load_models(folder, use_cache=use_cache)
    clean = normalize_text(text)
    if not clean:
        return _empty_result(bundle["model_version"])
    try:
        return _predict_cleaned([clean], bundle, _thresholds(uncertain_threshold, high_threshold, margin))[0]
    except Exception as e:  # never crash the caller, but do not hide the problem silently
        _warn_failure(e)
        return _empty_result(bundle["model_version"])


def predict_batch(texts, folder=None, use_cache=True, uncertain_threshold=DEFAULT_UNCERTAIN_THRESHOLD,
                  high_threshold=DEFAULT_HIGH_THRESHOLD, margin=DEFAULT_MARGIN):
    """Predict a list of texts. Broken items give the empty result, never an exception."""
    bundle = load_models(folder, use_cache=use_cache)
    version = bundle["model_version"]
    th = _thresholds(uncertain_threshold, high_threshold, margin)
    if texts is None:
        return []
    if isinstance(texts, (str, bytes)):
        texts = [texts]
    try:
        items = list(texts)
    except TypeError:
        items = [texts]
    cleaned = [normalize_text(t) for t in items]
    results = [_empty_result(version) for _ in items]
    idx = [i for i, c in enumerate(cleaned) if c]
    if not idx:
        return results
    try:
        for i, r in zip(idx, _predict_cleaned([cleaned[i] for i in idx], bundle, th)):
            results[i] = r
    except Exception:  # fall back to one-by-one so a single bad item cannot break the batch
        for i in idx:
            try:
                results[i] = _predict_cleaned([cleaned[i]], bundle, th)[0]
            except Exception as e:
                _warn_failure(e)
    return results


if __name__ == "__main__":
    demo = sys.argv[1:] or [
        "net nahi chal raha subah se",
        "bill ki payment kaise karun",
        "shukriya, ab internet theek chal raha hai",
        "Worst service ever!!! switching to another ISP",
        "",
    ]
    for t in demo:
        # ensure_ascii keeps the demo safe on Windows consoles that are not UTF-8
        print(json.dumps({"text": t, **predict_review(t)}, ensure_ascii=True))
