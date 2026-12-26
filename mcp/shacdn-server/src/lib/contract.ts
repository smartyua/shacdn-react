import {
  INTERNAL_DEPS,
  getComponentMeta,
  searchCatalog,
  type ComponentMeta,
} from '../catalog.js';
import { getProvidersForComponents, resolveDependencyTree } from './deps.js';
import { readComponentFiles } from './fs.js';
import { installCommand } from './llms.js';
import { consumerImportPath } from './paths.js';

export interface ComponentContract {
  name: string;
  folder: string;
  description: string;
  importPath: string;
  exports: string[];
  directDependencies: string[];
  dependencyTree: string[];
  providers: string[];
  aliasOf?: string;
  demoOnly: boolean;
  asChildTriggers: string[];
  slots: string[];
  stateControl: string[];
  typeDefinitions: string[];
  interactionNotes: string[];
}

export interface CompositionScenario {
  id: string;
  title: string;
  keywords: string[];
  summary: string;
  components: string[];
  tsx: string;
}

const COMPONENT_INTERACTION_NOTES: Record<string, string[]> = {
  Accordion: [
    'Outer container is borderless by default (1px hairlines only between items) — do not wrap inside an extra bordered div when placing in Card or Dialog.',
    'Built on Collapsible with GPU-friendly CSS Grid 0fr -> 1fr height transition.',
  ],
  Alert: [
    'Persistent inline page/section notice. Use FormMessage for field errors and Toast (via useToastActions) for transient async results.',
  ],
  AlertDialog: [
    'Blocking modal confirmation for irreversible actions. For inline non-modal destructive confirmation, consider HoldToConfirm.',
    'Never open an AlertDialog on top of another open Dialog — transition state in place or use Drawer/Sheet for the parent detail view.',
  ],
  Button: [
    'Pass `href` to render an `<a>` with button chrome and `text-decoration: none` — never wrap `<Button>` inside `<a>` or `<button>`.',
    'When triggering DropdownMenu, Popover, Tooltip, HoverCard, or Collapsible, pass `asChild` on the `*Trigger` so `<Button>` owns the single DOM button and variant styles.',
    'Icon-only sizes (`icon`, `iconSm`, `iconLg`) require an explicit `aria-label`.',
  ],
  ButtonGroup: [
    'Applies variant-aware hairlines between adjacent buttons without double borders. Keep all child buttons at the same `size`.',
  ],
  Calendar: [
    'Outer shell is borderless by default so it embeds cleanly inside Popover, DatePicker, or Card without box-in-box borders.',
  ],
  Card: [
    'Uses `$card` surface (`9%` lightness in dark mode above `3.9%` `$background`). Never nest bordered Cards inside Cards; use `$muted` fills or `Item variant="muted"` for inner grouping.',
    'Child primitives (`Accordion`, `Table`, `ChartContainer`, `Calendar`, `Item`, `Empty`, `CodeBlock`, `DataList`) are already borderless — place them directly in `CardContent`.',
  ],
  Chart: [
    '`ChartContainer` is borderless by default; wrap in `Card` when a framed dashboard tile is needed. Series colors must use `$chart-1` … `$chart-5` in order.',
  ],
  CodeBlock: [
    'Uses subtle surface fill without heavy outer border so it nests cleanly inside `Card`, `TabsContent`, or `CollapsibleContent`.',
  ],
  Collapsible: [
    'Animates height via CSS Grid `0fr -> 1fr` on `.contentClip`; keep vertical padding on inner children so closed state collapses cleanly to 0px.',
  ],
  ComboButton: [
    'Joins a primary `ComboButtonAction` with a `ComboButtonMenu` (`DropdownMenu`) using variant-aware dividers and preserved `asChild` classes.',
  ],
  Combobox: [
    'Compound API (`Combobox`, `ComboboxInput`, `ComboboxContent`, `ComboboxList`, `ComboboxItem`, `ComboboxEmpty`) splits active-index context for O(1) keyboard navigation without full-list re-renders.',
    'Portals via `FloatingPortal`; call `useStubbedLayout()` from `src/test/layout.ts` in jsdom tests.',
  ],
  Command: [
    '`CommandDialog` sets `<Dialog instant>` so `⌘K` opens and closes with zero animation latency. Splits query and selection contexts to avoid item re-renders.',
  ],
  ContextMenu: [
    'Positioned via `FloatingPortal` at pointer coordinates with origin-aware enter animation and Escape/outside-click dismissal.',
  ],
  DataList: [
    'Borderless definition list (`<dl>`) for key/value metadata inside `Card`, `Drawer`, or settings sections.',
  ],
  DatePicker: [
    'Combines trigger button, `FloatingPortal`, and borderless `Calendar`. Use `useStubbedLayout()` in jsdom tests.',
  ],
  DateRangePicker: [
    'Two-bound range selection over `Calendar` + `FloatingPortal`. Use `useStubbedLayout()` in jsdom tests.',
  ],
  Dialog: [
    'Renders on elevated `$popover` surface (`14.9%` in dark mode) with `120ms` exit presence via `ModalPortal`. Pass `instant` for keyboard-invoked command palettes.',
    'Do not stack a second `Dialog` over an open `Dialog` — use `Drawer`/`Sheet` for secondary flows or close the first.',
    'Footer convention: Cancel (`variant="outline"` or `"ghost"`) before Confirm (`variant="default"` or `"destructive"`).',
  ],
  Drawer: [
    'Side/edge sheet (`side="right" | "left" | "top" | "bottom"`) using `$ease-drawer` and `160ms` exit presence. Preferred over nested modals for detail drawers and inspectors.',
  ],
  DropdownMenu: [
    'Always wire `<DropdownMenuTrigger asChild><Button variant="outline">…</Button></DropdownMenuTrigger>` to avoid nested `<button>` elements.',
    'Supports `DropdownMenuCheckboxItem`, `DropdownMenuRadioGroup`/`DropdownMenuRadioItem`, `DropdownMenuShortcut`, and `DropdownMenuSub`.',
  ],
  Empty: [
    'Borderless by default (`Empty`, `EmptyHeader`, `EmptyMedia`, `EmptyTitle`, `EmptyDescription`, `EmptyContent`). Keep copy concise with at most one primary CTA.',
  ],
  Field: [
    'Lightweight label + control + description wrapper when full `Form` context is not needed. Pair `FieldLabel htmlFor` with control `id`.',
  ],
  Form: [
    'Wire `FormLabel htmlFor={id}`, control `id` + `aria-invalid={Boolean(error)}`, and `FormMessage` inline below the field. Never report field validation errors via `Toast`.',
  ],
  HoldToConfirm: [
    'Inline press-and-hold (pointer or Space/Enter) safeguard for destructive actions when a blocking `AlertDialog` is too heavy.',
  ],
  HoverCard: [
    'Preview-only hover surface for supplementary context; interactive actions belong in `Popover` or `DropdownMenu`.',
  ],
  Input: [
    'Height `$control-h-md` (32px). Set `aria-invalid="true"` on validation error (`border-color: $destructive`). Native `:disabled` keeps `cursor: not-allowed; opacity: 0.5`.',
  ],
  InputGroup: [
    'Unifies prefix/suffix `InputGroupAddon` and `Input` with a shared `:has(:focus-visible)` ring and zero double inner borders.',
  ],
  Item: [
    'Default `variant="default"` is borderless for clean stacking inside `Card` or lists. Use `variant="muted"` for soft surface contrast or `variant="outline"` only standalone on `$background`.',
  ],
  Locale: [
    'Demo-only i18n provider/switcher for the shacdn showcase — do NOT copy into consumer applications.',
  ],
  Modal: [
    'Registry alias of `Dialog` (`Modal/modalLayer.tsx` provides shared focus trap, Escape/backdrop dismissal, and exit animation presence).',
  ],
  NativeSelect: [
    'Zero-portal native `<select>` styled to `$control-h-md` — prefer for simple mobile-friendly forms or inside tight containers where a custom listbox popup is unnecessary.',
  ],
  Popover: [
    'Pass `asChild` on `<PopoverTrigger asChild>` when wrapping `<Button>`. Origin-aware spring enter via `--floating-transform-origin`.',
  ],
  SegmentedControl: [
    'Single-choice value/view switcher with a direct-DOM sliding pill indicator (zero extra layout re-render loop). Use for mode/billing/view toggles, not URL navigation (`TabNav`).',
  ],
  Select: [
    'Custom ARIA listbox portaled via `FloatingPortal` with split active-item context (no O(N) option re-renders). In jsdom tests, call `useStubbedLayout()`.',
  ],
  Sheet: [
    'Alias of `Drawer` (`Sheet`, `SheetContent`, `SheetHeader`, `SheetFooter`, `SheetTitle`, `SheetDescription`).',
  ],
  Sidebar: [
    'App shell navigation using surface contrast rather than heavy outer box borders; pair with `SidebarInset` and `SidebarTrigger`.',
  ],
  SiteHeader: [
    'Demo-only showcase header — do NOT copy into consumer applications.',
  ],
  Sonner: [
    'Alias of `Toast`. Prefer `useToastActions()` from `Toast` when only dispatching notifications.',
  ],
  Table: [
    'Borderless outer table with subtle row dividers — place inside `Card` (with flush or padded `CardContent`) rather than wrapping in another bordered container.',
  ],
  TabNav: [
    'Anchor/route navigation styled like tabs (no `tabpanel`s). Use `Tabs` when switching in-page panels without navigation.',
  ],
  Tabs: [
    'In-page ARIA `tablist` + `tabpanel`s with split focus context and elevated active pill in dark mode. Do not use for URL links (use `TabNav`).',
  ],
  Toast: [
    'Wrap app root in `<ToastProvider>`. Call `useToastActions()` (`{ addToast, removeToast }`) in action triggers so components do NOT re-render when toasts mount/unmount; use `useToast()` only when rendering the `toasts` array.',
    'Hover or focus automatically pauses auto-dismiss timer; exit animation runs cleanly via `data-state="closing"`.',
  ],
  ToggleGroup: [
    'Borderless/muted grouped toggles with elevated active state. Use for multi/single formatting or filter pills; use `SegmentedControl` for mutually exclusive view modes.',
  ],
  ToolCallCard: [
    'Isolates live elapsed timer into an internal leaf component so streaming tool args/payloads do not re-render every 100ms. Wrap multiple calls in `ToolCallGroup`.',
  ],
  Toolbar: [
    'Roving-tabindex accessible toolbar (`role="toolbar"`). Requires `Direction` + `Floating` dependencies (resolved automatically by installer).',
  ],
  Tooltip: [
    'Wrap app root (or toolbar ancestor) once in `<TooltipProvider>` to enable warm-handoff (`data-instant` skips delay and enter animation when moving across adjacent triggers).',
    'Use `<TooltipTrigger asChild><Button size="icon" variant="ghost" aria-label="…">…</Button></TooltipTrigger>`.',
  ],
};

