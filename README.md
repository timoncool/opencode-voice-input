<div align="center">

<img src="docs/logo.svg" width="112" alt="opencode-voice-input logo"/>

# opencode-voice-input

**Local voice dictation for [OpenCode](https://opencode.ai) — speak instead of typing. A native mic button and `Ctrl+Shift+M` in OpenCode Desktop, `/voice` in the TUI. Local ASR on your own machine: TinyASR by default, Speech Studio (GigaAM) as the engine; audio never leaves the computer.**

[![Install](https://img.shields.io/badge/Install-OpenCode_plugin-7c3aed?style=for-the-badge)](#quick-start)
[![Download](https://img.shields.io/badge/Download-Windows_x64-0078D6?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/timoncool/opencode-voice-input/releases/latest)
[![Donate](https://img.shields.io/badge/Support-Donate-ff69b4?style=for-the-badge)](DONATE.md)

[![License](https://img.shields.io/github/license/timoncool/opencode-voice-input?style=flat-square)](LICENSE)
[![Stars](https://img.shields.io/github/stars/timoncool/opencode-voice-input?style=flat-square)](https://github.com/timoncool/opencode-voice-input/stargazers)
[![Latest release](https://img.shields.io/github/v/release/timoncool/opencode-voice-input?include_prereleases&style=flat-square)](https://github.com/timoncool/opencode-voice-input/releases)
[![Downloads](https://img.shields.io/github/downloads/timoncool/opencode-voice-input/total?style=flat-square)](https://github.com/timoncool/opencode-voice-input/releases)
[![Last commit](https://img.shields.io/github/last-commit/timoncool/opencode-voice-input?style=flat-square)](https://github.com/timoncool/opencode-voice-input/commits)

**English** · [Русский](README.ru.md)

![opencode-voice-input — voice dictation in OpenCode demo](docs/demo.gif)

</div>

## What it is

**opencode-voice-input** is a small OpenCode plugin plus a Rust dictation daemon. Press a hotkey, speak, and the
recognized text lands in your prompt. It works in both OpenCode surfaces:

| Surface | How to dictate |
|---|---|
| **OpenCode Desktop** | The built-in mic button in the composer, or `Ctrl+Shift+M` — tap to toggle, hold to talk. Live text appears above the composer. |
| **OpenCode TUI** | `/voice` or `alt+v` — the first press records, the second finishes and sends the text to the active session. While recording, a green dot with live text sits in the prompt footer. A red dot means an error, such as a silent microphone. Or hold the space bar: the words appear in the prompt as you speak, releasing the key ends the recording, and nothing is sent. |

Desktop's dictation expects a local capture service in the shape of the Hex API. You do **not** need to install
Hex: the daemon speaks the same contract and announces itself through `%APPDATA%\hex\local-api.json`, so the
native mic button lights up on its own.

## Features

- **Two local engines, chosen in a config file**: [TinyASR](https://github.com/dkaraush/tinyasr) (default, INT4,
  about 36 MB on disk, streaming partials) or [Speech Studio](https://github.com/timoncool/speech-studio) (GigaAM
  through its local HTTP endpoint).
- **Streaming partials** with TinyASR: committed words stay stable while the tail is re-decoded.
- **Zero setup**: the plugin downloads the core binary from GitHub Releases and the model pack from Hugging Face
  on first start, then launches the daemon.
- **Loopback only**: the daemon binds `127.0.0.1` on an ephemeral port, requires a bearer token, and removes the
  endpoint file on a graceful exit.
- **No telemetry, no cloud keys.**

## Requirements

- Windows x64, macOS on Apple Silicon, or Linux x64 (prebuilt core binaries). Elsewhere, build the core with
  `cargo build --release` and point `OVI_BIN` at it.
- On macOS, microphone access for your terminal (System Settings > Privacy & Security > Microphone)
- OpenCode v2.6 or newer (Desktop and/or TUI)
- A working default microphone
- On Linux, the ALSA library (`libasound2`)
- For the `speech-studio` engine: a running Speech Studio with its local API on `http://127.0.0.1:8797`

## Quick start

```sh
opencode plugin add github:timoncool/opencode-voice-input
```

Start (or restart) OpenCode. On the first start the plugin downloads:

| What | Where |
|---|---|
| Core binary (`opencode-voice-input-core.exe`, GitHub Releases) | `%LOCALAPPDATA%\opencode-voice-input\bin\` |
| TinyASR pack `en-ru-uk.tzf` and `silero_vad.onnx` (Hugging Face) | `%LOCALAPPDATA%\opencode-voice-input\models\` |
| Configuration (created on first run) | `%APPDATA%\opencode-voice-input\config.json` |

These are the Windows locations. On macOS all of them are under `~/Library/Application Support/`, on Linux under
`$XDG_DATA_HOME` (`~/.local/share/` by default), with the same subfolders, and the binary has no `.exe`.

In Desktop the mic button appears once the daemon has written `%APPDATA%\hex\local-api.json`. If you installed the
plugin while the app was already open, restart OpenCode Desktop.

## Configuration

`%APPDATA%\opencode-voice-input\config.json`:

```json
{
  "engine": "tinyasr",
  "language": "auto",
  "tinyasr": { "pack": "en-ru-uk" },
  "speechStudio": { "url": "http://127.0.0.1:8797" }
}
```

| Key | Values | Notes |
|---|---|---|
| `engine` | `"tinyasr"` or `"speech-studio"` | Which recognizer handles dictation. |
| `language` | `"auto"` (default), `"auto,de"`, `"en"`, `"ru,en"` | Languages to listen for, see [Languages](#languages). |
| `tinyasr.pack` | `"en-ru-uk"` | Preferred model pack. Other packs are added when `language` needs them. |
| `speechStudio.url` | `"http://127.0.0.1:8797"` | Base URL of Speech Studio's local API; `/v1/audio/transcriptions` is appended. |

The config is read when the daemon starts. After changing it, stop `opencode-voice-input-core.exe`. An open OpenCode
starts it again within 20 seconds and downloads the packs it needs.

To turn off the space bar in the TUI, set the plugin option `holdToTalk` to `false`:

```json
{ "package": "github:timoncool/opencode-voice-input", "options": { "holdToTalk": false } }
```

Environment overrides: `OVI_CONFIG`, `OVI_MODELS`, `OVI_ENDPOINT`, `OVI_BIN`, `OVI_BIN_DIR`.

## Languages

`auto` means English plus the languages of your system. Add others after it, such as `"auto,de"`, or leave `auto` out to
listen only to the languages you list. TinyASR knows more than 70 of them, in 38 packs of 30 to 40 MB, named by
[language codes](https://huggingface.co/TelegramMessenger/TinyASR/tree/main/models).

The plugin downloads only the packs it needs. When the languages are in different packs, a 4 MB model listens to the
first second of speech and picks the pack. The first words then appear about half a second later, and each extra pack
takes about 80 MB of memory.

- One recording is in one language, unless all its languages are in the same pack.
- Russian and Ukrainian are easily confused, so `auto` takes only the one that is higher in the system settings.
- Some packs have variants, such as `zh-Hans` and `zh-Hant`. If the wrong one is used, list yours: `"auto,zh-Hant"`.
- Tested on synthesized speech: English, Russian, German, French, Spanish, Japanese and Chinese.

## Engines

| Engine | How it recognizes | Partials | Notes |
|---|---|---|---|
| `tinyasr` (default) | In-process TinyASR, INT4 Zipformer pack `en-ru-uk` (about 36 MB `.tzf` + Silero VAD), up to 16 threads | Yes | Streaming partials and a final re-decode; fully local. |
| `speech-studio` | Multipart WAV upload to the Speech Studio local API (`POST /v1/audio/transcriptions`) | No | Speech Studio should be running locally; the transcript arrives when recording stops. |

## CLI

The plugin runs the core for you; these commands are for diagnostics and manual use:

```sh
opencode-voice-input-core models list      # show model paths and whether each file is installed
opencode-voice-input-core models install   # download the packs for your languages
opencode-voice-input-core print-config      # print the effective config and paths
opencode-voice-input-core serve             # run the dictation daemon
opencode-voice-input-core --version
```

## How it works

```text
OpenCode Desktop ──(mic button / Ctrl+Shift+M)──┐
                                                  ▼
OpenCode TUI (/voice) ── plugin/src/core.ts ── HTTP 127.0.0.1:<port>, Bearer token
                                                  │
                                                  ▼
                          opencode-voice-input-core serve  (Rust daemon)
                          ├─ cpal microphone capture → 16 kHz mono f32
                          ├─ TinyASR session  or  Speech Studio /v1/audio/transcriptions
                          └─ writes %APPDATA%\hex\local-api.json  {port, token}
```

- `GET  /capabilities` → `{ "serviceCapture": true, "dictationPartials": <engine supports partials> }`
- `POST /dictations` `{ "source", "partials" }` → `{ "id", "ownerToken" }`
- `POST /dictations/{id}/heartbeat` (every 3 s; the daemon cancels the recording after 10 s without one)
- `GET  /dictations/{id}/partials` → Server-Sent Events with `data: {"stable":"...","tentative":"..."}`
- `POST /dictations/{id}/finish` → `{ "transcript": "..." }`
- `POST /dictations/{id}/cancel`
- In the partials, `ready` turns true once the microphone delivers sound. Hex does not send it.
- `POST /dictations/{id}/*` requires the `x-hex-dictation-token` owner header; every request requires
  `Authorization: Bearer <token>`.

The daemon is started by the plugin when OpenCode loads and stays in memory (models loaded, microphone idle) while
OpenCode needs it, and exits a minute later. For the TUI that is as long as its window is open. For Desktop it is as
long as OpenCode's background service runs, which can outlive the window. If you only use the TUI, list the plugin in
`cli.json` and not in `opencode.json`. Started by hand, `serve` runs until it is stopped. It is not an agent and does not call any LLM. There is no Windows auto-start entry: starting
OpenCode starts the plugin, which starts the daemon if it is not already answering.

## Privacy

Audio never leaves the machine: recording and inference are local. The network is used only to download the core
binary and the model files, and — with the `speech-studio` engine — to talk to your own local Speech Studio.

## Troubleshooting

- **No mic button in Desktop** — make sure the daemon is running and `%APPDATA%\hex\local-api.json` exists, then
  restart OpenCode Desktop.
- **`core did not start`** — run `%LOCALAPPDATA%\opencode-voice-input\bin\opencode-voice-input-core.exe serve` in a
  terminal to see the error (missing model, microphone, or config).
- **Engine change had no effect** — the config is read at daemon start; stop `opencode-voice-input-core.exe` and let
  OpenCode start it again.
- **Plugin does not pick up a new release** — OpenCode caches GitHub-installed plugins; re-run
  `opencode plugin add github:timoncool/opencode-voice-input`. The core binary next to it is only downloaded when
  missing.

## Other projects by [@timoncool](https://github.com/timoncool)

| Project | Description |
|---------|-------------|
| [YuE2 Studio](https://github.com/timoncool/YuE2-Studio) | Local AI song generator with an editable score |
| [Speech Studio](https://github.com/timoncool/speech-studio) | Offline voice studio — text-to-speech, voice cloning, speech recognition |
| [Dub Studio](https://github.com/timoncool/dub-studio) | Offline AI video dubbing studio |
| [Art Studio](https://github.com/timoncool/art-studio) | Local AI image studio |

## Authors

- **Nerual Dreming** — [Telegram](https://t.me/nerual_dreming) · [X](https://x.com/nerualdreming) · [neuro-cartel.com](https://neuro-cartel.com) · founder of [ArtGeneration.me](https://artgeneration.me)

## Support the Author

I build open-source software and do AI research. Most of what I create is free and available to everyone. Your donations help me keep creating without worrying about where the next meal comes from =)

<!-- donate:start -->
<p>
<a href="https://app.lava.top/products/b2b5622d-76aa-4f3f-a551-863974877dc5/46fa7e6f-7a34-4c7c-b171-fab47d03eae0?currency=USD"><img src=".github/donate/en-lava-button-7bb523e7.svg" alt="From any country, including China. One-time donation · Monthly support. Visa · Mastercard · Apple Pay · PayPal · JCB · Diners Club · Discover · PIX · SEPA · iDEAL / Wero · Bancontact · MB WAY · Mir · SBP" width="450"></a>&nbsp;&nbsp;<a href="https://boosty.to/neuro_art"><img src=".github/donate/en-boosty-button-024a53dd.svg" alt="From Russia, Belarus or CIS. Monthly subscription. Visa / Mastercard from any country (USD, EUR) · Russian cards (Mir) · SBP · SberPay" width="370"></a>
</p>
<p>
<a href="DONATE.md"><b>All the ways to support, with instructions</b></a> · <a href="https://timoncool.github.io/speech-studio/donate.html">on the site</a>
</p>
<!-- donate:end -->

## Star History

<a href="https://github.com/timoncool/opencode-voice-input/stargazers">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="docs/stars-dark.svg" />
   <source media="(prefers-color-scheme: light)" srcset="docs/stars-light.svg" />
   <img alt="Star history chart" src="docs/stars-light.svg" />
 </picture>
</a>

## License

[GPL-3.0-or-later](LICENSE). The core links [TinyASR](https://github.com/dkaraush/tinyasr), which is
GPL-3.0-or-later.

| Component | License |
|---|---|
| opencode-voice-input core and plugin | GPL-3.0-or-later |
| tinyasr crate and TinyASR `en-ru-uk` model pack | GPL-3.0-or-later |
| Silero VAD (`silero_vad.onnx`) | MIT |

<sub>voice dictation · speech to text · OpenCode plugin · TinyASR · GigaAM · Speech Studio · local ASR · offline · open source · Windows</sub>
