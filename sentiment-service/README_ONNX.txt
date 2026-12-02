ISP Sentiment v4 - ONNX files
=============================
sentiment_model.onnx  : sentiment model (negative / neutral / positive)
topic_model.onnx      : topic model (billing, other, outage, package, slow_speed, support, technician)
model_meta.json       : labels order, thresholds (0.60 / 0.80 / margin 0.15 / priority 0.70), version
preprocess.py         : text normalization (MUST run before the model; same code used in training)
predict_onnx.py       : Python reference inference (needs: python -m pip install numpy onnxruntime)

Model input : string tensor, shape [N, 1], name "input" = normalize_text(raw_text)
              (empty string after normalization -> do not call model; return neutral, confidence 0)
Model output: "label" [N] string, "probabilities" [N, 3] in order negative, neutral, positive
Ops used    : standard ONNX (opset 17) + ai.onnx.ml LinearClassifier/Normalizer + com.microsoft Tokenizer

Python test:
  python predict_onnx.py "net 3 din se band hai"