export const COMPOSITION_SCENARIOS: CompositionScenario[] = [
  {
    id: 'modal-form',
    title: 'Modal Dialog Form with Validation & Toast',
    keywords: ['modal', 'dialog', 'form', 'edit', 'create', 'popup form'],
    summary:
      'Dialog with accessible Form fields, Select popup, inline FormMessage errors, and re-render-safe useToastActions() commit notification.',
    components: ['Dialog', 'Form', 'Input', 'Select', 'Button', 'Toast'],
    tsx: `import { useState, type FormEvent } from 'react';
import { Button } from './components/Button/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './components/Dialog/Dialog';
import { Form, FormDescription, FormField, FormLabel, FormMessage } from './components/Form/Form';
import { Input } from './components/Input/Input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './components/Select/Select';
import { useToastActions } from './components/Toast/Toast';

export const InviteMemberDialog = () => {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('member');
  const [error, setError] = useState<string | null>(null);
  const { addToast } = useToastActions();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!email.includes('@')) {
      setError('Enter a valid work email address.');
      return;
    }
    setError(null);
    setOpen(false);
    addToast({ title: 'Invitation sent', description: \`Invited \${email} as \${role}.\` });
  };

  return (
    <>
      <Button onClick={() => setOpen(true)}>Invite member</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent onClose={() => setOpen(false)}>
          <DialogHeader>
            <DialogTitle>Invite team member</DialogTitle>
            <DialogDescription>Send a workspace invite with role permissions.</DialogDescription>
          </DialogHeader>
          <Form onSubmit={handleSubmit}>
            <FormField>
              <FormLabel htmlFor="invite-email">Work email</FormLabel>
              <Input
                id="invite-email"
                type="email"
                value={email}
                aria-invalid={Boolean(error)}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@company.com"
              />
              <FormDescription>Must match your verified company domain.</FormDescription>
              {error ? <FormMessage>{error}</FormMessage> : null}
            </FormField>
            <FormField>
              <FormLabel htmlFor="invite-role">Role</FormLabel>
              <Select value={role} onValueChange={setRole}>
                <SelectTrigger id="invite-role">
                  <SelectValue placeholder="Choose role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="member">Member</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Send invite</Button>
            </DialogFooter>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
};`,
  },
  {
    id: 'data-table',
    title: 'Data Table Card with Filter Toolbar & Row Actions Menu',
    keywords: ['table', 'data table', 'list', 'crud', 'toolbar', 'dropdown', 'filter', 'pagination'],
    summary:
      'Card wrapping a filter header (Input + SegmentedControl) and a borderless Table with asChild DropdownMenu row actions and Empty fallback.',
    components: ['Card', 'Input', 'SegmentedControl', 'Table', 'Badge', 'DropdownMenu', 'Button', 'Empty'],
    tsx: `import { useState } from 'react';
import { Badge } from './components/Badge/Badge';
import { Button } from './components/Button/Button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from './components/Card/Card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './components/DropdownMenu/DropdownMenu';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from './components/Empty/Empty';
import { Input } from './components/Input/Input';
import { SegmentedControl } from './components/SegmentedControl/SegmentedControl';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './components/Table/Table';

interface DeploymentRow {
  id: string;
  service: string;
  status: 'ready' | 'failed';
}

export const DeploymentsCard = ({ rows }: { rows: DeploymentRow[] }) => {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');

  const visible = rows.filter(
    (row) =>
      (filter === 'all' || row.status === filter) &&
      row.service.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Deployments</CardTitle>
        <CardDescription>Recent production builds and rollbacks.</CardDescription>
        <CardAction>
          <SegmentedControl
            value={filter}
            onValueChange={setFilter}
            options={[
              { value: 'all', label: 'All' },
              { value: 'ready', label: 'Ready' },
              { value: 'failed', label: 'Failed' },
            ]}
          />
        </CardAction>
      </CardHeader>
      <CardContent>
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter services…"
          aria-label="Filter services"
        />
        {visible.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>No matching deployments</EmptyTitle>
              <EmptyDescription>Adjust your search or status filter to see results.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="outline" size="sm" onClick={() => { setFilter('all'); setQuery(''); }}>
                Reset filters
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Service</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.service}</TableCell>
                  <TableCell>
                    <Badge variant={row.status === 'ready' ? 'success' : 'destructive'}>
                      {row.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" aria-label={\`Actions for \${row.service}\`}>
                          Actions
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        <DropdownMenuItem>Inspect logs</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem>Rollback</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
};`,
  },
  {
    id: 'dashboard-kpi',
    title: 'KPI Metrics + Borderless Chart & Tabs Overview',
    keywords: ['dashboard', 'kpi', 'metrics', 'analytics', 'chart', 'overview'],
    summary:
      'MetricCard KPI strip paired with a Card containing Tabs and a borderless ChartContainer (no double card borders).',
    components: ['MetricCard', 'Card', 'Tabs', 'Chart', 'DateRangePicker', 'Button'],
    tsx: `import { useState } from 'react';
import { BarChart, ChartContainer } from './components/Chart/Chart';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from './components/Card/Card';
import { DateRangePicker, type DateRange } from './components/DateRangePicker/DateRangePicker';
import { MetricCard } from './components/MetricCard/MetricCard';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/Tabs/Tabs';

export const RevenueOverview = () => {
  const [range, setRange] = useState<DateRange>({ from: undefined, to: undefined });

  return (
    <section>
      <MetricCard
        label="Monthly recurring revenue"
        value="$48,200"
        delta={8.4}
        deltaLabel="vs last month"
        trend={[38, 41, 40, 44, 46, 48.2]}
      />
      <Card>
        <CardHeader>
          <CardTitle>Usage & revenue</CardTitle>
          <CardDescription>Borderless ChartContainer sits directly inside CardContent.</CardDescription>
          <CardAction>
            <DateRangePicker value={range} onValueChange={setRange} />
          </CardAction>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="revenue">
            <TabsList>
              <TabsTrigger value="revenue">Revenue</TabsTrigger>
              <TabsTrigger value="requests">Requests</TabsTrigger>
            </TabsList>
            <TabsContent value="revenue">
              <ChartContainer title="Net revenue ($k)">
                <BarChart
                  data={[
                    { label: 'Jan', value: 38 },
                    { label: 'Feb', value: 42 },
                    { label: 'Mar', value: 48 },
                  ]}
                />
              </ChartContainer>
            </TabsContent>
            <TabsContent value="requests">
              <ChartContainer title="API requests (M)">
                <BarChart
                  data={[
                    { label: 'Jan', value: 12 },
                    { label: 'Feb', value: 15 },
                    { label: 'Mar', value: 19 },
                  ]}
                />
              </ChartContainer>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </section>
  );
};`,
  },
  {
    id: 'settings-page',
    title: 'Settings Page with Borderless Items, Quota Meter & Safe Delete',
    keywords: ['settings', 'preferences', 'account', 'billing', 'quota', 'delete'],
    summary:
      'TabNav route navigation, Card sections with borderless Item rows + Switch/NumberField, UsageMeter allowance, and HoldToConfirm destructive zone.',
    components: ['TabNav', 'Card', 'Item', 'Switch', 'NumberField', 'UsageMeter', 'HoldToConfirm', 'Toast'],
    tsx: `import { useState } from 'react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './components/Card/Card';
import { HoldToConfirm } from './components/HoldToConfirm/HoldToConfirm';
import { Item, ItemContent, ItemDescription, ItemTitle } from './components/Item/Item';
import { NumberField } from './components/NumberField/NumberField';
import { Switch } from './components/Switch/Switch';
import { TabNav, TabNavLink } from './components/TabNav/TabNav';
import { useToastActions } from './components/Toast/Toast';
import { UsageMeter } from './components/UsageMeter/UsageMeter';

export const WorkspaceSettings = () => {
  const [auditLogs, setAuditLogs] = useState(true);
  const [seats, setSeats] = useState(12);
  const { addToast } = useToastActions();

  return (
    <div>
      <TabNav aria-label="Settings sections">
        <TabNavLink href="#general" active>General</TabNavLink>
        <TabNavLink href="#billing">Billing</TabNavLink>
      </TabNav>

      <Card>
        <CardHeader>
          <CardTitle>Workspace controls</CardTitle>
          <CardDescription>Items stay borderless inside CardContent to prevent box-in-box clutter.</CardDescription>
        </CardHeader>
        <CardContent>
          <Item>
            <ItemContent>
              <ItemTitle>Audit log retention</ItemTitle>
              <ItemDescription>Stream security events to your SIEM destination.</ItemDescription>
            </ItemContent>
            <Switch checked={auditLogs} onChange={(e) => setAuditLogs(e.target.checked)} aria-label="Audit log retention" />
          </Item>
          <Item>
            <ItemContent>
              <ItemTitle>Licensed seats</ItemTitle>
              <ItemDescription>Active billing seats for this cycle.</ItemDescription>
            </ItemContent>
            <NumberField value={seats} onChange={setSeats} min={1} max={500} aria-label="Licensed seats" />
          </Item>
          <UsageMeter
            label="Monthly build minutes"
            total={10000}
            unit="min"
            segments={[
              { label: 'Production', value: 5200 },
              { label: 'Preview', value: 2100 },
            ]}
          />
        </CardContent>
        <CardFooter>
          <HoldToConfirm
            label="Hold to reset workspace"
            onConfirm={() => addToast({ title: 'Workspace reset scheduled', variant: 'destructive' })}
          />
        </CardFooter>
      </Card>
    </div>
  );
};`,
  },
  {
    id: 'command-palette',
    title: 'Instant Command Palette (⌘K) with Secondary Detail Drawer',
    keywords: ['command', 'cmdk', 'search', 'palette', 'shortcut', 'drawer', 'inspector'],
    summary:
      'CommandDialog (instant zero-latency modal) handing off selection to a Drawer inspector instead of stacking two Dialogs.',
    components: ['Command', 'Kbd', 'Button', 'Drawer', 'DataList'],
    tsx: `import { useState } from 'react';
import { Button } from './components/Button/Button';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from './components/Command/Command';
import { DataList, DataListItem, DataListLabel, DataListValue } from './components/DataList/DataList';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from './components/Drawer/Drawer';
import { Kbd } from './components/Kbd/Kbd';

export const QuickJumpPalette = () => {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<string | null>(null);

  const handlePick = (recordId: string) => {
    setPaletteOpen(false);
    setSelectedRecord(recordId);
  };

  return (
    <>
      <Button variant="outline" onClick={() => setPaletteOpen(true)}>
        Jump to… <Kbd>⌘K</Kbd>
      </Button>

      <CommandDialog open={paletteOpen} onOpenChange={setPaletteOpen}>
        <Command>
          <CommandInput placeholder="Search projects, invoices, commands…" />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>
            <CommandGroup heading="Records">
              <CommandItem value="INV-2048" onSelect={() => handlePick('INV-2048')}>Invoice INV-2048</CommandItem>
              <CommandItem value="INV-2049" onSelect={() => handlePick('INV-2049')}>Invoice INV-2049</CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>

      <Drawer open={Boolean(selectedRecord)} onOpenChange={(open) => !open && setSelectedRecord(null)}>
        <DrawerContent side="right" onClose={() => setSelectedRecord(null)}>
          <DrawerHeader>
            <DrawerTitle>{selectedRecord}</DrawerTitle>
            <DrawerDescription>Record inspector opened without stacking modals.</DrawerDescription>
          </DrawerHeader>
          <DataList>
            <DataListItem>
              <DataListLabel>ID</DataListLabel>
              <DataListValue>{selectedRecord}</DataListValue>
            </DataListItem>
          </DataList>
        </DrawerContent>
      </Drawer>
    </>
  );
};`,
  },
  {
    id: 'ai-chat',
    title: 'AI Agent Thread with Streaming Tool Calls & Mention Composer',
    keywords: ['chat', 'ai', 'agent', 'conversation', 'message', 'tool call', 'streaming', 'composer'],
    summary:
      'MessageScrollerProvider + Message/Bubble rows, isolated-timer ToolCallGroup, ThinkingLoader, and MentionTextarea composer.',
    components: [
      'MessageScroller',
      'Message',
      'Bubble',
      'ToolCallCard',
      'ThinkingLoader',
      'MentionTextarea',
      'Button',
    ],
    tsx: `import { useState } from 'react';
import { Bubble, BubbleContent } from './components/Bubble/Bubble';
import { Button } from './components/Button/Button';
import { MentionTextarea } from './components/MentionTextarea/MentionTextarea';
import { Message, MessageContent } from './components/Message/Message';
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from './components/MessageScroller/MessageScroller';
import { ThinkingLoader } from './components/ThinkingLoader/ThinkingLoader';
import { ToolCallCard, ToolCallGroup } from './components/ToolCallCard/ToolCallCard';

export const AgentThread = () => {
  const [draft, setDraft] = useState('');

  return (
    <MessageScrollerProvider>
      <MessageScroller>
        <MessageScrollerViewport>
          <MessageScrollerContent>
            <MessageScrollerItem>
              <Message>
                <MessageContent>
                  <Bubble>
                    <BubbleContent>Audit the recent deploy latency spike.</BubbleContent>
                  </Bubble>
                </MessageContent>
              </Message>
            </MessageScrollerItem>
            <MessageScrollerItem>
              <ToolCallGroup label="2 tool calls">
                <ToolCallCard
                  name="query_metrics"
                  status="success"
                  durationMs={420}
                  args={{ service: 'edge-gateway', window: '1h' }}
                />
              </ToolCallGroup>
              <ThinkingLoader phases={['Checking p99 traces', 'Comparing release diffs']} />
            </MessageScrollerItem>
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton />
      </MessageScroller>

      <div>
        <MentionTextarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          users={[{ id: 'ops', handle: 'ops-oncall', label: 'Ops Oncall' }]}
          commands={[{ id: 'trace', name: 'trace', description: 'Inspect trace ID' }]}
          placeholder="Ask follow-up, @mention or /command…"
        />
        <Button disabled={!draft.trim()}>Send</Button>
      </div>
    </MessageScrollerProvider>
  );
};`,
  },
];

