---
name: shacdn-style-guide
description: Apply shacdn (shadcn-style SCSS modules) tokens, composition contracts, and reusable UI patterns across projects — load when exporting components, wiring multi-component UIs, aligning new apps with shacdn, or integrating via docs/AI_AGENT_GUIDE.md.
---

# shacdn style guide skill

## When this applies

- Перенос или повторное использование компонентов из репозитория **shacdn**
- Сборка композитных экранов и форм из нескольких примитивов (`Card`, `Dialog`, `Form`, `Select`, `Table`, `DropdownMenu`, `Toast`)
- Новый экран «как каталог»: дашборды, настройки, таблицы данных, лендинги, секции документации
- Вопросы «какие токены / как связать тему / как избежать лишних обводок и ререндеров»

## Steps

1. Открыть канонический гайд **`docs/AI_AGENT_GUIDE.md`** и визуальный контракт **`design.md`** (референс — **[ui.shadcn.com](https://ui.shadcn.com)**, расхождения фиксируются в **`docs/SHADCN_PARITY_MATRIX.md`**).
2. Низкозатратный MCP-поток (**`shacdn`** MCP-сервер):
   - `search_components` / `list_components` — подбор примитивов по задаче (или таблица **`docs/COMPONENTS_AI_REFERENCE.md`**).
   - `compose_components` — проверка взаимодействия объектов (провайдеры, `asChild`, вложенность без двойных обводок, защита от ререндеров, готовый TSX-шаблон).
   - `get_component_contract` — компактные TypeScript `Props`, слоты `data-slot`, `asChild`-триггеры и правила управления состоянием без выгрузки тысяч строк исходника.
   - `install_to_project` (или CLI `npm run shacdn:install -- <папка> --components ...`) — копирование `src/styles/` и компонентов со всеми внутренними зависимостями (см. **`docs/INTEGRATION_GUIDE.md`**).
   - `get_component_bundle` — только если нужно изучить или модифицировать внутреннюю реализацию TSX/SCSS.
3. Токены и SCSS (**`docs/STYLE_GUIDE.md`**):
   - `@use '../../styles/variables.scss' as *;` в каждом `*.module.scss`; никаких raw hex/HSL и `transition: all`.
   - В тёмной теме `--border` и `--input` уже содержат альфа-канал — писать только `alpha($border, 50%)`, никогда `hsl(var(--border) / 0.5)`.
   - Иерархия поверхностей в dark mode: `$background` (`3.9%`) < `$card` (`9%`) < `$popover` / `$muted` (`14.9%`) < активная пилюля таба/сегмента.
4. Правила взаимодействия объектов:
   - **Без box-in-box**: `Card`, `DialogContent`, `DrawerContent`, `PopoverContent` задают внешнюю рамку; вложенные `Accordion`, `Table`, `ChartContainer`, `Calendar`, `Item` (default), `Empty`, `CodeBlock`, `DataList` по умолчанию **без внешней обводки** — разделять внутренние зоны фоном `$muted` (`Item variant="muted"`) или отступами.
   - **Триггеры с `asChild`**: `<DropdownMenuTrigger asChild><Button variant="outline">…</Button></DropdownMenuTrigger>` (аналогично `PopoverTrigger`, `TooltipTrigger`, `HoverCardTrigger`, `CollapsibleTrigger`) — никогда не вкладывать `<button>` в `<button>`.
   - **Ссылки в виде кнопок**: `<Button href="...">` (рендерит `<a>` без подчёркивания).
   - **Ререндеры и обратная связь**: для отправки уведомлений вызывать `useToastActions()` (а не `useToast()`); ошибки валидации полей показывать инлайн через `FormMessage` + `aria-invalid`, а не в `Toast`; над тултипами монтировать один `<TooltipProvider>` для мгновенного warm-handoff; для `⌘K` использовать `CommandDialog` (`<Dialog instant>`).
5. Не копировать demo-only компоненты (`Locale`, `SiteHeader`) в пользовательские приложения.
6. Проверка в проекте-потребителе: `npm run lint` + тесты + `npm run build`.

## Reference implementations

- `src/screens/Dashboard/pages/Finance/` и `src/screens/CrmErp/` — продуктовые дашборды, таблицы, карточки, фильтры и диалоги без лишних вложенных рамок.
- `src/screens/SessyLanding/` — маркетинговый лендинг: hero → steps → features → таблица сравнения → FAQ.
