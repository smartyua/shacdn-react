# shacdn MCP Server

Local stdio MCP server for AI coding agents to discover, inspect, compose, and install **shacdn** (React 19 + TypeScript + SCSS Modules shadcn/ui — zero Tailwind, zero Radix).

- **Agent playbook:** [docs/AI_AGENT_GUIDE.md](../../docs/AI_AGENT_GUIDE.md)
- **Consumer integration guide:** [docs/INTEGRATION_GUIDE.md](../../docs/INTEGRATION_GUIDE.md)

## Setup in Cursor / MCP Clients

1. Build the server from the repo root:
   ```bash
   npm run build:mcp
   ```
2. Enable **shacdn** in Cursor → Settings → MCP (pre-configured in `.cursor/mcp.json`, entry `mcp/shacdn-server/dist/index.js`).

## Tools (12)

| Tool | Description |
|------|-------------|
| `list_components` | Full catalog of components with providers, aliases, and demo-only markers |
| `search_components` | Search components by name, task, or intent (`"quota"`, `"confirm"`, `"table"`) |
| `get_component_contract` | **Low-token API inspector**: live TypeScript `Props`, exports, `asChild` triggers, `data-slot`s, providers, and interaction/re-render rules without dumping full source |
| `compose_components` | **Multi-object planner**: resolves companions, transitive copy order, root providers, pairwise anti-pattern diagnostics (`asChild`, borderless nesting, dark-mode elevation, `useToastActions`), and an idiomatic TSX wiring blueprint |
| `get_component` | Full TSX + SCSS module source for one component |
| `get_component_bundle` | Full source files for components + transitive internal dependencies in copy order |
| `get_install_command` | One-line CLI command, copy order, and required providers |
| `get_design_system` | `variables.scss`, `globals.scss`, `theme.ts`, `theme-init.ts`, and `cn.ts` |
| `get_integration_guide` | Step-by-step bootstrap guide for a consumer React + Vite/SPA project |
| `install_to_project` | **Write** tokens (`src/styles/`) and optional components directly into `targetDir` (`dryRun` and `force` supported) |
| `list_screen_patterns` | Full-screen reference compositions (`sessy-landing`, `shadcn-home`, `bess-solar`, `finance-dashboard`) |
| `get_screen_pattern` | Screen source together with its required component bundle |

## Recommended Low-Token Agent Workflow

```text
search_components("settings")
  → compose_components({ scenario: "settings-page" })
  → get_component_contract({ components: ["Card", "Item", "NumberField", "UsageMeter", "HoldToConfirm", "Toast"] })
  → install_to_project({ targetDir: "/path/to/app", components: ["TabNav", "Card", "Item", "Switch", "NumberField", "UsageMeter", "HoldToConfirm", "Toast"] })
```

Fetch `get_component` / `get_component_bundle` only when you need to read or customize internal DOM/SCSS implementation details.

## CLI Installer & `llms.txt` Generator

From the shacdn repo root:

```bash
# Install tokens + components into another app
npm run shacdn:install -- /path/to/your-app
npm run shacdn:install -- /path/to/your-app --components Button,Card --dry-run

# Regenerate public/llms.txt, public/llms-full.txt, and public/catalog.json
npm run shacdn:llms
```

`mcp/shacdn-server/catalog.test.ts` and `mcp/shacdn-server/llms.test.ts` verify that the catalog, barrel (`src/components/index.ts`), `/docs/ai` tool table (`src/screens/Docs/AiDocs.copy.ts`), and `public/llms*.txt` never drift.

## vs official shadcn MCP

- **shadcn MCP** — Tailwind/Radix registry reference for visual/API parity checks only
- **shacdn MCP** — actual React 19 + SCSS Module contracts, composition rules, and source installer from this repo

## Development

```bash
npm run build:mcp   # tsc → mcp/shacdn-server/dist/
npm test            # runs catalog.test.ts, llms.test.ts, contract.test.ts, plus UI & AI suites
```
