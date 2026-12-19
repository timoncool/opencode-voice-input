# opencode-voice-input

Local voice dictation for [OpenCode](https://opencode.ai): fast, smooth, fully on your machine.

- **Desktop**: the native mic button in the composer and `Ctrl+Shift+M` (toggle or hold-to-talk), with live text
  above the composer. Works without installing Hex — a small companion exposes the same local capture API.
- **TUI**: `/voice` (or `alt+v`) toggles recording; the recognized text is sent to the active session.
- **Local ASR**: [TinyASR](https://github.com/dkaraush/tinyasr) (Telegram, INT4, ~32 MiB for `en-ru-uk`) by
  default; **Speech Studio (GigaAM)** can be selected as the engine in the config.
- **Choose the engine** in `%APPDATA%\opencode-voice-input\config.json`:

```json
{
  "engine": "tinyasr",
  "language": "ru",
  "tinyasr": { "pack": "en-ru-uk" },
  "speechStudio": { "url": "http://127.0.0.1:8797" }
}
```

Set `"engine": "speech-studio"` to transcribe via a running [Speech Studio](https://github.com/timoncool/speech-studio)
local endpoint (`POST /v1/audio/transcriptions` on `127.0.0.1:8797`).

## Install

```sh
opencode plugin add github:timoncool/opencode-voice-input
```

First start downloads the core binary (GitHub Releases) and the TinyASR model pack from
[Hugging Face](https://huggingface.co/TelegramMessenger/TinyASR) into `%LOCALAPPDATA%\opencode-voice-input\models`.
Manual CLI (optional):

```sh
opencode-voice-input-core models install   # or: models list
opencode-voice-input-core print-config
opencode-voice-input-core serve            # run the dictation daemon
```

The daemon listens on `127.0.0.1:<ephemeral>` with a bearer token and writes `%APPDATA%\hex\local-api.json`
(token removed on exit). OpenCode Desktop's built-in dictation discovers it automatically. Config lives at
`%APPDATA%\opencode-voice-input\config.json`. Environment overrides: `OVI_CONFIG`, `OVI_MODELS`, `OVI_ENDPOINT`,
`OVI_BIN`, `OVI_BIN_DIR`.

## Privacy

Audio never leaves the machine: recording and inference are local. Network is used only to download the core
binary and the model files, and (with the `speech-studio` engine) to talk to your local Speech Studio.

## License

GPL-3.0-or-later (the core links [TinyASR](https://github.com/dkaraush/tinyasr), which is GPL-3.0-or-later).
