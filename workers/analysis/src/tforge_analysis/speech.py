"""Word timings of a voiceover (Shorts kit, plan 11.3): what was said and when, word by word.

Runs faster-whisper (CTranslate2) on the CPU with a model already on disk (downloaded once by the
app through Egress, never here). The audio never leaves the machine. Decoding is greedy at
temperature 0, so the same take always gives the same words and times. The script can be given as
`prompt` so names Whisper would not know (Kusu, Badang) come out spelled the way the script has them.
"""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from typing import Any, Protocol

import numpy as np

from .decode import read_audio
from .rpc import AnalysisError

Progress = Callable[[float], None]

SAMPLE_RATE = 16000
# Whisper's prompt holds about 224 tokens; the end of the script is kept (it sets the vocabulary)
PROMPT_WORDS = 150


class _Model(Protocol):
    def transcribe(self, audio: np.ndarray, **kw: Any) -> tuple[Any, Any]: ...


def _r(x: float) -> float:
    return round(float(x), 3)


def words_from(
    model: _Model, audio: np.ndarray, progress: Progress, prompt: str | None = None
) -> dict[str, Any]:
    """Every word heard with its start, end and probability, in order."""
    duration = len(audio) / SAMPLE_RATE
    if prompt:
        prompt = " ".join(prompt.split()[-PROMPT_WORDS:])
    segments, _info = model.transcribe(
        audio,
        language="en",
        word_timestamps=True,
        beam_size=1,
        temperature=0.0,
        condition_on_previous_text=False,
        vad_filter=False,
        initial_prompt=prompt or None,
    )
    out: list[dict[str, Any]] = []
    for seg in segments:
        for w in seg.words or []:
            text = w.word.strip()
            if text:
                out.append(
                    {"word": text, "start": _r(w.start), "end": _r(w.end), "p": _r(w.probability)}
                )
        if duration > 0:
            progress(min(1.0, seg.end / duration))
    return {"duration": _r(duration), "words": out}


def transcribe_words(params: dict[str, Any], progress: Progress) -> dict[str, Any]:
    model_dir = Path(params["modelDir"])
    if not (model_dir / "model.bin").exists():
        raise AnalysisError("model-missing", f"no speech model in {model_dir}")
    try:
        from faster_whisper import WhisperModel
    except ImportError as exc:  # pragma: no cover - dependency is declared
        raise AnalysisError("dependency-missing", "faster-whisper is not installed") from exc
    audio = read_audio(params["path"], SAMPLE_RATE, params.get("ffmpeg", "ffmpeg"))
    model = WhisperModel(str(model_dir), device="cpu", compute_type="int8", cpu_threads=4)
    return words_from(model, audio, progress, params.get("prompt"))
