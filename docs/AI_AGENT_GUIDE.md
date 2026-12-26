# AI Agent Guide — Working with & Consuming shacdn

Canonical playbook for AI coding agents building UI in **shacdn** or exporting components into consumer React 19 + TypeScript applications.

- **Stack**: React 19 + TypeScript (strict) + SCSS Modules (`*.module.scss`). **Zero Tailwind, zero Radix, zero external UI kits.**
- **Reference visual target**: [ui.shadcn.com](https://ui.shadcn.com) (v4 neutral theme). Record intentional deviations in [`SHADCN_PARITY_MATRIX.md`](./SHADCN_PARITY_MATRIX.md).
- **UI contract**: [`../design.md`](../design.md) | **Task → Component map**: [`COMPONENTS_AI_REFERENCE.md`](./COMPONENTS_AI_REFERENCE.md).

---

## 1. Token-Efficient MCP Workflow (Start Here)

When the local **`shacdn`** MCP server (`mcp/shacdn-server`) is connected, follow this low-token decision sequence instead of dumping raw source bundles up front:

1. **Discover by task**: `search_components({ query: "quota" })` or `list_components()`.
2. **Plan multi-object wiring**: `compose_components({ components: ["Card", "Table", "DropdownMenu", "Button"], scenario: "data-table" })`
   - Returns resolved dependencies, required root providers, **pairwise anti-pattern checks**, `npm run shacdn:install` command, and a ready-to-adapt TSX wiring skeleton.
3. **Inspect exact TypeScript props & slots**: `get_component_contract({ components: ["Dialog", "Select", "Toast"] })`
   - Extracts live `export interface *Props`, sub-component exports, `asChild` triggers, `data-slot` hooks, and controlled/uncontrolled state props **without** loading thousands of lines of TSX/SCSS implementation.
4. **Install into consumer repo**: `install_to_project({ targetDir: "/path/to/app", components: [...] })` (or `get_install_command` for CLI).
5. **Read full implementation only when modifying internals**: `get_component({ name })` or `get_component_bundle({ components })`.

> **Never copy demo-only chrome** (`Locale`, `SiteHeader`) into consumer apps. Use `ThemeSwitcher` (depends only on `src/styles/theme.ts`) for theme switching.

---

## 2. Object Interaction & Composition Contract

### A. Trigger Polymorphism (`asChild`)
Never nest a `<Button>` inside another `<button>` or wrap `<Button>` inside `<a>`:
- **Overlay triggers**: Pass `asChild` on `DropdownMenuTrigger`, `PopoverTrigger`, `TooltipTrigger`, `HoverCardTrigger`, and `CollapsibleTrigger`:
  ```tsx
  <DropdownMenuTrigger asChild>
    <Button variant="outline" size="sm">Actions</Button>
  </DropdownMenuTrigger>
  ```
- **Navigation links with button chrome**: Pass `href` directly to `<Button href="/billing" variant="outline">` (renders `<a>` with `text-decoration: none`).
- **Icon-only buttons**: Always set `aria-label` when using `size="icon" | "iconSm" | "iconLg"`.

### B. Border Restraint ("No Box-in-Box")
Only the outer structural container (`Card`, `DialogContent`, `DrawerContent`, `PopoverContent`, `ResizablePanelGroup`) owns a `1px solid $border` frame:
- **Borderless by default**: `Accordion`, `Table`, `FinancialTable`, `ChartContainer`, `Calendar`, `Item` (`variant="default"`), `Empty`, `CodeBlock`, `DataList`, `ToggleGroup`, `Toolbar`, `Pagination`.
- When placing any of these inside `<CardContent>` or `<DialogContent>`, **do not** add an extra bordered wrapper `<div>` or nested `<Card>`.
- Separate inner groups with **surface fill** (`$muted`, `Item variant="muted"`), typography hierarchy, or spacing (`$spacing-md` / `$spacing-lg`).

### C. Dark-Mode Surface Elevation Ramp
In dark mode, depth comes from background luminance steps rather than bright borders:

| Layer | Token | Dark lightness | Usage |
|---|---|---|---|
| 0 — Canvas | `$background` | `3.9%` | Page background |
| 1 — Surface | `$card` | `9.0%` | `Card`, `Sidebar`, subtle raised panels |
| 2 — Floating / Modal | `$popover` / `$muted` | `14.9%` | `Dialog`, `Drawer`, `Popover`, `DropdownMenu`, `SelectContent`, `Toast`, `TabsList` track |
| 3 — Active Pill / Control | Elevated fill + `$shadow-xs` | `~20%+` | Active `TabsTrigger`, `SegmentedControl` thumb, active `ToggleGroupItem` |

Never paint a `Card` with `$background` or a `Dialog` with `$card` in dark mode.

### D. Overlay Stacking & Portals
- **No stacked modals**: Never open a second `Dialog` or `AlertDialog` over an open `Dialog`. Transition views inside one `Dialog`, open a `Drawer`/`Sheet` for secondary detail, or use inline `HoldToConfirm` for destructive confirmation.
- **Popups inside modals**: `Select`, `Combobox`, `MultiSelect`, `DatePicker`, `DropdownMenu`, and `Popover` portal via `FloatingPortal` (`--floating-transform-origin` + collision flip). Pressing `Escape` closes the open popup layer first before dismissing the parent `Dialog`/`Drawer`.
- **Command palette (`⌘K`)**: `CommandDialog` passes `<Dialog instant>` so keyboard-invoked palettes open and close with zero animation delay.
- **Tooltips**: Mount `<TooltipProvider>` once near app root (or above a toolbar) so moving between sibling triggers activates warm-handoff (`data-instant`, skipping open delay and repetitive scale animation).

### E. Forms, Validation & Notifications
- Wire `FormLabel htmlFor={id}` → control `id` + `aria-invalid={Boolean(error)}` → inline `FormMessage` directly below the control.
- **Never fire a `Toast` for field validation errors.** Reserve `Toast` for async mutation outcomes (saved, invited, failed network request).
- **Composite inputs**: `InputGroup` and `PasswordToggleField` use `:has(:focus-visible)` on the outer frame so prefix/suffix addons and the input share one focus ring without double inner borders.

### F. Choosing the Right Switcher
| Need | Component | Semantics |
|---|---|---|
| Switch in-page content panels | `Tabs` (`TabsList` + `TabsTrigger` + `TabsContent`) | ARIA `tablist` / `tabpanel` |
| Navigate between routes / URLs | `TabNav` (`TabNavLink href="…"`) | `<nav>` + `<a>` links |
| Switch a single mode/view/filter value | `SegmentedControl` | Sliding pill indicator, single state value |
| Toggle one or multiple formatting/filter flags | `ToggleGroup` (`ToggleGroupItem`) | Pressed button group (`aria-pressed`) |

---

## 3. React Re-render & Performance Rules

1. **Dispatching Toasts without re-renders**:
   - In forms, buttons, and action handlers that only *fire* notifications, call `const { addToast } = useToastActions()` from `Toast/Toast`.
   - Call `useToast()` **only** if the component actually renders `toasts` — `useToast()` subscribes via `useSyncExternalStore` and re-renders on every toast mount/dismiss.
2. **Compound list primitives**:
   - `Select`, `Combobox`, `Command`, `Tabs`, and `Carousel` split active/selection contexts internally so arrow-key navigation does not re-render every sibling item. Keep `ComboboxItem` / `SelectItem` children lightweight and pass stable callbacks where practical.
3. **High-frequency motion & timers**:
   - Isolate live ticking state (like `ToolCallCard` elapsed timers or `Countdown`) in leaf components.
   - Use `requestAnimationFrame` + direct DOM style/attribute updates for continuous scroll/pointer tracking (`ScrollProgress`, `Resizable`, `Dock`, `SegmentedControl` indicator) instead of `setState` on every `pointermove`/`scroll` frame.

---

## 4. Motion & Animation Contract

- **GPU-only properties**: Animate `transform` and `opacity` (plus `grid-template-rows: 0fr -> 1fr` on unpadded `.contentClip` wrappers in `Collapsible` / `Accordion`). Never write `transition: all` or animate `height`, `width`, `top`, or `left`.
- **Origin-aware floating surfaces**: `useFloatingPosition` sets `--floating-transform-origin` and `data-positioned="true"` synchronously before paint (`[data-positioned='false'] { animation: none !important; }` prevents `0,0` jump flashes).
- **Exit presence**: `ModalPortal` (`Dialog` `120ms`, `Drawer` `160ms`) and `Toast` (`data-state="closing"`) keep nodes mounted only until exit keyframes settle, collapsing to `0ms` when `prefers-reduced-motion: reduce` is active.
- **Tactile press**: Interactive buttons apply subtle press feedback via `$transition-press` without layout shift.

---

## 5. Known Traps & Testing Rules

1. **Dark-mode `--border` and `--input` already contain alpha** (`0 0% 100% / 0.1`):
   - ❌ `hsl(var(--border) / 0.5)` — invalid CSS in dark mode!
   - ✅ `alpha($border, 50%)` (from `src/styles/variables.scss`, compiles to `color-mix(in srgb, ...)`).
2. **jsdom has zero layout geometry**:
   - Portaled popups (`Select`, `Combobox`, `DropdownMenu`, `Popover`, `Tooltip`, `DatePicker`) stay hidden unless layout rects are stubbed. Call `useStubbedLayout()` from `src/test/layout.ts` at the top of your `describe()` block when testing portaled components.
3. **Native `:disabled` controls vs `@testing-library/user-event`**:
   - On native `<button>`, `<input>`, `<textarea>`, and `<select>`, style `:disabled` with `cursor: not-allowed; opacity: 0.5;` — **do not** add `pointer-events: none`, because `userEvent.click(disabledControl)` throws when `pointer-events: none` is set instead of letting tests verify disabled no-op behavior. Use `pointer-events: none` only on non-native wrappers (`<a aria-disabled="true">`, decorative icons).
4. **No `@/` alias inside `src/components/*`**:
   - Component folders are copied verbatim into consumer projects. Always use relative imports (`../Floating/Floating`, `../../lib/cn`, `@use '../../styles/variables.scss' as *;`).
5. **Arrow functions only**:
   - Enforced across the repo (`const MyComponent = forwardRef(...) => ...`). Never write `function` declarations.
6. **Keeping catalog & `public/llms*.txt` in sync**:
   - When adding/updating components or MCP tools, update `mcp/shacdn-server/src/catalog.ts`, `src/components/index.ts`, and `src/screens/Docs/AiDocs.copy.ts`, then run `npm run shacdn:llms` and verify with `npm run lint && npm test && npm run build && npm run build:mcp`.
