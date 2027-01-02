# Changelog

## [Unreleased]

### Added

- **macOS (Apple Silicon) and Linux x64**: release binaries, CI, and platform data directories that match Hex's own.
- **Hold-to-talk in the TUI**: hold the space bar and speak. The words appear in the prompt, and nothing is sent.
  The plugin option `holdToTalk: false` turns this off.
- **Languages from the system**: new configs use `"language": "auto"`, which is English plus the system's languages. The setting also takes a list, such as `"auto,de"`, and the plugin downloads the TinyASR packs it needs. Existing configs keep their language.
- Dictation partials carry `ready`, which turns true once the microphone delivers sound.

### Changed

- The daemon exits a minute after OpenCode stops using it. With the TUI that is after its window closes, with Desktop after OpenCode's background service stops.
- The dot in the TUI footer is green while recording and red after an error, including a silent microphone. `alt+v` also works in a Russian layout.
- On macOS and Linux the endpoint file with the token is readable by its owner only, and SIGTERM stops the daemon cleanly.

### Fixed

- After a crash of the daemon, the plugin no longer sends the token to whatever listens on its old port.
- A release is published only after the binaries for all platforms are built.
- `/voice` and `alt+v` said "Open a session first" in an open session when session tabs were turned off.

## [0.2.2] - 2026-12-19

### Fixed

- **Restored the built-in Desktop dictation preview**: reverted the 0.2.1 change that sent an empty partials stream to OpenCode Desktop. Live words are streamed to Desktop again; the native preview line works as before, and the TUI footer shows the full live text again.

## [0.2.1] - 2026-12-19

### Changed

- **README and DONATE blocks match the top-line repositories**: header badges with Download and Donate, Support the Author block with the canonical crypto lines, Star History chart, Other projects and Authors sections, `docs/logo.svg`, and a Russian `DONATE.ru.md`.

## [0.2.0] - 2026-12-19

### Added

- **Repository packaging in the usual shape**: GPL-3.0 `LICENSE`, bilingual issue forms, CI workflow, funding links and this changelog.
- **English and Russian READMEs** with the full configuration, engine and CLI reference.

### Changed

- **`/capabilities` reflects the selected engine**: `dictationPartials` is `true` only for streaming engines (TinyASR). Speech Studio (GigaAM) fills the whole transcript at finish, so Desktop no longer waits for live partials it will never get.
- **TinyASR dictation sessions are serialized**: a new recording waits for a cancelled session to release the shared model and microphone, and the language is validated when the engine loads. Removes the race on `tinyasr::Models` after cancel.
- **Plugin core download and model installs are written atomically** (`*.part` then rename); a failed or interrupted download no longer leaves a half-written binary or model that looks installed.
- **Clear error when the core runs on a platform without a prebuilt binary**; only Windows x64 is published for now.
- **Speech Studio request timeout raised from 30 s to 110 s** so long recordings do not fail before the dictation job timeout.
- **Model downloads have a 300 s timeout**.
- **TUI `/voice` toggle ignores repeated presses while a start/finish is in flight.**

### Fixed

- **Compiler warnings cleaned up** in the core (unused imports and dead helper removed).

## [0.1.1] - 2026-12-19

### Changed

- **Faster TinyASR streaming**: up to 16 worker threads (was 8), monotonic clock for re-decode pacing, and the language pinned as the session start language.

## [0.1.0] - 2026-12-19

### Added

- **Local voice dictation core** (`opencode-voice-input-core`): microphone capture, TinyASR (`en-ru-uk` INT4 pack + Silero VAD) and Speech Studio (GigaAM) engines, and a Hex-compatible local HTTP API (`/capabilities`, `/dictations`, `/partials` SSE, heartbeat, finish, cancel) that advertises itself through `%APPDATA%\hex\local-api.json`.
- **OpenCode plugin**: Desktop mic button and `Ctrl+Shift+M`, TUI `/voice` (`alt+v`) with a live footer indicator, automatic binary and model download, and daemon startup.
