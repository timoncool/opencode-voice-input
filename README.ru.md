<div align="center">

<img src="docs/logo.svg" width="112" alt="Логотип opencode-voice-input"/>

# opencode-voice-input

**Локальный голосовой ввод для [OpenCode](https://opencode.ai) — говорите вместо того, чтобы печатать. Родная кнопка-микрофон и `Ctrl+Shift+M` в OpenCode Desktop, `/voice` в TUI. Распознавание на вашей машине: по умолчанию TinyASR, движком можно выбрать Speech Studio (GigaAM); звук не покидает компьютер.**

[![Install](https://img.shields.io/badge/Install-OpenCode_plugin-7c3aed?style=for-the-badge)](#быстрый-старт)
[![Download](https://img.shields.io/badge/Download-Windows_x64-0078D6?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/timoncool/opencode-voice-input/releases/latest)
[![Donate](https://img.shields.io/badge/Support-Donate-ff69b4?style=for-the-badge)](DONATE.ru.md)

[![License](https://img.shields.io/github/license/timoncool/opencode-voice-input?style=flat-square)](LICENSE)
[![Stars](https://img.shields.io/github/stars/timoncool/opencode-voice-input?style=flat-square)](https://github.com/timoncool/opencode-voice-input/stargazers)
[![Latest release](https://img.shields.io/github/v/release/timoncool/opencode-voice-input?include_prereleases&style=flat-square)](https://github.com/timoncool/opencode-voice-input/releases)
[![Downloads](https://img.shields.io/github/downloads/timoncool/opencode-voice-input/total?style=flat-square)](https://github.com/timoncool/opencode-voice-input/releases)
[![Last commit](https://img.shields.io/github/last-commit/timoncool/opencode-voice-input?style=flat-square)](https://github.com/timoncool/opencode-voice-input/commits)

[English](README.md) · **Русский**

![opencode-voice-input — голосовой ввод в OpenCode, демо](docs/demo.gif)

</div>

## Что это

**opencode-voice-input** — небольшой плагин OpenCode плюс демон диктовки на Rust. Нажмите горячую клавишу,
скажите фразу — распознанный текст окажется в поле ввода. Работает в обоих интерфейсах OpenCode:

| Где | Как диктовать |
|---|---|
| **OpenCode Desktop** | Встроенная кнопка-микрофон в композере или `Ctrl+Shift+M` — тап переключает запись, удержание работает как push-to-talk. Живой текст показывается над полем ввода. |
| **OpenCode TUI** | `/voice` или `alt+v` — первое нажатие включает запись, второе заканчивает и отправляет текст в активную сессию. Во время записи в футере поля ввода горит зелёный кружок, рядом живой текст. Красный означает ошибку, например если микрофон молчит. Или зажмите пробел: слова появляются прямо в поле ввода, отпустили клавишу — запись закончилась, ничего не отправляется. |

Диктовка Desktop ищет локальный сервис захвата в формате Hex API. Устанавливать Hex **не нужно**: демон
поддерживает тот же контракт и объявляет себя через `%APPDATA%\hex\local-api.json`, поэтому родная кнопка-микрофон
появляется сама.

## Возможности

- **Два локальных движка, выбор в конфиге**: [TinyASR](https://github.com/dkaraush/tinyasr) (по умолчанию, INT4,
  около 36 МБ на диске, потоковые партиалы) или [Speech Studio](https://github.com/timoncool/speech-studio)
  (GigaAM через локальный HTTP-эндпоинт).
- **Потоковые партиалы** с TinyASR: подтверждённые слова остаются стабильными, хвост перераспознаётся.
- **Ноль настройки**: плагин при первом запуске скачивает бинарь ядра из GitHub Releases и пак модели с
  Hugging Face, затем поднимает демон.
- **Только loopback**: демон слушает `127.0.0.1` на эфемерном порту, требует bearer-токен и удаляет файл
  эндпоинта при штатном выходе.
- **Без телеметрии и облачных ключей.**

## Требования

- Windows x64, macOS на Apple Silicon или Linux x64 (готовые бинари ядра). На других платформах соберите ядро
  командой `cargo build --release` и укажите путь к нему в `OVI_BIN`.
- На macOS: доступ терминала к микрофону (Системные настройки > Конфиденциальность и безопасность > Микрофон)
- OpenCode v2.6 или новее (Desktop и/или TUI)
- Рабочий микрофон по умолчанию
- На Linux: библиотека ALSA (`libasound2`)
- Для движка `speech-studio`: запущенная Speech Studio с локальным API на `http://127.0.0.1:8797`

## Быстрый старт

```sh
opencode plugin add github:timoncool/opencode-voice-input
```

Запустите (или перезапустите) OpenCode. При первом запуске плагин скачает:

| Что | Куда |
|---|---|
| Бинарь ядра (`opencode-voice-input-core.exe`, GitHub Releases) | `%LOCALAPPDATA%\opencode-voice-input\bin\` |
| Пак TinyASR `en-ru-uk.tzf` и `silero_vad.onnx` (Hugging Face) | `%LOCALAPPDATA%\opencode-voice-input\models\` |
| Конфиг (создаётся при первом запуске) | `%APPDATA%\opencode-voice-input\config.json` |

Это пути для Windows. На macOS всё лежит в `~/Library/Application Support/`, на Linux в `$XDG_DATA_HOME`
(по умолчанию `~/.local/share/`), подпапки те же, а бинарь без `.exe`.

В Desktop кнопка-микрофон появляется, когда демон записал `%APPDATA%\hex\local-api.json`. Если плагин ставился при
уже открытом приложении — перезапустите OpenCode Desktop.

## Настройки

`%APPDATA%\opencode-voice-input\config.json`:

```json
{
  "engine": "tinyasr",
  "language": "auto",
  "tinyasr": { "pack": "en-ru-uk" },
  "speechStudio": { "url": "http://127.0.0.1:8797" }
}
```

| Ключ | Значения | Описание |
|---|---|---|
| `engine` | `"tinyasr"` или `"speech-studio"` | Каким распознавателем считать диктовку. |
| `language` | `"auto"` (по умолчанию), `"auto,de"`, `"en"`, `"ru,en"` | Какие языки слушать, см. [Языки](#языки). |
| `tinyasr.pack` | `"en-ru-uk"` | Предпочитаемый пак модели. Другие паки добавляются, если их требует `language`. |
| `speechStudio.url` | `"http://127.0.0.1:8797"` | Базовый адрес локального API Speech Studio; дописывается `/v1/audio/transcriptions`. |

Конфиг читается при старте демона. После правки остановите `opencode-voice-input-core.exe`. Открытый OpenCode
поднимет его заново в течение 20 секунд и докачает нужные паки.

Чтобы отключить запись по пробелу в TUI, задайте опции плагина `holdToTalk` значение `false`:

```json
{ "package": "github:timoncool/opencode-voice-input", "options": { "holdToTalk": false } }
```

Переопределения через окружение: `OVI_CONFIG`, `OVI_MODELS`, `OVI_ENDPOINT`, `OVI_BIN`, `OVI_BIN_DIR`.

## Языки

`auto` означает английский и языки вашей системы. Другие языки допишите после него, например `"auto,de"`. Без `auto`
плагин слушает только перечисленные языки. TinyASR знает больше 70 языков, они лежат в 38 паках по 30-40 МБ, паки названы по
[кодам языков](https://huggingface.co/TelegramMessenger/TinyASR/tree/main/models).

Плагин скачивает только нужные паки. Если языки лежат в разных паках, модель на 4 МБ слушает первую секунду речи и
выбирает пак. Первые слова тогда появляются примерно на полсекунды позже, а каждый дополнительный пак занимает около
80 МБ памяти.

- Одна запись идёт на одном языке, если только все её языки не лежат в одном паке.
- Русский и украинский легко путаются, поэтому `auto` берёт только тот, что стоит выше в настройках системы.
- В некоторых паках есть варианты языка, например `zh-Hans` и `zh-Hant`. Если выбран не тот, укажите свой:
  `"auto,zh-Hant"`.
- Проверено на синтезированной речи: английский, русский, немецкий, французский, испанский, японский и китайский.

## Движки

| Движок | Как распознаёт | Партиалы | Примечания |
|---|---|---|---|
| `tinyasr` (по умолчанию) | TinyASR в процессе, INT4 Zipformer пак `en-ru-uk` (около 36 МБ `.tzf` + Silero VAD), до 16 потоков | Да | Потоковые партиалы и финальный второй проход; целиком локально. |
| `speech-studio` | Multipart WAV в локальный API Speech Studio (`POST /v1/audio/transcriptions`) | Нет | Speech Studio должна быть запущена локально; текст приходит по окончании записи. |

## CLI

Плагин запускает ядро сам; эти команды нужны для диагностики и ручного запуска:

```sh
opencode-voice-input-core models list      # пути моделей и какие файлы установлены
opencode-voice-input-core models install   # скачать паки для ваших языков
opencode-voice-input-core print-config      # показать эффективный конфиг и пути
opencode-voice-input-core serve             # запустить демон диктовки
opencode-voice-input-core --version
```

## Как это работает

```text
OpenCode Desktop ──(кнопка-микрофон / Ctrl+Shift+M)──┐
                                                      ▼
OpenCode TUI (/voice) ── plugin/src/core.ts ── HTTP 127.0.0.1:<port>, Bearer-токен
                                                      │
                                                      ▼
                              opencode-voice-input-core serve  (демон на Rust)
                              ├─ захват микрофона cpal → 16 кГц моно f32
                              ├─ сессия TinyASR  или  Speech Studio /v1/audio/transcriptions
                              └─ запись %APPDATA%\hex\local-api.json  {port, token}
```

- `GET  /capabilities` → `{ "serviceCapture": true, "dictationPartials": <движок умеет партиалы> }`
- `POST /dictations` `{ "source", "partials" }` → `{ "id", "ownerToken" }`
- `POST /dictations/{id}/heartbeat` (каждые 3 с; через 10 с без heartbeat демон отменяет запись)
- `GET  /dictations/{id}/partials` → Server-Sent Events с `data: {"stable":"...","tentative":"..."}`
- `POST /dictations/{id}/finish` → `{ "transcript": "..." }`
- `POST /dictations/{id}/cancel`
- В партиалах `ready` становится true, когда микрофон начал отдавать звук. Hex это поле не присылает.
- Для `POST /dictations/{id}/*` нужен заголовок владельца `x-hex-dictation-token`; для любого запроса —
  `Authorization: Bearer <token>`.

Демон запускается плагином при загрузке OpenCode и висит в памяти (модели загружены, микрофон свободен), пока
нужен OpenCode, а через минуту после этого выключается. Для TUI это время, пока открыто окно. Для Desktop это время
работы фоновой службы OpenCode, а она может пережить окно. Если вы пользуетесь только TUI, укажите плагин в `cli.json`,
а не в `opencode.json`. Запущенный вручную `serve` работает, пока его не остановят. Это не агент и никакого LLM не вызывает. Автозапуска в Windows нет: запуск OpenCode
загружает плагин, а тот поднимает демон, если тот ещё не отвечает.

## Приватность

Аудио не покидает машину: запись и распознавание локальные. Сеть нужна только для скачивания бинаря ядра и
файлов моделей, а с движком `speech-studio` — для связи с вашей локальной Speech Studio.

## Если что-то не работает

- **Нет кнопки-микрофона в Desktop** — проверьте, что демон запущен и есть `%APPDATA%\hex\local-api.json`, затем
  перезапустите OpenCode Desktop.
- **`core did not start`** — запустите
  `%LOCALAPPDATA%\opencode-voice-input\bin\opencode-voice-input-core.exe serve` в терминале и посмотрите ошибку
  (модель, микрофон или конфиг).
- **Смена движка не подействовала** — конфиг читается при старте демона; остановите
  `opencode-voice-input-core.exe`, и OpenCode поднимет его заново.
- **Плагин не видит новый релиз** — OpenCode кеширует плагины, поставленные с GitHub; повторите
  `opencode plugin add github:timoncool/opencode-voice-input`. Бинарь ядра рядом скачивается, только если его нет.

## Другие проекты [@timoncool](https://github.com/timoncool)

| Проект | Описание |
|---------|-------------|
| [YuE2 Studio](https://github.com/timoncool/YuE2-Studio) | Локальный генератор песен с редактируемой партитурой |
| [Speech Studio](https://github.com/timoncool/speech-studio) | Офлайн-студия голоса — озвучка, клонирование, распознавание речи |
| [Dub Studio](https://github.com/timoncool/dub-studio) | Офлайн-студия ИИ-дубляжа видео |
| [Art Studio](https://github.com/timoncool/art-studio) | Локальная ИИ-студия изображений |

## Авторы

- **Nerual Dreming** — [Telegram](https://t.me/nerual_dreming) · [X](https://x.com/nerualdreming) · [neuro-cartel.com](https://neuro-cartel.com) · основатель [ArtGeneration.me](https://artgeneration.me)

## Поддержать автора

Я создаю опенсорс софт и занимаюсь исследованиями в области ИИ. Большая часть всего, что я делаю, находится в открытом доступе. Ваши пожертвования позволяют мне создавать и исследовать больше, не отвлекаясь на поиск еды для продолжения существования =)

<!-- donate:start -->
<p>
<a href="https://app.lava.top/products/b2b5622d-76aa-4f3f-a551-863974877dc5/46fa7e6f-7a34-4c7c-b171-fab47d03eae0?currency=USD"><img src=".github/donate/ru-lava-button-0bfddc4f.svg" alt="Из любой страны, в том числе из Китая. Разовый донат · Ежемесячная поддержка. Visa · Mastercard · Apple Pay · PayPal · JCB · Diners Club · Discover · PIX · SEPA · iDEAL / Wero · Bancontact · MB WAY · «Мир» · СБП" width="450"></a>&nbsp;&nbsp;<a href="https://boosty.to/neuro_art"><img src=".github/donate/ru-boosty-button-48d10290.svg" alt="Из России, Беларуси и СНГ. Ежемесячная подписка. Visa / Mastercard из любой страны (USD, EUR) · карты РФ («Мир») · СБП · SberPay" width="370"></a>
</p>
<p>
<a href="DONATE.ru.md"><b>Все способы поддержки с инструкциями</b></a> · <a href="https://timoncool.github.io/speech-studio/donate.html">на сайте</a>
</p>
<!-- donate:end -->

## История звёзд

<a href="https://github.com/timoncool/opencode-voice-input/stargazers">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="docs/stars-dark.svg" />
   <source media="(prefers-color-scheme: light)" srcset="docs/stars-light.svg" />
   <img alt="График истории звёзд" src="docs/stars-light.svg" />
 </picture>
</a>

## Лицензия

[GPL-3.0-or-later](LICENSE). Ядро линкует [TinyASR](https://github.com/dkaraush/tinyasr), лицензия
GPL-3.0-or-later.

| Компонент | Лицензия |
|---|---|
| Ядро и плагин opencode-voice-input | GPL-3.0-or-later |
| Крейт tinyasr и пак TinyASR `en-ru-uk` | GPL-3.0-or-later |
| Silero VAD (`silero_vad.onnx`) | MIT |

<sub>голосовой ввод · распознавание речи · плагин OpenCode · TinyASR · GigaAM · Speech Studio · локальный ASR · офлайн · open source · Windows</sub>
