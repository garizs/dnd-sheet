# Какой рисунок чему принадлежит

По этим таблицам [catalog-art.mjs](../../tools/mobile/catalog-art.mjs) собирает реестр рисунков общего пакета: `art-index.json` в `dnd-core/packages/ui/src/registry`. Сами рисунки в Git не лежат, здесь только имена файлов из Baldur's Gate 3 и причина выбора.

| Файл | Что в нём |
| --- | --- |
| [badges.md](badges.md) | Эмблемы классов и подклассов |
| [spell-icons.md](spell-icons.md) | Заклинания |
| [damage.md](damage.md) | Виды урона, кости, состояния |
| [resource-signs.md](resource-signs.md) | Знаки запасов и цены |
| `features.json`, `other-actions.json` | Умения, особенности народов, черты, общие действия |
| `gear.json` | Вещи |
| `icons.json` | Файлы, которые показывают без пересжатия |

Народы, предыстории и облики зверей записаны рядом со сборщиком: `featureart-origins.mjs`, `featureart-shapes.mjs`. Рисунки, созданные для листа, — в [mobile-art.json](../../src/data/mobile-art.json).

## Поменять или добавить рисунок

1. Исправь строку. Для вещи без точного совпадения обязательно напиши причину: проверка её требует.
2. `node tools/mobile/catalog-art.mjs --write` — перепишет реестр в соседнем `dnd-core`.
3. `node tools/art.mjs --lock` в `dnd-core/packages/ui` — скачает новый файл и запишет его хеш.
4. `npx vitest run tools/mobile` — каждое заклинание, класс и вещь с рисунком, повторов нет.

`node tools/mobile/catalog-art.mjs --audit` печатает, откуда взят каждый рисунок.
