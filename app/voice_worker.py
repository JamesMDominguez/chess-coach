"""Kokoro text-to-speech for Read aloud, run by server.py in the voice's own
Python (app/voice/.venv, set up by tools/install_kokoro.sh).

One JSON request per line on stdin: {"text", "voice", "speed"}.
One JSON reply per line on stdout: {"wav": base64 WAV} or {"error": ...}.
The first line it prints says it's ready, with the voices it has.
"""
import base64
import io
import json
import sys
import wave
from pathlib import Path

import numpy as np
from kokoro_onnx import Kokoro

HERE = Path(__file__).resolve().parent / "voice"
k = Kokoro(str(HERE / "kokoro-v1.0.onnx"), str(HERE / "voices-v1.0.bin"))
print(json.dumps({"ready": True, "voices": sorted(k.get_voices())}), flush=True)

for line in sys.stdin:
    try:
        req = json.loads(line)
        voice = req.get("voice") or "af_heart"
        samples, rate = k.create(req["text"], voice=voice, speed=float(req.get("speed") or 1.0),
                                 lang="en-gb" if voice.startswith("b") else "en-us")
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(rate)
            w.writeframes((np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes())
        print(json.dumps({"wav": base64.b64encode(buf.getvalue()).decode()}), flush=True)
    except Exception as e:   # one bad request mustn't stop the voice
        print(json.dumps({"error": str(e)}), flush=True)
