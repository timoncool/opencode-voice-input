# opencode-voice-input

Локальный голосовой ввод для [OpenCode](https://opencode.ai): быстро, гладко, целиком на твоей машине.

- **Desktop**: родная кнопка-микрофон в композере и `Ctrl+Shift+M` (переключатель или удержание), живой текст
  над полем ввода. Hex устанавливать не нужно — маленький компаньон отдаёт тот же локальный capture API.
- **TUI**: `/voice` (или `alt+v`) включает/выключает запись; распознанный текст уходит в активную сессию.
- **Локальный ASR**: по умолчанию [TinyASR](https://github.com/dkaraush/tinyasr) (Telegram, INT4, ~32 МиБ на пак
  `en-ru-uk`); движком можно выбрать **Speech Studio (GigaAM)**.
- **Выбор движка** в `%APPDATA%\opencode-voice-input\config.json`:

```json
{
  "engine": "tinyasr",
  "language": "ru",
  "tinyasr": { "pack": "en-ru-uk" },
  "speechStudio": { "url": "http://127.0.0.1:8797" }
}
```

`"engine": "speech-studio"` — распознавание через запущенную локальную
[Speech Studio](https://github.com/timoncool/speech-studio) (`POST /v1/audio/transcriptions` на `127.0.0.1:8797`).

## Установка

```sh
opencode plugin add github:timoncool/opencode-voice-input
```

При первом запуске скачиваются ядро (GitHub Releases) и модель TinyASR из
[Hugging Face](https://huggingface.co/TelegramMessenger/TinyASR) в `%LOCALAPPDATA%\opencode-voice-input\models`.
CLI вручную (по желанию):

```sh
opencode-voice-input-core models install   # или: models list
opencode-voice-input-core print-config
opencode-voice-input-core serve            # запустить демон диктовки
```

Демон слушает `127.0.0.1:<эфемерный порт>` с bearer-токеном и пишет `%APPDATA%\hex\local-api.json`
(удаляется при выходе). Встроенная диктовка OpenCode Desktop находит его сама. Конфиг —
`%APPDATA%\opencode-voice-input\config.json`. Env-переопределения: `OVI_CONFIG`, `OVI_MODELS`, `OVI_ENDPOINT`,
`OVI_BIN`, `OVI_BIN_DIR`.

## Приватность

Аудио не покидает машину: запись и распознавание локальные. Сеть нужна только для скачивания ядра и моделей,
а с движком `speech-studio` — для связи с твоей локальной Speech Studio.

## Лицензия

GPL-3.0-or-later (ядро линкует [TinyASR](https://github.com/dkaraush/tinyasr), лицензия GPL-3.0-or-later).
