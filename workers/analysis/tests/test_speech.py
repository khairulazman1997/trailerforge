from types import SimpleNamespace

import numpy as np
import pytest

from tforge_analysis.rpc import AnalysisError
from tforge_analysis.speech import SAMPLE_RATE, transcribe_words, words_from


class FakeModel:
    """Stands in for WhisperModel: records how it was called, returns fixed segments."""

    def __init__(self, segments):
        self.segments = segments
        self.kw = None

    def transcribe(self, audio, **kw):
        self.kw = kw
        return iter(self.segments), None


def seg(end, *words):
    return SimpleNamespace(
        end=end,
        words=[SimpleNamespace(word=w, start=s, end=e, probability=p) for w, s, e, p in words],
    )


def test_words_in_order_with_rounded_times_and_progress():
    model = FakeModel(
        [
            seg(1.2, (" Kusu", 0.1, 0.4123456, 0.91), (" Island", 0.45, 0.9, 0.88)),
            seg(2.0, (" ", 1.0, 1.0, 0.1), (" turtle.", 1.3, 1.8, 0.97)),
        ]
    )
    fractions = []
    out = words_from(model, np.zeros(SAMPLE_RATE * 2, np.float32), fractions.append, "a " * 300)
    assert out["duration"] == 2.0
    assert [w["word"] for w in out["words"]] == ["Kusu", "Island", "turtle."]
    assert out["words"][0] == {"word": "Kusu", "start": 0.1, "end": 0.412, "p": 0.91}
    assert fractions == [0.6, 1.0]
    # Deterministic decoding, word timestamps, the end of the script as the prompt
    assert model.kw["temperature"] == 0.0 and model.kw["word_timestamps"] is True
    assert len(model.kw["initial_prompt"].split()) == 150


def test_missing_model_is_a_clear_error(tmp_path):
    with pytest.raises(AnalysisError) as e:
        transcribe_words({"path": "x.wav", "modelDir": str(tmp_path)}, lambda f: None)
    assert e.value.code == "model-missing"