/** Extracts brace-balanced `export interface ...` and `export type ...` declarations from TSX source. */
export const extractExportedTypes = (source: string): string[] => {
  const results: string[] = [];
  const lines = source.split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (/^export\s+interface\s+[A-Za-z0-9_]+/.test(trimmed)) {
      const block: string[] = [];
      let depth = 0;
      let opened = false;

      while (i < lines.length) {
        const current = lines[i];
        block.push(current);
        for (const ch of current) {
          if (ch === '{') {
            depth += 1;
            opened = true;
          } else if (ch === '}') {
            depth -= 1;
          }
        }
        i += 1;
        if (opened && depth <= 0) break;
      }
      results.push(block.join('\n').trim());
      continue;
    }

    if (/^export\s+type\s+[A-Za-z0-9_]+/.test(trimmed) && !/^export\s+type\s*\{/.test(trimmed)) {
      const block: string[] = [];
      let depth = 0;

      while (i < lines.length) {
        const current = lines[i];
        block.push(current);
        for (const ch of current) {
          if (ch === '{' || ch === '(') depth += 1;
          else if (ch === '}' || ch === ')') depth -= 1;
        }
        i += 1;
        if (depth <= 0 && current.trim().endsWith(';')) break;
      }
      results.push(block.join('\n').trim());
      continue;
    }

    i += 1;
  }

  return results;
};

