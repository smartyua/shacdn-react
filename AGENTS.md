# AGENTS.md

Entry point for coding agents working in **shacdn**: a React 19 + TypeScript + Vite
implementation of [shadcn/ui](https://ui.shadcn.com) built on SCSS modules — **no Tailwind,
no Radix, no external UI libraries**.

## Setup

```bash
npm install
npm run dev            # http://localhost:5173
```

Workspaces cover the MCP server (`@shacdn/mcp-server`) and tokens (`@shacdn/tokens`). After `npm install`:

```bash
npm run build:mcp
```

Copy the style guide into another project:

```bash
npm run shacdn:install -- /path/to/your-app
npm run shacdn:install -- /path/to/your-app --components Button,Card,Input
```

`npm run ai:bootstrap` does this for you, along with the rest of the `.ai/` tooling.

## Required checks

Run these before calling any task finished, and report which ones actually ran:

```bash
npm run lint           # must be clean — no new warnings either
npm test               # ui + mcp + ai projects
npm run build          # for anything beyond a trivial change
npm run build:mcp      # MCP server (also part of `npm run verify`)
```

After **any** code/docs/rules change, ingest into LAN RAG (`ingest_files`, project `shacdn`) before calling the task done — see `.cursor/rules/99-lan-rag.mdc`. Skip only generated junk (`node_modules`, `dist`, `.git`).

Behavioural changes need tests. Docs, comments and formatting are exempt from tests, **not** from RAG ingest.

## Where things live

| Area | Path |
|---|---|
| Components (one folder each: `Name.tsx` + `Name.module.scss`) | `src/components/` |
| Public export surface | `src/components/index.ts` |
| Design tokens | `src/styles/` (source of truth); workspace package `@shacdn/tokens` |
| ClassName helper | `src/lib/cn.ts` (`cn()`); app-only alias `@/` → `src/` |
| Demo i18n | `src/i18n/` (lazy dictionaries; `Locale` is demo-only) |
| Demo screens | `src/screens/` |
| BESS Solar demo | `src/screens/Dashboard/pages/Bess/` → `/dashboard/bess` (header nav) |
| CRM / ERP demo | `src/screens/CrmErp/` → `/crm` (header nav) |
| MCP export server | `mcp/shacdn-server/` |
| AI tooling, memory, skills | `.ai/` |
| Current docs | `docs/` (one-off historical reports live in `docs/archive/` — do not treat them as current) |
| UI contract for agents | [`design.md`](./design.md) — tokens, layout, component choice |

## Conventions that are enforced

- **Arrow functions only.** No `function` declarations; see `.cursor/rules/arrow-functions.mdc`.
- **Tokens, not literals.** Colours, spacing, radii and control heights come from
  `variables.scss`. Never hardcode hex/HSL values or `transition: all`.
- **Surface hierarchy over nested borders.** `Card`, `DialogContent`, `DrawerContent`, and
  `PopoverContent` own the outer border; child primitives (`Accordion`, `Table`, `ChartContainer`,
  `Calendar`, `Item` default, `Empty`, `CodeBlock`, `DataList`) stay borderless inside them.
  In dark mode preserve `$background` (3.9%) < `$card` (9%) < `$popover` (14.9%) < active pill.
- **Re-render discipline.** Use `useToastActions()` (not `useToast()`) in components that only
  trigger notifications; keep `<TooltipProvider>` mounted above tooltips for warm-handoff; use
  `asChild` on `*Trigger` components wrapping `<Button>`.
- **Design parity.** ui.shadcn.com is the reference. Record deltas in
  `docs/SHADCN_PARITY_MATRIX.md` rather than silently diverging.
- **Accessibility.** Correct roles, labels, and keyboard paths are part of "done".

## Three traps worth knowing

1. **`--border` and `--input` carry alpha in dark mode** (`0 0% 100% / 0.1`). Composing more
   alpha with `hsl(var(--border) / 0.5)` produces invalid CSS. Use `alpha($border, 50%)`.
   Do not use the `@/` alias inside copyable component folders — consumers get relative imports.
2. **jsdom performs no layout**, so floating surfaces stay `visibility: hidden` and drop out
   of the accessibility tree, breaking `getByRole`. Use `useStubbedLayout()` from
   `src/test/layout.ts` when testing anything portaled.
3. **Native `:disabled` controls and `userEvent`**. Keep `cursor: not-allowed; opacity: 0.5;`
   on native `<button>`, `<input>`, `<textarea>`, and `<select>` — adding `pointer-events: none`
   causes `@testing-library/user-event` disabled click tests to throw instead of asserting a no-op.

## Keeping the MCP catalog & `llms.txt` honest

`mcp/shacdn-server/src/catalog.ts` describes every component to other agents, and the MCP server
exposes token-efficient `get_component_contract` and `compose_components` endpoints for prop/slot
discovery and multi-component wiring.
`mcp/shacdn-server/catalog.test.ts` and `llms.test.ts` fail on drift — if you add, rename or
re-export a component or MCP tool, update `catalog.ts`, `src/components/index.ts`, and
`src/screens/Docs/AiDocs.copy.ts`, then regenerate `public/llms*.txt` and `public/catalog.json`
with `npm run shacdn:llms`.

More detail: [`docs/AI_AGENT_GUIDE.md`](./docs/AI_AGENT_GUIDE.md) and `.cursor/rules/`.
