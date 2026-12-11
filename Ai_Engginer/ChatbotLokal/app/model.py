from __future__ import annotations

import re
from pathlib import Path

import joblib

from .classification import Intent, answer_for, classification_for, rule_intent

MODEL_PATH = Path(__file__).resolve().parents[1] / "models" / "local_intent_pipeline.joblib"
DEFAULT_THRESHOLD = 0.35


def preprocess_text(text: str) -> str:
    text = text.lower()
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


class LocalIntentModel:
    def __init__(
        self,
        model_path: Path = MODEL_PATH,
        threshold: float = DEFAULT_THRESHOLD,
    ) -> None:
        if not model_path.exists():
            raise RuntimeError(
                f"Model lokal belum tersedia di {model_path}. Jalankan python train.py."
            )
        self._pipeline = joblib.load(model_path)
        self._threshold = threshold

    def predict(self, text: str) -> tuple[Intent, float]:
        rule = rule_intent(text)
        if rule:
            return rule

        probabilities = self._pipeline.predict_proba([text])[0]
        best_index = int(probabilities.argmax())
        confidence = float(probabilities[best_index])
        intent = str(self._pipeline.classes_[best_index])
        if confidence < self._threshold:
            return "lainnya", confidence
        return intent, confidence

    def classify(self, text: str) -> dict[str, object]:
        intent, confidence = self.predict(text)
        result = classification_for(intent, confidence)
        result["answer"] = answer_for(text, intent)
        return result