const extractAdditionalRuntimeExports = (source: string, listed: string[]): string[] => {
  const known = new Set(listed);
  const found: string[] = [];
  for (const match of source.matchAll(/export\s+const\s+([A-Za-z0-9_]+)\b/g)) {
    const name = match[1];
    if (!known.has(name)) {
      known.add(name);
      found.push(name);
    }
  }
  return found;
};

const detectAsChildTriggers = (typeDefs: string[], exportsList: string[]): string[] => {
  const triggers: string[] = [];
  for (const def of typeDefs) {
    if (!/\basChild\??\s*:\s*boolean/.test(def)) continue;
    const match = def.match(/^export\s+(?:interface|type)\s+([A-Za-z0-9_]+?)Props\b/);
    if (match && exportsList.includes(match[1])) {
      triggers.push(match[1]);
    }
  }
  return triggers;
};

const detectSlots = (source: string): string[] => {
  const slots = new Set<string>();
  for (const match of source.matchAll(/data-slot="([^"]+)"/g)) {
    slots.add(match[1]);
  }
  return [...slots];
};

const detectStateControl = (typeDefs: string[]): string[] => {
  const joined = typeDefs.join('\n');
  const pairs: string[] = [];
  if (/\bopen\??\s*:/.test(joined) && /\bonOpenChange\??\s*:/.test(joined)) {
    pairs.push('open / defaultOpen / onOpenChange');
  }
  if (/\bvalue\??\s*:/.test(joined) && /\bonValueChange\??\s*:/.test(joined)) {
    pairs.push('value / defaultValue / onValueChange');
  } else if (/\bvalue\??\s*:/.test(joined) && /\bonChange\??\s*:/.test(joined)) {
    pairs.push('value / defaultValue / onChange');
  }
  if (/\bchecked\??\s*:/.test(joined) && /\bonCheckedChange\??\s*:/.test(joined)) {
    pairs.push('checked / defaultChecked / onCheckedChange');
  }
  return pairs;
};

