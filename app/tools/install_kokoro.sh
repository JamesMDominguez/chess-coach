#!/bin/zsh
# Sets up the Kokoro voice for Read aloud (free, offline, runs on this Mac).
#   app/tools/install_kokoro.sh
# Downloads (about 450 MB, all into app/voice/, which git ignores):
#   - a private Python 3.12 for the voice (via uv; the server itself stays on Python 3.9)
#   - kokoro-onnx and its packages from PyPI (onnxruntime, numpy, phonemizer, espeakng-loader)
#   - the model and voices from github.com/thewh1teagle/kokoro-onnx (model-files-v1.0)
# Kokoro-82M is Apache 2.0; kokoro-onnx is MIT; espeak-ng (in espeakng-loader) is GPL v3.
set -e
cd "$(dirname "$0")/.."
VOICE="$(pwd)/voice"
mkdir -p "$VOICE"
command -v uv >/dev/null || brew install uv
[ -x "$VOICE/.venv/bin/python" ] || uv venv --python 3.12 "$VOICE/.venv"
uv pip install --python "$VOICE/.venv/bin/python" "kokoro-onnx==0.6.1"
BASE=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
for f in kokoro-v1.0.onnx voices-v1.0.bin; do
  if [ ! -s "$VOICE/$f" ]; then
    curl -L --fail --progress-bar -o "$VOICE/$f.part" "$BASE/$f"
    mv "$VOICE/$f.part" "$VOICE/$f"
  fi
done
ls -la "$VOICE"
echo "Kokoro is ready in $VOICE"
