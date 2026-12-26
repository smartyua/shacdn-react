# Components — task → control

Use this when picking a shacdn primitive. Copy folders whole (`tsx` + `module.scss` + sibling runtime files). **Do not copy demo-only chrome** (`Locale`, `SiteHeader`) into consumer apps.

Tokens first: `npm run shacdn:install -- /path/to/app` or MCP `install_to_project`.

For multi-component UIs, call MCP **`compose_components`** (validates `asChild` triggers, borderless nesting inside `Card`/`Dialog`, dark-mode elevation, and `useToastActions()`) and **`get_component_contract`** (extracts live TypeScript `Props`, exports, and `data-slot`s without loading full implementation source). Canonical agent playbook: [`AI_AGENT_GUIDE.md`](./AI_AGENT_GUIDE.md).

Agent setup (MCP clients, skill, install, `llms.txt`) is documented on the demo page `/docs/ai`. `public/llms.txt`, `public/llms-full.txt` and `public/catalog.json` are generated from the MCP catalog with `npm run shacdn:llms`; `mcp/shacdn-server/llms.test.ts` fails when they are stale.

| Task | Component | Notes |
|------|-----------|--------|
| Button / CTA / link | `Button` | `href` → `<a>` |
| Text field | `Input`, `Textarea`, `InputGroup`, `InputOTP` | |
| Label / field chrome | `Label`, `Field`, `Form` | |
| Select | `Select`, `NativeSelect`, `Combobox`, `MultiSelect` | Select needs `Floating` |
| Checkbox / radio / switch | `Checkbox`, `CheckboxGroup`, `RadioGroup`, `Switch`, `Toggle`, `ToggleGroup` | |
| Choice cards | `RadioCards`, `CheckboxCards` | Radix Themes pattern; not in shadcn registry |
| Key / value rows | `DataList` | Radix Themes; definition list |
| Date | `Calendar`, `DatePicker`, `DateRangePicker`, `ScheduleCalendar` | DatePicker / DateRangePicker → Calendar + Floating. ScheduleCalendar is the week/day/month agenda (`ScheduleEvent`) |
| Modal / confirm | `Dialog`, `AlertDialog`, `Modal` (alias) | copies `Modal/modalLayer.tsx`; `Dialog instant` for `⌘K` |
| Side panel | `Drawer`, `Sheet` (alias) | includes `DrawerFooter` / `SheetFooter`; preferred over stacked modals |
| Menu | `DropdownMenu`, `ContextMenu`, `Menubar`, `NavigationMenu` | use `<DropdownMenuTrigger asChild><Button … /></DropdownMenuTrigger>` |
| Overlay hint | `Tooltip`, `HoverCard`, `Popover` | wrap root in `TooltipProvider` for warm-handoff; `asChild` triggers |
| Toast | `Toast`, `Sonner` (alias) | `ToastProvider`; call `useToastActions()` in triggers to avoid re-renders |
| Layout | `Card`, `Separator`, `Tabs`, `TabNav`, `Accordion`, `Collapsible`, `Resizable`, `ScrollArea`, `Sidebar`, `Item` | `TabNav` is links, not panels; `Accordion` & `Item` (`default`) are borderless inside `Card` |
| Feedback | `Alert`, `Banner`, `Callout`, `Progress`, `ProgressRing`, `Spinner`, `Skeleton`, `Empty` | `Empty` exports `EmptyHeader`, `EmptyMedia`, `EmptyTitle`, `EmptyDescription`, `EmptyContent` |
| Motion | `AnimatedList`, `AnimatedText`, `Aurora`, `BorderBeam`, `Dock`, `DotField`, `FluidOrb`, `GlowCard`, `Marquee`, `NumberTicker`, `OrbitingCircles`, `ScrollProgress`, `ShineBorder`, `SpinningText` | CSS motion only (`transform`, opacity, `background-position`, conic-gradient). Loops sit inside `prefers-reduced-motion: no-preference` and expose `MotionPauseButton`. |
| Extra inputs | `InputMask`, `FileUpload`, `Rating`, `Sortable`, `CodeBlock`, `Questionnaire` | shadcnspace categories that are not registry primitives |
| Data | `Table`, `Pagination`, `Chart` | Chart: bar, grouped bar, donut, sparkline (zero-dep SVG) |
| Metrics | `MetricCard`, `Gauge`, `UsageMeter`, `ActivityHeatmap` | MetricCard → Chart (Sparkline) |
| Inspect data | `TreeView`, `JsonViewer`, `ImageCompare` | |
| Precise inputs | `NumberField`, `TimePicker`, `SegmentedControl`, `InlineEdit`, `PasswordStrength` | NumberField / TimePicker format with `Intl` |
| Safe actions | `CopyButton`, `HoldToConfirm` | HoldToConfirm also works with Space / Enter held |
| Text effects | `ExpandableText`, `TextShimmer`, `Countdown` | Respect `prefers-reduced-motion` |
| Chat | `Message`, `MessageScroller`, `Bubble`, `Marker`, `Attachment`, `MentionTextarea`, `ThinkingLoader`, `ToolCallCard` | Tool calls: `ToolCallGroup` wraps `ToolCallCard` |
| Theme | `ThemeSwitcher` | needs `src/styles/theme.ts`; no LocaleProvider |
| Demo chrome | `Locale`, `SiteHeader` | **demo-only** |

Full export names live in `mcp/shacdn-server/src/catalog.ts` (kept honest by `catalog.test.ts`).
