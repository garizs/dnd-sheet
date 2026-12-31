# Как повторить проверку мобильного листа

[Результаты](README.md) · [Оригинальные требования](../mobile/cloud.md) · [Условия приёмки](../mobile/review.md#телефоны) · [Список команд](../../tools/mobile/replay.mjs)

Для проверки одного изменения достаточно профильного теста и затронутых маршрутов. Полная проверка связывает наблюдения, контрольные суммы и версию исполняемого кода. Храните её отдельно от экспериментов. Все команды ниже выполняются в корне чистой рабочей копии Git с установленными зависимостями проекта. Для полного воспроизведения использованы Windows, PowerShell 7, Node 26, npm, Python 3, Chromium, WebKit и системный русскоязычный синтезатор речи. Проект Playwright `phone` на Windows использует канал Edge. Прочие мобильные сценарии запускают движки Playwright напрямую.

## Быстрая проверка

```powershell
npm ci
npm run data
npx playwright install chromium webkit
node docs/mobile/verify.mjs --list
node tools/mobile/catalog-art.mjs
node tools/mobile/verify-components.mjs
npx vitest run --exclude 'src/table/**' --maxWorkers=2
npx playwright test --project=phone
npm run build
```

Проверка TSX проходит по импортам, собственным контролам, структуре цен, наличию владельца и потребителям на вкладках. Для сравнения экранов используйте рабочую сборку из следующего раздела. `node tools/mobile/replay.mjs --list` выводит команды в порядке зависимостей. Можно повторить одну группу, например `node tools/mobile/replay.mjs compare` для сопоставления умений. Предварительно создайте отчёты от зависимых групп. Сводите только согласованный набор.

## Отдельный запуск для полного журнала

Начните с чистой копии и повторите установку, подготовку данных и браузеров. Архив подтверждений распакуйте в отдельную папку. Из него нужны только неизменяемые исходные иллюстрации сравнения и отрицательные примеры предыдущих версий. Все данные текущей приёмки создаются заново. В примере распакованный каталог лежит рядом с рабочей копией в `../reference`. Проверки не импортируют сохранения игрока.

```powershell
$env:MOBILE_ART_ARCHIVE=(Resolve-Path -LiteralPath ../reference).Path
$env:MOBILE_BUILD='test-results/mobile/build-current'
$env:MOBILE_URL='http://127.0.0.1:5408'
$env:MOBILE_SHA=git rev-parse HEAD
$root='test-results/mobile'
New-Item -ItemType Directory -Path "$root/review" -Force | Out-Null
Copy-Item -LiteralPath "$env:MOBILE_ART_ARCHIVE/before" -Destination $root -Recurse
Copy-Item -Path "$env:MOBILE_ART_ARCHIVE/review/lib-*.png","$env:MOBILE_ART_ARCHIVE/review/*-before.png","$env:MOBILE_ART_ARCHIVE/review/diagnosis.json","$env:MOBILE_ART_ARCHIVE/review/library-manual.json" -Destination "$root/review"
node docs/mobile/verify.mjs --list
node docs/mobile/reference/replay.mjs
node docs/mobile/check-app-art.mjs
npm run build
node docs/mobile/check-app-art.mjs preview
npx vite build --outDir test-results/mobile/pwa-next
node tools/mobile/pwa.mjs
node tools/mobile/check-library-dev.mjs
npm run library
npm run verify:library
pwsh -File tools/mobile/cold.ps1 -Destination "../install-$($env:MOBILE_SHA.Substring(0,7))"
npx vitest run --exclude 'src/table/**' --maxWorkers=2 --reporter=json --outputFile=../unit.json
$env:PLAYWRIGHT_JSON_OUTPUT_FILE = (Join-Path (Get-Item ..).FullName 'phone.json')
npx playwright test --project=phone --reporter='list,json'
node tools/mobile/suites.mjs ../unit.json ../phone.json $env:MOBILE_SHA
npx vite build --outDir $env:MOBILE_BUILD
```

Части боевого экрана лежат отдельно от библиотеки: `node tools/mobile/play.mjs --all` снимает и проверяет их на четырёх телефонах, порядок описан в начале [play.mjs](../../tools/mobile/play.mjs).

Проверка `cold.ps1` требует нового пути назначения. Она клонирует проверяемый коммит, проверяет отсутствие первоначального кэша, выполняет семь команд и записывает код завершения каждой. Первый доступ к внешним источникам рисунков требует сети. Если исходный файл изменился, проверьте происхождение и сам рисунок до обновления хеша.

Запустите локальный сервер в отдельном окне из корня той же копии. В команде повторите путь из `MOBILE_BUILD`. Сохраните его до конца сверки.

```powershell
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 5408 --strictPort --outDir test-results/mobile/build-current
```

В первом окне с установленными переменными выполните группы последовательно. Каждый шаг останавливается при первой ошибке. Вызов `node tools/mobile/replay.mjs all` включает и последний шаг `reviews`. При ручной сверке удобнее остановиться перед этим шагом и отдельно осмотреть кадры.

```powershell
node tools/mobile/replay.mjs symbols registry progress controls compare
node tools/mobile/replay.mjs equipment equipment-webkit pictures assets gameplay
node tools/mobile/replay.mjs martial divine journey compare-equipment casters resources
node tools/mobile/replay.mjs reviews
```

Каждый профиль берётся из [viewports.mjs](../../tools/mobile/viewports.mjs). Все семь размеров используются при 100% текста. Клавиатура уменьшает видимую область. Сценарии вплоть до применения, отказа, восстановления и истории разделены между группами. `controls` включает проверку шести способов оплаты на обоих движках. `compare` проходит все 108 подклассов на обеих вкладках. В группе `resources` синтезируются девять образцов русской речи. Служебные примеры проверяют состояния изолированно и не заменяют игру на листе.

## Чтение и запись результатов

Откройте `test-results/mobile/observations.json`, `audit.json`, подсистемные `ledger.json`, протоколы в `review/` и файлы сценариев. Сравните отказы, фактические дельты, фокус, повторное открытие, отсутствие второго списания и изображение механики. Снимки в `before/`, `featureart/recheck/` и `review/grid/history/` сохраняют историю исправлений. Они исключены из счётчиков текущих экранов. Отдельно доступны `node tools/mobile/featureart-verify.mjs --check-history-urls` для сверки адресов старых рисунков и `node tools/mobile/verify-journey.mjs` для повторной сверки собранных маршрутов.

После проверки содержимого и устранения ошибок сохраните результат. Последняя команда создаёт новый архив и повторно читает каждый добавленный файл для проверки SHA-256.

```powershell
node tools/mobile/acceptance.mjs --final --record
node tools/mobile/report.mjs
node tools/mobile/check-report.mjs
node docs/mobile/verify.mjs --list
python tools/mobile/pack.py ../evidence.zip
```

`--record` заменяет рабочий журнал в `docs/implementation/acceptance.json`. Без этого параметра пересборка журнала остаётся в `test-results/mobile/`. При изменении исходников приложения подготовьте новую сборку. В отчёте сохраняются отдельно версия приложения и коммит проверочных скриптов. Протокол по каждому ID хранит источник, результат и оговорку там, где для продолжения нужен выбор игрока.