export const getComponentContract = (name: string): ComponentContract | null => {
  const meta = getComponentMeta(name);
  if (!meta) return null;

  const files = readComponentFiles(meta.folder);
  const allTsx = files
    ? [
        files.tsx,
        ...files.extras
          .filter((extra) => /\.(?:tsx|ts)$/i.test(extra.path))
          .map((extra) => extra.content),
      ].join('\n')
    : '';

  let typeDefinitions = extractExportedTypes(allTsx);
  if (typeDefinitions.length === 0 && meta.aliasOf) {
    const targetFiles = readComponentFiles(meta.aliasOf);
    if (targetFiles) {
      typeDefinitions = extractExportedTypes(targetFiles.tsx);
    }
  }

  const allExports = [...meta.exports, ...extractAdditionalRuntimeExports(allTsx, meta.exports)];
  const dependencyTree = resolveDependencyTree([meta.folder]);
  const providers = getProvidersForComponents(dependencyTree);
  const asChildTriggers = detectAsChildTriggers(typeDefinitions, allExports);
  const slots = detectSlots(allTsx);
  const stateControl = detectStateControl(typeDefinitions);
  const interactionNotes = [
    ...(meta.demoOnly
      ? ['DEMO-ONLY component (`Locale` / `SiteHeader`) — never copy into consumer applications.']
      : []),
    ...(COMPONENT_INTERACTION_NOTES[meta.name] ?? []),
  ];

  return {
    name: meta.name,
    folder: meta.folder,
    description: meta.description,
    importPath: consumerImportPath(meta.folder),
    exports: allExports,
    directDependencies: INTERNAL_DEPS[meta.folder] ?? [],
    dependencyTree,
    providers,
    aliasOf: meta.aliasOf,
    demoOnly: Boolean(meta.demoOnly),
    asChildTriggers,
    slots,
    stateControl,
    typeDefinitions,
    interactionNotes,
  };
};

