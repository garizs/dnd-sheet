# Лист персонажа D&D 5e (2014)

> **Разработка переехала в [garizs/dnd](https://github.com/garizs/dnd/tree/main/dnd-sheet).** Отсюда по-прежнему открывается сайт листа, а код здесь больше не меняется. Какую сборку показывать, говорит `release.json`.

Лист героя для телефона. Создаёт персонажа, считает числа, ведёт бой, ячейки и отдых. Ставится как приложение, работает без интернета, герои хранятся на самом устройстве. С этим же листом играют за [столом](https://github.com/garizs/dnd-vtt).

[Открыть лист](https://garizs.github.io/dnd-sheet/) · [Скачать стол для Windows](https://github.com/garizs/dnd-vtt/releases/latest/download/DndVtt-win-x64.zip)

## Документы

- [Как устроен лист](docs/architecture.md): сохранения, расчёт, бой, стол, работа без сети.
- [Данные и перевод](docs/content.md): где лежат книги, как добавить заклинание, подкласс или черту.
- [Какой рисунок чему принадлежит](data/art/README.md).
- [Что ещё не сделано](docs/future.md).
- Правила игры живут в [dnd-core](https://github.com/garizs/dnd-core/blob/master/docs/architecture.md).

## Запустить

Нужны Node.js 24 и npm.

```sh
npm ci
npm run data     # собрать каталог книг
npm run dev      # лист с живой перезагрузкой
```

## Проверить и собрать

| Команда | Что делает |
| --- | --- |
| `npm test` | Все проверки. Один файл — `npx vitest run src/rules/turn.test.ts` |
| `npm run build` | Сайт в `dist` |
| `npm run build:srd` | Лист для стола в `dist-srd`, только с SRD |
| `npm run e2e` | Проверки в браузере. Сначала `npx playwright install chromium` |
| `npm run library` | Витрина компонентов телефона одним файлом. `npm run verify:library` открывает её в браузере и проверяет |
| `node tools/table/check-library.mjs` | То же для экранов мастера и ТВ |

`npm run build` остановится, если у листа и у клиента стола разный Core.

Расширенный прогон в браузере добавляет маленький экран и WebKit: `npm run e2e -- --config=playwright.mobile.config.ts`. Нужен ещё `npx playwright install webkit`.

## Выпустить

**Сайт.** Пуш в `main` запускает [проверки и публикацию](.github/workflows/pages.yml). Упала проверка — сайт остаётся прежним. Телефон предложит игроку «Обновить», сам посреди игры не перезагрузится.

**Лист для стола.** Стол берёт готовый архив файлом выпуска `srd-<версия>` этого репозитория. Внутри рисунки игры, поэтому в Git он не лежит. Файл выкладывает владелец руками: облачной сессии Claude GitHub отвечает 403. Опубликованный файл не заменяют, у новой сборки новая версия.

**Порядок.** Core и компоненты, затем лист, затем стол. Зависимости закреплены точными адресами в `package.json` и `package-lock.json`. Пока репозитории лежат рядом, их связывает `node tools/link.mjs` в `dnd-vtt`, руками версии не правят.

## Лицензия контента

This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of
the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1
is licensed under the Creative Commons Attribution 4.0 International License available at
https://creativecommons.org/licenses/by/4.0/legalcode.

В описаниях доспехов, вместимости контейнеров, отдельных предметов и заклинаний использован перевод SRD 5.1 © 2026 Petr Radilov (OmnisGM). Текст сверен с оригиналом и адаптирован к терминологии листа. [Перевод OmnisGM](https://github.com/OmnisGM-App/OmnisGM-Rules/tree/269e35d671f9aff0f45aeaab74fbd9fd904bc62d/src/dnd/srd-5.1/ru) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