export const formatComponentContracts = (names: string[]): string => {
  if (names.length === 0) {
    return 'Provide at least one component name (e.g. `["Dialog", "Select", "Button"]`).';
  }

  const resolved: ComponentContract[] = [];
  const unknown: string[] = [];

  for (const raw of names) {
    const contract = getComponentContract(raw);
    if (!contract) {
      unknown.push(raw);
    } else if (!resolved.some((c) => c.name === contract.name)) {
      resolved.push(contract);
    }
  }

  const sections: Array<string | null> = [
    `# shacdn Component Contracts (${resolved.map((c) => c.name).join(', ') || 'none'})`,
    '',
    '> Compact API & interaction surface extracted directly from component `.tsx` sources (use `get_component_bundle` only when you need full SCSS/DOM implementation).',
  ];

  if (unknown.length > 0) {
    sections.push('', `⚠️ Unknown components: ${unknown.join(', ')}. Use \`search_components\` to find exact names.`);
  }

  if (resolved.length > 1) {
    const combinedNames = resolved.filter((c) => !c.demoOnly).map((c) => c.name);
    const fullTree = resolveDependencyTree(combinedNames);
    const allProviders = getProvidersForComponents(fullTree);
    sections.push(
      '',
      '## Combined Install & Dependency Graph',
      `- Install command: \`${installCommand(combinedNames)}\``,
      `- Full copy order: ${fullTree.join(' → ') || 'none'}`,
      `- Required root providers: ${allProviders.length > 0 ? allProviders.join('; ') : 'none'}`,
    );
  }

  for (const contract of resolved) {
    sections.push(
      '',
      `## ${contract.name}${contract.aliasOf ? ` (alias of ${contract.aliasOf})` : ''}${contract.demoOnly ? ' [DEMO-ONLY]' : ''}`,
      `${contract.description}.`,
      '',
      `- Import: \`import { ${contract.exports.slice(0, 4).join(', ')}${contract.exports.length > 4 ? ', …' : ''} } from '${contract.importPath}';\``,
      `- Runtime exports (${contract.exports.length}): ${contract.exports.map((e) => `\`${e}\``).join(', ')}`,
      `- Internal deps: ${contract.directDependencies.length > 0 ? contract.directDependencies.join(', ') : 'none (standalone)'}`,
      contract.providers.length > 0 ? `- Providers: ${contract.providers.join('; ')}` : null,
      contract.stateControl.length > 0 ? `- State control: ${contract.stateControl.join(' | ')}` : null,
      contract.asChildTriggers.length > 0
        ? `- \`asChild\` triggers: ${contract.asChildTriggers.map((t) => `\`<${t} asChild>\``).join(', ')}`
        : null,
      contract.slots.length > 0
        ? `- DOM \`data-slot\` hooks: ${contract.slots.map((s) => `\`${s}\``).join(', ')}`
        : null,
    );

    if (contract.interactionNotes.length > 0) {
      sections.push('', '### Interaction & styling rules');
      for (const note of contract.interactionNotes) {
        sections.push(`- ${note}`);
      }
    }

    if (contract.typeDefinitions.length > 0) {
      sections.push('', '### Public TypeScript props', '```ts', contract.typeDefinitions.join('\n\n'), '```');
    }
  }

  return sections.filter((line): line is string => line !== null).join('\n');
};

const BORDERED_SURFACES = new Set(['Card', 'Dialog', 'Modal', 'Drawer', 'Sheet', 'Popover', 'Resizable']);
const BORDERLESS_CHILDREN = new Set([
  'Accordion',
  'Table',
  'FinancialTable',
  'Chart',
  'Calendar',
  'Item',
  'Empty',
  'CodeBlock',
  'DataList',
]);
const AS_CHILD_PARENTS = new Set([
  'DropdownMenu',
  'Popover',
  'Tooltip',
  'HoverCard',
  'ContextMenu',
  'Collapsible',
]);
const FLOATING_POPUPS = new Set([
  'Select',
  'Combobox',
  'MultiSelect',
  'DatePicker',
  'DateRangePicker',
  'DropdownMenu',
  'Popover',
  'ColorPicker',
]);
const FORM_CONTROLS = new Set([
  'Input',
  'Textarea',
  'InputGroup',
  'InputMask',
  'InputOTP',
  'Select',
  'NativeSelect',
  'Combobox',
  'MultiSelect',
  'Checkbox',
  'CheckboxGroup',
  'RadioGroup',
  'Switch',
  'NumberField',
  'TimePicker',
  'DatePicker',
  'DateRangePicker',
  'PasswordToggleField',
]);
const SWITCHERS = new Set(['Tabs', 'TabNav', 'SegmentedControl', 'ToggleGroup']);

const matchScenario = (scenario?: string, components?: string[]): CompositionScenario | undefined => {
  if (scenario) {
    const q = scenario.trim().toLowerCase();
    const direct = COMPOSITION_SCENARIOS.find(
      (s) => s.id === q || s.title.toLowerCase() === q,
    );
    if (direct) return direct;

    let best: { item: CompositionScenario; score: number } | undefined;
    for (const item of COMPOSITION_SCENARIOS) {
      let score = 0;
      for (const kw of item.keywords) {
        if (q.includes(kw)) score += 2;
      }
      for (const comp of item.components) {
        if (q.includes(comp.toLowerCase())) score += 1;
      }
      if (score > 0 && (!best || score > best.score)) {
        best = { item, score };
      }
    }
    if (best) return best.item;
  }

  if (components && components.length > 0) {
    const normalized = new Set(
      components
        .map((name) => getComponentMeta(name)?.name)
        .filter((name): name is string => Boolean(name)),
    );
    let best: { item: CompositionScenario; overlap: number } | undefined;
    for (const item of COMPOSITION_SCENARIOS) {
      const overlap = item.components.filter((c) => normalized.has(c)).length;
      if (overlap >= 3 && (!best || overlap > best.overlap)) {
        best = { item, overlap };
      }
    }
    return best?.item;
  }

  return undefined;
};

const inferComponentsFromScenario = (scenario: string): ComponentMeta[] => {
  const words = scenario
    .toLowerCase()
    .split(/[^a-z0-9-]+/)
    .filter((w) => w.length >= 3);
  const hits = new Map<string, ComponentMeta>();
  for (const word of words) {
    for (const meta of searchCatalog(word).slice(0, 4)) {
      if (!meta.demoOnly) hits.set(meta.name, meta);
    }
  }
  return [...hits.values()].slice(0, 8);
};

const buildDynamicSnippet = (metas: ComponentMeta[]): string => {
  const imports = metas.map(
    (meta) =>
      `import { ${meta.exports.slice(0, 4).join(', ')} } from '${consumerImportPath(meta.folder)}';`,
  );
  return [
    ...imports,
    '',
    '// Compose using variables.scss tokens; keep child primitives borderless inside Card/Dialog.',
  ].join('\n');
};

export const buildCompositionPlan = (input: {
  components?: string[];
  scenario?: string;
}): string => {
  const requestedRaw = input.components ?? [];
  const matchedScenario = matchScenario(input.scenario, requestedRaw);

  const unknown: string[] = [];
  const demoRejected: string[] = [];
  const selectedMap = new Map<string, ComponentMeta>();

  for (const raw of requestedRaw) {
    const meta = getComponentMeta(raw);
    if (!meta) {
      unknown.push(raw);
    } else if (meta.demoOnly) {
      demoRejected.push(meta.name);
    } else {
      selectedMap.set(meta.name, meta);
    }
  }

  if (matchedScenario) {
    for (const comp of matchedScenario.components) {
      const meta = getComponentMeta(comp);
      if (meta && !meta.demoOnly) selectedMap.set(meta.name, meta);
    }
  } else if (selectedMap.size === 0 && input.scenario) {
    for (const meta of inferComponentsFromScenario(input.scenario)) {
      selectedMap.set(meta.name, meta);
    }
  }

  if (selectedMap.size === 0) {
    const catalogIds = COMPOSITION_SCENARIOS.map((s) => `\`${s.id}\` (${s.title})`).join(', ');
    return [
      '# shacdn Component Composition Planner',
      '',
      'Pass `components` (e.g. `["Card", "Table", "DropdownMenu", "Button"]`) and/or a `scenario`.',
      `Built-in scenarios: ${catalogIds}.`,
      unknown.length > 0 ? `⚠️ Unknown component names: ${unknown.join(', ')}` : '',
      demoRejected.length > 0
        ? `⚠️ Skipped demo-only chrome (do not copy into consumer apps): ${demoRejected.join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  const names = [...selectedMap.keys()];
  const has = (name: string): boolean => selectedMap.has(name);
  const intersection = (group: Set<string>): string[] => names.filter((n) => group.has(n));

  const diagnostics: string[] = [];
  const companions: string[] = [];

  // 1. Demo-only rejection warning
  if (demoRejected.length > 0) {
    diagnostics.push(
      `**Demo-only exclusion**: Dropped \`${demoRejected.join(', ')}\` — these belong to the shacdn showcase only. Use \`ThemeSwitcher\` for theme toggling and your app's own header/i18n.`,
    );
  }

  // 2. Modal stacking check
  const modalLikes = ['Dialog', 'Modal', 'AlertDialog'].filter(has);
  if (modalLikes.length > 1 || (requestedRaw.filter((r) => ['dialog', 'modal', 'alertdialog'].includes(r.toLowerCase())).length > 1)) {
    diagnostics.push(
      '**Anti-pattern — Stacked Modals**: Never open a `Dialog` or `AlertDialog` on top of an already open `Dialog`. Use `Drawer` / `Sheet` for secondary inspection, transition steps inside one `Dialog`, or use inline `HoldToConfirm` for destructive actions.',
    );
  }

  // 3. Trigger polymorphism (asChild)
  const triggerOverlays = intersection(AS_CHILD_PARENTS);
  if (triggerOverlays.length > 0 && (has('Button') || has('Badge'))) {
    diagnostics.push(
      `**Trigger wiring (\`asChild\`)**: When \`Button\` opens ${triggerOverlays.map((n) => `\`${n}\``).join(', ')}, always pass \`asChild\` on the trigger (e.g. \`<${triggerOverlays[0]}Trigger asChild><Button variant="outline">…</Button></${triggerOverlays[0]}Trigger>\`) so you never render nested \`<button>\` elements or lose button variant classes.`,
    );
  } else if (triggerOverlays.length > 0 && !has('Button')) {
    companions.push('Button (recommended trigger child via `asChild`)');
  }

  // 4. Border restraint / No box-in-box
  const outerSurfaces = intersection(BORDERED_SURFACES);
  const innerBorderless = intersection(BORDERLESS_CHILDREN);
  if (outerSurfaces.length > 0 && innerBorderless.length > 0) {
    diagnostics.push(
      `**No Box-in-Box (Border Restraint)**: ${innerBorderless.map((n) => `\`${n}\``).join(', ')} ${innerBorderless.length === 1 ? 'is' : 'are'} borderless by default. Place directly inside ${outerSurfaces.map((n) => `\`${n}\``).join(' / ')} without adding extra \`1px solid $border\` wrappers; separate sub-zones with \`$muted\` fills (\`Item variant="muted"\`) or spacing tokens.`,
    );
  }

  // 5. Floating popups inside modal/drawer layers
  const modalContainers = ['Dialog', 'Modal', 'Drawer', 'Sheet'].filter(has);
  const popups = intersection(FLOATING_POPUPS);
  if (modalContainers.length > 0 && popups.length > 0) {
    diagnostics.push(
      `**Floating inside Modal/Drawer**: ${popups.map((n) => `\`${n}\``).join(', ')} portal via \`FloatingPortal\` with origin-aware \`--floating-transform-origin\`. Pressing \`Escape\` dismisses the open popup first before closing ${modalContainers.map((n) => `\`${n}\``).join('/')}. In Vitest/jsdom tests, call \`useStubbedLayout()\` from \`src/test/layout.ts\`.`,
    );
  }

  // 6. Form controls + validation + Toast interaction
  const controls = intersection(FORM_CONTROLS);
  if (controls.length > 0 && !has('Form') && !has('Field') && !has('Label')) {
    companions.push('Form or Field + Label (required for accessible `htmlFor`/`id` and inline `FormMessage`)');
  }
  if ((controls.length > 0 || has('Form') || has('Field')) && (has('Toast') || has('Sonner'))) {
    diagnostics.push(
      '**Validation vs Toast & Re-render Rule**: Never show field validation errors in `Toast` — bind `aria-invalid={Boolean(error)}` on the control and render `FormMessage` inline. For async submit results, call `const { addToast } = useToastActions()` (not `useToast()`) so the form does not re-render when toasts appear/dismiss.',
    );
  } else if (has('Toast') || has('Sonner')) {
    diagnostics.push(
      '**Re-render optimization (`Toast`)**: Call `useToastActions()` in components that only dispatch notifications; reserve `useToast()` for views that actually read the `toasts` array.',
    );
  }

  // 7. Tooltip warm-handoff
  if (has('Tooltip')) {
    diagnostics.push(
      '**Tooltip warm-handoff**: Wrap your app or toolbar root once in `<TooltipProvider>` — moving between sibling tooltips within `skipDelayDuration` sets `data-instant` (zero delay, no repetitive bounce).',
    );
  }

  // 8. Switcher disambiguation
  const presentSwitchers = intersection(SWITCHERS);
  if (presentSwitchers.length > 0) {
    diagnostics.push(
      '**Switcher Semantics**: `Tabs` = in-page ARIA `tabpanel`s; `TabNav` = URL/route `<a>` links; `SegmentedControl` = single-value mode/view pill with sliding indicator; `ToggleGroup` = formatting or filter toggle buttons.',
    );
  }

  // 9. Dark-mode surface ramp (always included as concise visual contract)
  diagnostics.push(
    '**Dark-mode Elevation & Alpha Trap**: Keep strict surface luminance order `$background` (3.9%) < `$card` (9%) < `$popover` / `$muted` (14.9%) < active pill. `--border` and `--input` already carry alpha in dark mode — write `alpha($border, 50%)`, never `hsl(var(--border) / 0.5)`.',
  );

  const tree = resolveDependencyTree(names.map((n) => selectedMap.get(n)!.folder));
  const providers = getProvidersForComponents(tree);
  const snippet = matchedScenario ? matchedScenario.tsx : buildDynamicSnippet([...selectedMap.values()]);

  return [
    `# shacdn Composition Plan${matchedScenario ? ` — ${matchedScenario.title}` : ''}`,
    matchedScenario ? `\n${matchedScenario.summary}` : null,
    unknown.length > 0 ? `\n⚠️ Ignored unknown components: ${unknown.join(', ')}` : null,
    '',
    '## 1. Selected Objects & Install',
    `- Primary components (${names.length}): ${names.map((n) => `\`${n}\``).join(', ')}`,
    companions.length > 0 ? `- Suggested companions: ${companions.join('; ')}` : null,
    `- Transitive copy order (${tree.length}): ${tree.join(' → ')}`,
    `- Root providers: ${providers.length > 0 ? providers.join('; ') : 'none required'}`,
    '',
    '```bash',
    installCommand(names),
    '```',
    '',
    '## 2. Object Interaction & Anti-Pattern Rules',
    ...diagnostics.map((d) => `- ${d}`),
    '',
    `## 3. Idiomatic TSX Wiring${matchedScenario ? ` (\`${matchedScenario.id}\`)` : ''}`,
    '```tsx',
    snippet,
    '```',
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
};
