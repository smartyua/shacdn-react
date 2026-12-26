import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Profiler, useRef, type ReactElement } from 'react';
import { act, fireEvent, render, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { useStubbedLayout } from '../test/layout';
import * as UI from './index';

const COMPONENTS_DIR = import.meta.dirname;

const ALL_COMPONENT_FOLDERS = readdirSync(COMPONENTS_DIR)
  .filter((entry) => statSync(join(COMPONENTS_DIR, entry)).isDirectory())
  .sort();

type ListenerKey = {
  type: string;
  listener: EventListenerOrEventListenerObject;
  capture: boolean;
};

const normalizeCapture = (options?: boolean | AddEventListenerOptions): boolean =>
  typeof options === 'boolean' ? options : Boolean(options?.capture);

interface ResourceHarness {
  assertClean: (label: string, testContainer?: HTMLElement) => void;
  restore: () => void;
}

const createResourceHarness = (): ResourceHarness => {
  const winListeners: ListenerKey[] = [];
  const docListeners: ListenerKey[] = [];
  const activeTimeouts = new Set<number>();
  const activeIntervals = new Set<number>();
  const activeRafs = new Set<number>();
  const activeResizeObservers = new Set<{ targets: Set<Element> }>();
  const activeIntersectionObservers = new Set<{ targets: Set<Element> }>();
  const activeMutationObservers = new Set<{ active: boolean }>();
  const consoleErrors: string[] = [];

  const origWinAdd = window.addEventListener.bind(window);
  const origWinRemove = window.removeEventListener.bind(window);
  const origDocAdd = document.addEventListener.bind(document);
  const origDocRemove = document.removeEventListener.bind(document);
  const origSetTimeout = window.setTimeout.bind(window);
  const origClearTimeout = window.clearTimeout.bind(window);
  const origSetInterval = window.setInterval.bind(window);
  const origClearInterval = window.clearInterval.bind(window);
  const origRaf = window.requestAnimationFrame?.bind(window);
  const origCaf = window.cancelAnimationFrame?.bind(window);
  const OrigResizeObserver = globalThis.ResizeObserver;
  const OrigIntersectionObserver = globalThis.IntersectionObserver;
  const OrigMutationObserver = globalThis.MutationObserver;
  const origConsoleError = console.error;
  const initialBodyChildren = new Set(Array.from(document.body.children));
  const initialBodyOverflow = document.body.style.overflow;

  window.addEventListener = ((
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ) => {
    if (listener) {
      winListeners.push({ type, listener, capture: normalizeCapture(options) });
    }
    origWinAdd(type, listener as EventListener, options);
  }) as typeof window.addEventListener;

  window.removeEventListener = ((
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ) => {
    if (listener) {
      const cap = normalizeCapture(options);
      const idx = winListeners.findIndex(
        (item) => item.type === type && item.listener === listener && item.capture === cap,
      );
      if (idx !== -1) winListeners.splice(idx, 1);
    }
    origWinRemove(type, listener as EventListener, options);
  }) as typeof window.removeEventListener;

  document.addEventListener = ((
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ) => {
    if (listener) {
      docListeners.push({ type, listener, capture: normalizeCapture(options) });
    }
    origDocAdd(type, listener as EventListener, options);
  }) as typeof document.addEventListener;

  document.removeEventListener = ((
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ) => {
    if (listener) {
      const cap = normalizeCapture(options);
      const idx = docListeners.findIndex(
        (item) => item.type === type && item.listener === listener && item.capture === cap,
      );
      if (idx !== -1) docListeners.splice(idx, 1);
    }
    origDocRemove(type, listener as EventListener, options);
  }) as typeof document.removeEventListener;

  window.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
    const id = origSetTimeout(
      (...cbArgs: unknown[]) => {
        activeTimeouts.delete(id);
        if (typeof handler === 'function') {
          (handler as (...a: unknown[]) => void)(...cbArgs);
        }
      },
      timeout,
      ...args,
    );
    activeTimeouts.add(id);
    return id;
  }) as typeof window.setTimeout;

  window.clearTimeout = ((id?: number) => {
    if (id !== undefined) activeTimeouts.delete(id);
    origClearTimeout(id);
  }) as typeof window.clearTimeout;

  window.setInterval = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
    const id = origSetInterval(handler, timeout, ...args);
    activeIntervals.add(id);
    return id;
  }) as typeof window.setInterval;

  window.clearInterval = ((id?: number) => {
    if (id !== undefined) activeIntervals.delete(id);
    origClearInterval(id);
  }) as typeof window.clearInterval;

  if (origRaf && origCaf) {
    window.requestAnimationFrame = ((cb: FrameRequestCallback): number => {
      const id = origRaf((time) => {
        activeRafs.delete(id);
        cb(time);
      });
      activeRafs.add(id);
      return id;
    }) as typeof window.requestAnimationFrame;

    window.cancelAnimationFrame = ((id: number): void => {
      activeRafs.delete(id);
      origCaf(id);
    }) as typeof window.cancelAnimationFrame;
  }

  class TrackedResizeObserver {
    private record = { targets: new Set<Element>() };
    private inner: ResizeObserver | null;

    constructor(cb: ResizeObserverCallback) {
      this.inner = OrigResizeObserver ? new OrigResizeObserver(cb) : null;
    }
    observe(target: Element, options?: ResizeObserverOptions): void {
      this.record.targets.add(target);
      activeResizeObservers.add(this.record);
      this.inner?.observe(target, options);
    }
    unobserve(target: Element): void {
      this.record.targets.delete(target);
      if (this.record.targets.size === 0) activeResizeObservers.delete(this.record);
      this.inner?.unobserve(target);
    }
    disconnect(): void {
      this.record.targets.clear();
      activeResizeObservers.delete(this.record);
      this.inner?.disconnect();
    }
  }
  globalThis.ResizeObserver = TrackedResizeObserver as unknown as typeof ResizeObserver;

  class TrackedIntersectionObserver {
    private record = { targets: new Set<Element>() };
    private inner: IntersectionObserver | null;
    readonly root: Element | Document | null = null;
    readonly rootMargin: string = '0px';
    readonly thresholds: ReadonlyArray<number> = [0];

    constructor(cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
      this.inner = OrigIntersectionObserver ? new OrigIntersectionObserver(cb, options) : null;
    }
    observe(target: Element): void {
      this.record.targets.add(target);
      activeIntersectionObservers.add(this.record);
      this.inner?.observe(target);
    }
    unobserve(target: Element): void {
      this.record.targets.delete(target);
      if (this.record.targets.size === 0) activeIntersectionObservers.delete(this.record);
      this.inner?.unobserve(target);
    }
    disconnect(): void {
      this.record.targets.clear();
      activeIntersectionObservers.delete(this.record);
      this.inner?.disconnect();
    }
    takeRecords(): IntersectionObserverEntry[] {
      return this.inner?.takeRecords() ?? [];
    }
  }
  globalThis.IntersectionObserver =
    TrackedIntersectionObserver as unknown as typeof IntersectionObserver;

  class TrackedMutationObserver {
    private record = { active: false };
    private inner: MutationObserver;

    constructor(cb: MutationCallback) {
      this.inner = new OrigMutationObserver(cb);
    }
    observe(target: Node, options?: MutationObserverInit): void {
      this.record.active = true;
      activeMutationObservers.add(this.record);
      this.inner.observe(target, options);
    }
    disconnect(): void {
      this.record.active = false;
      activeMutationObservers.delete(this.record);
      this.inner.disconnect();
    }
    takeRecords(): MutationRecord[] {
      return this.inner.takeRecords();
    }
  }
  globalThis.MutationObserver = TrackedMutationObserver as unknown as typeof MutationObserver;

  console.error = (...args: unknown[]) => {
    consoleErrors.push(args.map(String).join(' '));
  };

  const restore = (): void => {
    for (const id of activeTimeouts) origClearTimeout(id);
    for (const id of activeIntervals) origClearInterval(id);
    if (origCaf) {
      for (const id of activeRafs) origCaf(id);
    }
    for (const item of winListeners) {
      origWinRemove(item.type, item.listener as EventListener, item.capture);
    }
    for (const item of docListeners) {
      origDocRemove(item.type, item.listener as EventListener, item.capture);
    }
    window.addEventListener = origWinAdd;
    window.removeEventListener = origWinRemove;
    document.addEventListener = origDocAdd;
    document.removeEventListener = origDocRemove;
    window.setTimeout = origSetTimeout;
    window.clearTimeout = origClearTimeout;
    window.setInterval = origSetInterval;
    window.clearInterval = origClearInterval;
    if (origRaf && origCaf) {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCaf;
    }
    globalThis.ResizeObserver = OrigResizeObserver;
    globalThis.IntersectionObserver = OrigIntersectionObserver;
    globalThis.MutationObserver = OrigMutationObserver;
    console.error = origConsoleError;
    document.body.style.overflow = initialBodyOverflow;
  };

  const assertClean = (label: string, testContainer?: HTMLElement): void => {
    const leakedWin = winListeners.map((l) => `${l.type}(capture=${l.capture})`);
    const leakedDoc = docListeners
      // React 19 attaches its own delegated event listeners on container/document once;
      // filter out internal React delegation if any, though container is separate from document
      .filter((l) => !['selectionchange'].includes(l.type))
      .map((l) => `${l.type}(capture=${l.capture})`);
    const orphanedNodes = Array.from(document.body.children).filter(
      (el) => !initialBodyChildren.has(el) && el !== testContainer,
    );

    expect(
      {
        component: label,
        leakedWinListeners: leakedWin,
        leakedDocListeners: leakedDoc,
        activeIntervals: activeIntervals.size,
        activeTimeouts: activeTimeouts.size,
        activeRafs: activeRafs.size,
        activeResizeObservers: activeResizeObservers.size,
        activeIntersectionObservers: activeIntersectionObservers.size,
        activeMutationObservers: activeMutationObservers.size,
        orphanedBodyNodes: orphanedNodes.map((n) => n.tagName + (n.className ? `.${n.className}` : '')),
        bodyOverflow: document.body.style.overflow,
        consoleErrors,
      },
      `Resource leak or React error detected in ${label}`,
    ).toEqual({
      component: label,
      leakedWinListeners: [],
      leakedDocListeners: [],
      activeIntervals: 0,
      activeTimeouts: 0,
      activeRafs: 0,
      activeResizeObservers: 0,
      activeIntersectionObservers: 0,
      activeMutationObservers: 0,
      orphanedBodyNodes: [],
      bodyOverflow: initialBodyOverflow,
      consoleErrors: [],
    });
  };

  return { assertClean, restore };
};

const FloatingProbe = () => {
  const anchorRef = useRef<HTMLElement | null>(document.body);
  const floatingRef = useRef<HTMLDivElement | null>(null);
  const { style, floatingProps } = UI.useFloatingPosition({
    anchorRef,
    floatingRef,
    open: true,
  });
  return (
    <UI.FloatingPortal>
      <div ref={floatingRef} style={style} {...floatingProps}>
        Floating probe
      </div>
    </UI.FloatingPortal>
  );
};

const ToastDispatchProbe = () => {
  const { addToast } = UI.useToastActions();
  return (
    <UI.Button onClick={() => addToast({ title: 'Hello', duration: 2000 })}>
      Trigger toast
    </UI.Button>
  );
};

/** Complete 1:1 map covering every single folder in `src/components/`. */
const COMPONENT_FIXTURES: Record<string, () => ReactElement> = {
  Accordion: () => (
    <UI.Accordion type="single" defaultValue="a" collapsible>
      <UI.AccordionItem value="a">
        <UI.AccordionTrigger>Item A</UI.AccordionTrigger>
        <UI.AccordionContent>Body A</UI.AccordionContent>
      </UI.AccordionItem>
    </UI.Accordion>
  ),
  ActivityHeatmap: () => (
    <UI.ActivityHeatmap data={[{ date: '2026-01-01', count: 3 }]} weeks={4} endDate={new Date(2026, 0, 10)} />
  ),
  Alert: () => (
    <UI.Alert>
      <UI.AlertTitle>Heads up</UI.AlertTitle>
      <UI.AlertDescription>Details</UI.AlertDescription>
    </UI.Alert>
  ),
  AlertDialog: () => (
    <UI.AlertDialog defaultOpen>
      <UI.AlertDialogContent>
        <UI.AlertDialogHeader>
          <UI.AlertDialogTitle>Delete?</UI.AlertDialogTitle>
          <UI.AlertDialogDescription>Irreversible.</UI.AlertDialogDescription>
        </UI.AlertDialogHeader>
        <UI.AlertDialogFooter>
          <UI.AlertDialogCancel>Cancel</UI.AlertDialogCancel>
          <UI.AlertDialogAction>Delete</UI.AlertDialogAction>
        </UI.AlertDialogFooter>
      </UI.AlertDialogContent>
    </UI.AlertDialog>
  ),
  AnimatedList: () => (
    <UI.AnimatedList>
      <span>First</span>
      <span>Second</span>
    </UI.AnimatedList>
  ),
  AnimatedText: () => (
    <div>
      <UI.AnimatedText text="Typewriter probe" variant="typewriter" duration={0.8} />
      <UI.AnimatedText text="" variant="rotate" words={['One', 'Two']} duration={0.8} />
      <UI.AnimatedText text="Scramble" variant="scramble" duration={0.8} />
    </div>
  ),
  AspectRatio: () => (
    <UI.AspectRatio ratio={16 / 9}>
      <div>16:9</div>
    </UI.AspectRatio>
  ),
  Attachment: () => (
    <UI.AttachmentGroup>
      <UI.Attachment>
        <UI.AttachmentContent>
          <UI.AttachmentTitle>report.pdf</UI.AttachmentTitle>
          <UI.AttachmentDescription>120 KB</UI.AttachmentDescription>
        </UI.AttachmentContent>
      </UI.Attachment>
    </UI.AttachmentGroup>
  ),
  Aurora: () => <UI.Aurora>Ambient</UI.Aurora>,
  Avatar: () => (
    <UI.AvatarGroup>
      <UI.Avatar>
        <UI.AvatarImage src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="User" />
        <UI.AvatarFallback>AB</UI.AvatarFallback>
      </UI.Avatar>
    </UI.AvatarGroup>
  ),
  Badge: () => <UI.Badge>Ready</UI.Badge>,
  Banner: () => (
    <UI.Banner dismissible>
      <UI.BannerTitle>Notice</UI.BannerTitle>
    </UI.Banner>
  ),
  Bento: () => (
    <UI.Bento>
      <UI.BentoItem>Tile</UI.BentoItem>
    </UI.Bento>
  ),
  BorderBeam: () => (
    <UI.BorderBeam>
      <div>Frame</div>
    </UI.BorderBeam>
  ),
  Breadcrumb: () => (
    <UI.Breadcrumb>
      <UI.BreadcrumbList>
        <UI.BreadcrumbItem>
          <UI.BreadcrumbLink href="#home">Home</UI.BreadcrumbLink>
        </UI.BreadcrumbItem>
        <UI.BreadcrumbSeparator />
        <UI.BreadcrumbItem>
          <UI.BreadcrumbPage>Current</UI.BreadcrumbPage>
        </UI.BreadcrumbItem>
      </UI.BreadcrumbList>
    </UI.Breadcrumb>
  ),
  Bubble: () => (
    <UI.BubbleGroup>
      <UI.Bubble>
        <UI.BubbleContent>Hello</UI.BubbleContent>
      </UI.Bubble>
    </UI.BubbleGroup>
  ),
  Button: () => <UI.Button>Click</UI.Button>,
  ButtonGroup: () => (
    <UI.ButtonGroup>
      <UI.Button variant="outline">A</UI.Button>
      <UI.Button variant="outline">B</UI.Button>
    </UI.ButtonGroup>
  ),
  Calendar: () => <UI.Calendar mode="single" selected={new Date(2026, 4, 10)} />,
  Callout: () => (
    <UI.Callout>
      <UI.CalloutTitle>Note</UI.CalloutTitle>
      <UI.CalloutDescription>Info</UI.CalloutDescription>
    </UI.Callout>
  ),
  Card: () => (
    <UI.Card>
      <UI.CardHeader>
        <UI.CardTitle>Card</UI.CardTitle>
        <UI.CardDescription>Desc</UI.CardDescription>
      </UI.CardHeader>
      <UI.CardContent>Body</UI.CardContent>
    </UI.Card>
  ),
  Carousel: () => (
    <UI.Carousel>
      <UI.CarouselViewport>
        <UI.CarouselContent>
          <UI.CarouselItem>Slide 1</UI.CarouselItem>
          <UI.CarouselItem>Slide 2</UI.CarouselItem>
        </UI.CarouselContent>
      </UI.CarouselViewport>
      <UI.CarouselPrevious />
      <UI.CarouselNext />
      <UI.CarouselDots />
    </UI.Carousel>
  ),
  Chart: () => (
    <UI.ChartContainer title="Series A">
      <UI.BarChart data={[{ label: 'Jan', value: 12 }]} />
    </UI.ChartContainer>
  ),
  Checkbox: () => <UI.Checkbox aria-label="Agree" defaultChecked />,
  CheckboxCards: () => (
    <UI.CheckboxCards defaultValue={['a']} aria-label="Addons">
      <UI.CheckboxCardsItem value="a">Addon A</UI.CheckboxCardsItem>
    </UI.CheckboxCards>
  ),
  CheckboxGroup: () => (
    <UI.CheckboxGroup defaultValue={['a']} aria-label="Choices">
      <UI.CheckboxGroupItem value="a">Choice A</UI.CheckboxGroupItem>
    </UI.CheckboxGroup>
  ),
  Chip: () => <UI.Chip onRemove={() => undefined}>Tag</UI.Chip>,
  CodeBlock: () => <UI.CodeBlock code="const x = 1;" language="ts" />,
  Collapsible: () => (
    <UI.Collapsible defaultOpen>
      <UI.CollapsibleTrigger>Toggle</UI.CollapsibleTrigger>
      <UI.CollapsibleContent>Content</UI.CollapsibleContent>
    </UI.Collapsible>
  ),
  ColorPicker: () => <UI.ColorPicker defaultValue="#3b82f6" aria-label="Accent" />,
  ComboButton: () => (
    <UI.ComboButton>
      <UI.ComboButtonAction>Save</UI.ComboButtonAction>
      <UI.ComboButtonMenu>
        <UI.DropdownMenuItem>Save as</UI.DropdownMenuItem>
      </UI.ComboButtonMenu>
    </UI.ComboButton>
  ),
  Combobox: () => (
    <UI.Combobox items={['a', 'b']} defaultValue="a">
      <UI.ComboboxInput aria-label="Framework" placeholder="Pick" />
      <UI.ComboboxContent>
        <UI.ComboboxList>
          <UI.ComboboxItem value="a">React</UI.ComboboxItem>
          <UI.ComboboxItem value="b">Vite</UI.ComboboxItem>
        </UI.ComboboxList>
      </UI.ComboboxContent>
    </UI.Combobox>
  ),
  Command: () => (
    <UI.CommandDialog open onOpenChange={() => undefined}>
      <UI.Command>
        <UI.CommandInput placeholder="Type command" />
        <UI.CommandList>
          <UI.CommandEmpty>Empty</UI.CommandEmpty>
          <UI.CommandGroup heading="Actions">
            <UI.CommandItem value="open">Open</UI.CommandItem>
          </UI.CommandGroup>
        </UI.CommandList>
      </UI.Command>
    </UI.CommandDialog>
  ),
  ContextMenu: () => (
    <UI.ContextMenu>
      <UI.ContextMenuTrigger>Right click</UI.ContextMenuTrigger>
      <UI.ContextMenuContent>
        <UI.ContextMenuItem>Copy</UI.ContextMenuItem>
      </UI.ContextMenuContent>
    </UI.ContextMenu>
  ),
  CopyButton: () => <UI.CopyButton value="hello" label="Copy" />,
  Countdown: () => <UI.Countdown target={Date.now() + 60_000} />,
  DataList: () => (
    <UI.DataList>
      <UI.DataListItem>
        <UI.DataListLabel>Status</UI.DataListLabel>
        <UI.DataListValue>Live</UI.DataListValue>
      </UI.DataListItem>
    </UI.DataList>
  ),
  DatePicker: () => <UI.DatePicker value={new Date(2026, 3, 15)} onValueChange={() => undefined} />,
  DateRangePicker: () => (
    <UI.DateRangePicker
      value={{ from: new Date(2026, 3, 10), to: new Date(2026, 3, 15) }}
      onValueChange={() => undefined}
    />
  ),
  Dialog: () => (
    <UI.Dialog defaultOpen>
      <UI.DialogContent>
        <UI.DialogHeader>
          <UI.DialogTitle>Modal</UI.DialogTitle>
          <UI.DialogDescription>Details</UI.DialogDescription>
        </UI.DialogHeader>
      </UI.DialogContent>
    </UI.Dialog>
  ),
  Direction: () => (
    <UI.DirectionProvider dir="rtl">
      <div>RTL</div>
    </UI.DirectionProvider>
  ),
  Dock: () => (
    <UI.Dock>
      <UI.DockItem label="Home">H</UI.DockItem>
    </UI.Dock>
  ),
  DotField: () => <UI.DotField>Grid</UI.DotField>,
  Drawer: () => (
    <UI.Drawer defaultOpen>
      <UI.DrawerContent>
        <UI.DrawerHeader>
          <UI.DrawerTitle>Drawer</UI.DrawerTitle>
          <UI.DrawerDescription>Side</UI.DrawerDescription>
        </UI.DrawerHeader>
      </UI.DrawerContent>
    </UI.Drawer>
  ),
  DropdownMenu: () => (
    <UI.DropdownMenu defaultOpen>
      <UI.DropdownMenuTrigger asChild>
        <UI.Button variant="outline">Open</UI.Button>
      </UI.DropdownMenuTrigger>
      <UI.DropdownMenuContent>
        <UI.DropdownMenuItem>Edit</UI.DropdownMenuItem>
      </UI.DropdownMenuContent>
    </UI.DropdownMenu>
  ),
  Empty: () => (
    <UI.Empty>
      <UI.EmptyHeader>
        <UI.EmptyTitle>Nothing</UI.EmptyTitle>
        <UI.EmptyDescription>Create one</UI.EmptyDescription>
      </UI.EmptyHeader>
    </UI.Empty>
  ),
  ExpandableText: () => (
    <UI.ExpandableText lines={2}>
      <p>Long text content for expandable clamp observer validation.</p>
    </UI.ExpandableText>
  ),
  Field: () => (
    <UI.Field>
      <UI.FieldLabel htmlFor="f-in">Field</UI.FieldLabel>
      <UI.Input id="f-in" />
      <UI.FieldDescription>Hint</UI.FieldDescription>
    </UI.Field>
  ),
  FileUpload: () => <UI.FileUpload accept="image/*" multiple />,
  FinancialTable: () => (
    <UI.FinancialTable
      caption="Cashflow"
      columns={[
        { id: 'base', label: 'Base' },
        { id: 'plan', label: 'Plan' },
      ]}
      activeColumnId="plan"
      rows={[{ id: 'r1', label: 'Revenue', cells: { base: 100, plan: 120 } }]}
    />
  ),
  Floating: () => <FloatingProbe />,
  FluidOrb: () => <UI.FluidOrb state="speaking" label="Live" />,
  Form: () => (
    <UI.Form>
      <UI.FormField>
        <UI.FormLabel htmlFor="em">Email</UI.FormLabel>
        <UI.Input id="em" />
        <UI.FormMessage>Required</UI.FormMessage>
      </UI.FormField>
    </UI.Form>
  ),
  Gauge: () => <UI.Gauge value={64} label="Load" />,
  GlowCard: () => <UI.GlowCard>Spotlight</UI.GlowCard>,
  HoldToConfirm: () => <UI.HoldToConfirm onConfirm={() => undefined}>Hold</UI.HoldToConfirm>,
  HoverCard: () => (
    <UI.HoverCard defaultOpen>
      <UI.HoverCardTrigger>@user</UI.HoverCardTrigger>
      <UI.HoverCardContent>Profile preview</UI.HoverCardContent>
    </UI.HoverCard>
  ),
  ImageCompare: () => (
    <UI.ImageCompare beforeSrc="a.png" afterSrc="b.png" beforeAlt="Before" afterAlt="After" />
  ),
  InlineEdit: () => <UI.InlineEdit aria-label="Title" defaultValue="Untitled" />,
  Input: () => <UI.Input aria-label="Text" defaultValue="abc" />,
  InputGroup: () => (
    <UI.InputGroup>
      <UI.InputGroupAddon>https://</UI.InputGroupAddon>
      <UI.Input aria-label="Domain" />
    </UI.InputGroup>
  ),
  InputMask: () => <UI.InputMask aria-label="Phone" mask="(###) ###-####" defaultValue="4155550132" />,
  InputOTP: () => <UI.InputOTP length={4} defaultValue="12" />,
  Item: () => (
    <UI.Item>
      <UI.ItemContent>
        <UI.ItemTitle>Row</UI.ItemTitle>
        <UI.ItemDescription>Meta</UI.ItemDescription>
      </UI.ItemContent>
    </UI.Item>
  ),
  JsonViewer: () => <UI.JsonViewer data={{ a: 1, nested: { b: [1, 2, 3] } }} />,
  Kbd: () => (
    <UI.KbdGroup>
      <UI.Kbd>⌘</UI.Kbd>
      <UI.Kbd>K</UI.Kbd>
    </UI.KbdGroup>
  ),
  Label: () => <UI.Label htmlFor="id">Name</UI.Label>,
  Lightbox: () => (
    <UI.Lightbox defaultOpen>
      <UI.LightboxTrigger asChild>
        <UI.Button>Open</UI.Button>
      </UI.LightboxTrigger>
      <UI.LightboxContent>
        <UI.LightboxClose aria-label="Close" />
        <div>Media</div>
      </UI.LightboxContent>
    </UI.Lightbox>
  ),
  Locale: () => (
    <UI.LocaleProvider defaultLocale="en">
      <UI.LocaleSwitcher />
    </UI.LocaleProvider>
  ),
  Marker: () => (
    <UI.Marker>
      <UI.MarkerContent>Today</UI.MarkerContent>
    </UI.Marker>
  ),
  Marquee: () => (
    <UI.Marquee>
      <UI.MarqueeContent>
        <span>Item 1</span>
      </UI.MarqueeContent>
    </UI.Marquee>
  ),
  Masonry: () => (
    <UI.Masonry columns={2}>
      <UI.MasonryItem>
        <div>A</div>
      </UI.MasonryItem>
    </UI.Masonry>
  ),
  MentionTextarea: () => (
    <UI.MentionTextarea
      aria-label="Composer"
      defaultValue="Hello @al"
      users={[{ id: '1', handle: 'alice', label: 'Alice' }]}
      commands={[{ id: 'fix', name: 'fix' }]}
    />
  ),
  Menubar: () => (
    <UI.Menubar>
      <UI.MenubarMenu menuId="file">
        <UI.MenubarTrigger menuId="file">File</UI.MenubarTrigger>
        <UI.MenubarContent menuId="file">
          <UI.MenubarItem>New</UI.MenubarItem>
        </UI.MenubarContent>
      </UI.MenubarMenu>
    </UI.Menubar>
  ),
  Message: () => (
    <UI.MessageGroup>
      <UI.Message>
        <UI.MessageContent>Text</UI.MessageContent>
      </UI.Message>
    </UI.MessageGroup>
  ),
  MessageScroller: () => (
    <UI.MessageScrollerProvider>
      <UI.MessageScroller>
        <UI.MessageScrollerViewport>
          <UI.MessageScrollerContent>
            <UI.MessageScrollerItem>Msg 1</UI.MessageScrollerItem>
          </UI.MessageScrollerContent>
        </UI.MessageScrollerViewport>
        <UI.MessageScrollerButton />
      </UI.MessageScroller>
    </UI.MessageScrollerProvider>
  ),
  MetricCard: () => <UI.MetricCard label="MRR" value="$10k" delta={5} trend={[1, 2, 3]} />,
  Modal: () => (
    <UI.Modal defaultOpen>
      <UI.ModalContent>
        <UI.ModalHeader>
          <UI.ModalTitle>Modal Alias</UI.ModalTitle>
          <UI.ModalDescription>Body</UI.ModalDescription>
        </UI.ModalHeader>
      </UI.ModalContent>
    </UI.Modal>
  ),
  MotionPause: () => <UI.MotionPauseButton paused={false} onToggle={() => undefined} />,
  MultiSelect: () => (
    <UI.MultiSelect
      options={[
        { value: 'a', label: 'Alpha' },
        { value: 'b', label: 'Beta' },
      ]}
      defaultValue={['a']}
    />
  ),
  NativeSelect: () => (
    <UI.NativeSelect aria-label="Plan">
      <option value="free">Free</option>
    </UI.NativeSelect>
  ),
  NavigationMenu: () => (
    <UI.NavigationMenu>
      <UI.NavigationMenuList>
        <UI.NavigationMenuItem>
          <UI.NavigationMenuTrigger menuId="docs">Docs</UI.NavigationMenuTrigger>
          <UI.NavigationMenuContent menuId="docs">
            <UI.NavigationMenuContentLink href="#intro">Intro</UI.NavigationMenuContentLink>
          </UI.NavigationMenuContent>
        </UI.NavigationMenuItem>
      </UI.NavigationMenuList>
    </UI.NavigationMenu>
  ),
  NumberField: () => <UI.NumberField aria-label="Qty" defaultValue={2} min={0} max={10} />,
  NumberTicker: () => <UI.NumberTicker value={420} duration={0.4} />,
  OrbitingCircles: () => (
    <UI.OrbitingCircles size={120}>
      <UI.OrbitingCirclesItem radius={40}>*</UI.OrbitingCirclesItem>
    </UI.OrbitingCircles>
  ),
  Pagination: () => (
    <UI.Pagination>
      <UI.PaginationList>
        <UI.PaginationItem>
          <UI.PaginationLink href="#1" isActive>
            1
          </UI.PaginationLink>
        </UI.PaginationItem>
      </UI.PaginationList>
    </UI.Pagination>
  ),
  PasswordStrength: () => <UI.PasswordStrength value="StrongPass123!" />,
  PasswordToggleField: () => (
    <UI.PasswordToggleField>
      <UI.PasswordToggleFieldInput aria-label="Secret" defaultValue="hunter2" />
      <UI.PasswordToggleFieldToggle>
        <UI.PasswordToggleFieldIcon visible="Hide" hidden="Show" />
      </UI.PasswordToggleFieldToggle>
    </UI.PasswordToggleField>
  ),
  Popover: () => (
    <UI.Popover defaultOpen>
      <UI.PopoverTrigger asChild>
        <UI.Button variant="outline">Info</UI.Button>
      </UI.PopoverTrigger>
      <UI.PopoverContent>Details</UI.PopoverContent>
    </UI.Popover>
  ),
  Progress: () => <UI.Progress value={50} aria-label="Loading" />,
  ProgressRing: () => <UI.ProgressRing value={50} aria-label="50%" />,
  Questionnaire: () => (
    <UI.Questionnaire
      questions={[
        {
          id: 'q1',
          prompt: 'Pick one',
          options: [{ value: 'a', label: 'A' }],
        },
      ]}
    />
  ),
  RadioCards: () => (
    <UI.RadioCards defaultValue="pro" aria-label="Tier">
      <UI.RadioCardsItem value="pro">Pro</UI.RadioCardsItem>
    </UI.RadioCards>
  ),
  RadioGroup: () => (
    <UI.RadioGroup defaultValue="a" aria-label="Option">
      <UI.RadioGroupItem value="a" id="rg-a" aria-label="Option A" />
    </UI.RadioGroup>
  ),
  Rating: () => <UI.Rating defaultValue={4} allowHalf />,
  Resizable: () => (
    <UI.ResizablePanelGroup orientation="horizontal">
      <UI.ResizablePanel defaultSize={50}>Left</UI.ResizablePanel>
      <UI.ResizableHandle />
      <UI.ResizablePanel defaultSize={50}>Right</UI.ResizablePanel>
    </UI.ResizablePanelGroup>
  ),
  ScheduleCalendar: () => (
    <UI.ScheduleCalendar
      defaultDate="2026-11-10"
      events={[{ id: '1', title: 'Standup', date: '2026-11-10', start: 540, end: 570 }]}
    />
  ),
  ScrollArea: () => (
    <UI.ScrollArea style={{ height: 80 }}>
      <div>Scrollable body</div>
    </UI.ScrollArea>
  ),
  ScrollProgress: () => <UI.ScrollProgress />,
  Scrollspy: () => (
    <div>
      <UI.Scrollspy aria-label="TOC">
        <UI.ScrollspyLink href="#sec-a">Section A</UI.ScrollspyLink>
      </UI.Scrollspy>
      <div id="sec-a">Content</div>
    </div>
  ),
  SegmentedControl: () => (
    <UI.SegmentedControl
      aria-label="Mode"
      defaultValue="day"
      options={[
        { value: 'day', label: 'Day' },
        { value: 'week', label: 'Week' },
      ]}
    />
  ),
  Select: () => (
    <UI.Select defaultValue="apple">
      <UI.SelectTrigger aria-label="Fruit">
        <UI.SelectValue />
      </UI.SelectTrigger>
      <UI.SelectContent>
        <UI.SelectItem value="apple">Apple</UI.SelectItem>
        <UI.SelectItem value="pear">Pear</UI.SelectItem>
      </UI.SelectContent>
    </UI.Select>
  ),
  Separator: () => <UI.Separator />,
  Sheet: () => (
    <UI.Sheet defaultOpen>
      <UI.SheetContent>
        <UI.SheetHeader>
          <UI.SheetTitle>Sheet</UI.SheetTitle>
          <UI.SheetDescription>Panel</UI.SheetDescription>
        </UI.SheetHeader>
      </UI.SheetContent>
    </UI.Sheet>
  ),
  ShineBorder: () => (
    <UI.ShineBorder>
      <div>Glow</div>
    </UI.ShineBorder>
  ),
  Sidebar: () => (
    <UI.SidebarProvider>
      <UI.Sidebar>
        <UI.SidebarContent>
          <UI.SidebarMenu>
            <UI.SidebarMenuItem>
              <UI.SidebarMenuButton>Dashboard</UI.SidebarMenuButton>
            </UI.SidebarMenuItem>
          </UI.SidebarMenu>
        </UI.SidebarContent>
      </UI.Sidebar>
      <UI.SidebarInset>
        <UI.SidebarTrigger />
      </UI.SidebarInset>
    </UI.SidebarProvider>
  ),
  SiteHeader: () => (
    <MemoryRouter>
      <UI.LocaleProvider defaultLocale="en">
        <UI.SiteHeader />
      </UI.LocaleProvider>
    </MemoryRouter>
  ),
  Skeleton: () => <UI.Skeleton style={{ width: 80, height: 16 }} />,
  Slider: () => <UI.Slider defaultValue={40} aria-label="Volume" />,
  Sonner: () => (
    <UI.SonnerToaster>
      <div>Sonner host</div>
    </UI.SonnerToaster>
  ),
  Sortable: () => (
    <UI.Sortable value={['a', 'b']} onValueChange={() => undefined} aria-label="Steps">
      <UI.SortableItem id="a">A</UI.SortableItem>
      <UI.SortableItem id="b">B</UI.SortableItem>
    </UI.Sortable>
  ),
  Spinner: () => <UI.Spinner aria-label="Busy" />,
  SpinningText: () => <UI.SpinningText text="round and round · " />,
  Stepper: () => <UI.Stepper defaultValue={2} min={0} max={5} aria-label="Count" />,
  Steps: () => (
    <UI.Steps defaultValue="s1" aria-label="Flow">
      <UI.StepsItem value="s1" title="One" />
      <UI.StepsItem value="s2" title="Two" />
    </UI.Steps>
  ),
  Switch: () => <UI.Switch aria-label="Power" defaultChecked />,
  TabNav: () => (
    <UI.TabNav aria-label="Sections">
      <UI.TabNavLink href="#one" active>
        One
      </UI.TabNavLink>
      <UI.TabNavLink href="#two">Two</UI.TabNavLink>
    </UI.TabNav>
  ),
  Table: () => (
    <UI.Table>
      <UI.TableHeader>
        <UI.TableRow>
          <UI.TableHead>Col</UI.TableHead>
        </UI.TableRow>
      </UI.TableHeader>
      <UI.TableBody>
        <UI.TableRow>
          <UI.TableCell>Cell</UI.TableCell>
        </UI.TableRow>
      </UI.TableBody>
    </UI.Table>
  ),
  Tabs: () => (
    <UI.Tabs defaultValue="t1">
      <UI.TabsList>
        <UI.TabsTrigger value="t1">Tab 1</UI.TabsTrigger>
        <UI.TabsTrigger value="t2">Tab 2</UI.TabsTrigger>
      </UI.TabsList>
      <UI.TabsContent value="t1">Panel 1</UI.TabsContent>
      <UI.TabsContent value="t2">Panel 2</UI.TabsContent>
    </UI.Tabs>
  ),
  TextShimmer: () => <UI.TextShimmer>Thinking…</UI.TextShimmer>,
  Textarea: () => <UI.Textarea aria-label="Notes" defaultValue="Line" />,
  ThemeSwitcher: () => <UI.ThemeSwitcher />,
  ThinkingLoader: () => <UI.ThinkingLoader phases={['Reading', 'Synthesizing']} />,
  TimePicker: () => <UI.TimePicker aria-label="Start" defaultValue="10:15" />,
  Timeline: () => (
    <UI.Timeline aria-label="History">
      <UI.TimelineItem status="current">
        <UI.TimelineIndicator />
        <UI.TimelineContent>
          <UI.TimelineTitle>Shipped</UI.TimelineTitle>
        </UI.TimelineContent>
      </UI.TimelineItem>
    </UI.Timeline>
  ),
  Toast: () => (
    <UI.ToastProvider>
      <ToastDispatchProbe />
    </UI.ToastProvider>
  ),
  Toggle: () => <UI.Toggle aria-label="Italic">I</UI.Toggle>,
  ToggleGroup: () => (
    <UI.ToggleGroup type="single" defaultValue="left" aria-label="Align">
      <UI.ToggleGroupItem value="left" aria-label="Left">
        L
      </UI.ToggleGroupItem>
    </UI.ToggleGroup>
  ),
  TokenField: () => <UI.TokenField defaultValue={['react']} aria-label="Tags" />,
  ToolCallCard: () => (
    <UI.ToolCallGroup label="Tools">
      <UI.ToolCallCard name="search" status="running" startedAt={Date.now() - 500} args={{ q: 'x' }} />
    </UI.ToolCallGroup>
  ),
  Toolbar: () => (
    <UI.Toolbar aria-label="Formatting">
      <UI.ToolbarButton>Bold</UI.ToolbarButton>
      <UI.ToolbarSeparator />
      <UI.ToolbarToggleGroup type="single" defaultValue="l" aria-label="Align">
        <UI.ToolbarToggleItem value="l">L</UI.ToolbarToggleItem>
      </UI.ToolbarToggleGroup>
    </UI.Toolbar>
  ),
  Tooltip: () => (
    <UI.TooltipProvider delayDuration={0}>
      <UI.Tooltip>
        <UI.TooltipTrigger asChild>
          <UI.Button>Hover me</UI.Button>
        </UI.TooltipTrigger>
        <UI.TooltipContent>Tip</UI.TooltipContent>
      </UI.Tooltip>
    </UI.TooltipProvider>
  ),
  TreeView: () => (
    <UI.TreeView
      aria-label="Files"
      items={[{ id: 'root', label: 'src', children: [{ id: 'f1', label: 'App.tsx' }] }]}
      defaultExpanded={['root']}
    />
  ),
  Typography: () => (
    <div>
      <UI.TypographyH2>Heading</UI.TypographyH2>
      <UI.TypographyP>Body</UI.TypographyP>
    </div>
  ),
  UsageMeter: () => (
    <UI.UsageMeter label="Seats" limit={10} segments={[{ label: 'Used', value: 6 }]} />
  ),
};

describe('135-component React Profiler & resource leak audit', () => {
  useStubbedLayout();

  it('covers 100% of component folders in src/components', () => {
    const covered = Object.keys(COMPONENT_FIXTURES).sort();
    expect(covered).toEqual(ALL_COMPONENT_FOLDERS);
  });

  it.each(ALL_COMPONENT_FOLDERS)(
    '%s mounts within render budget and unmounts with zero leaked listeners, timers, observers, or portals',
    (folder) => {
      const harness = createResourceHarness();
      let commits = 0;

      try {
        const renderFixture = COMPONENT_FIXTURES[folder];
        const { container, unmount, rerender } = render(
          <Profiler
            id={folder}
            onRender={() => {
              commits += 1;
            }}
          >
            {renderFixture()}
          </Profiler>,
        );

        expect(
          commits,
          `${folder} exceeded mount commit budget (possible synchronous effect loop)`,
        ).toBeLessThanOrEqual(6);

        const afterMountCommits = commits;
        rerender(
          <Profiler
            id={folder}
            onRender={() => {
              commits += 1;
            }}
          >
            {renderFixture()}
          </Profiler>,
        );
        expect(commits - afterMountCommits).toBeLessThanOrEqual(4);

        unmount();
        harness.assertClean(folder, container);
      } finally {
        harness.restore();
      }
    },
  );

  it('cleans up mid-interaction drags, timers, and async clipboard calls on abrupt unmount', async () => {
    // 1. Mid-drag unmount on Slider, Resizable, ImageCompare, HoldToConfirm, Sortable
    const dragCases: Array<[string, () => ReactElement, string]> = [
      ['Slider-mid-drag', () => <UI.Slider defaultValue={30} aria-label="Vol" />, '[role="slider"]'],
      [
        'Resizable-mid-drag',
        () => (
          <UI.ResizablePanelGroup orientation="horizontal">
            <UI.ResizablePanel defaultSize={50}>A</UI.ResizablePanel>
            <UI.ResizableHandle />
            <UI.ResizablePanel defaultSize={50}>B</UI.ResizablePanel>
          </UI.ResizablePanelGroup>
        ),
        '[role="separator"]',
      ],
      [
        'ImageCompare-mid-drag',
        () => <UI.ImageCompare beforeSrc="a.jpg" afterSrc="b.jpg" beforeAlt="A" afterAlt="B" />,
        '[role="slider"]',
      ],
      [
        'HoldToConfirm-mid-hold',
        () => <UI.HoldToConfirm onConfirm={() => undefined}>Delete</UI.HoldToConfirm>,
        'button',
      ],
      [
        'Sortable-mid-drag',
        () => (
          <UI.Sortable value={['a', 'b']} onValueChange={() => undefined} aria-label="List">
            <UI.SortableItem id="a">A</UI.SortableItem>
            <UI.SortableItem id="b">B</UI.SortableItem>
          </UI.Sortable>
        ),
        '[data-sortable-handle], button, [role="listitem"]',
      ],
    ];

    for (const [label, renderEl, selector] of dragCases) {
      const harness = createResourceHarness();
      try {
        const { container, unmount } = render(renderEl());
        const target = container.querySelector(selector) ?? container.firstElementChild!;
        fireEvent.pointerDown(target, { clientX: 100, clientY: 100, button: 0, pointerId: 1 });
        fireEvent.mouseDown(target, { clientX: 100, clientY: 100, button: 0 });
        fireEvent.pointerMove(window, { clientX: 140, clientY: 100, pointerId: 1 });
        // Abrupt unmount BEFORE pointerUp!
        unmount();
        harness.assertClean(label, container);
      } finally {
        harness.restore();
      }
    }

    // 2. Mid-toast & mid-copy-feedback unmount
    const origClipboard = navigator.clipboard;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
    const copyHarness = createResourceHarness();
    try {
      const { container, getByRole, unmount } = render(<UI.CopyButton value="secret" label="Copy" />);
      await act(async () => {
        fireEvent.click(getByRole('button'));
      });
      // Unmount while the 1.6s "Copied" feedback timeout is still pending!
      unmount();
      copyHarness.assertClean('CopyButton-mid-feedback', container);
    } finally {
      copyHarness.restore();
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: origClipboard,
      });
    }
  });

  it('dismisses stacked Floating layers inside Dialog in strict LIFO order on Escape and supports nested portaled menus', () => {
    let dialogOpen = true;
    let selectOpen = true;
    const { rerender } = render(
      <UI.Dialog
        open={dialogOpen}
        onOpenChange={(next) => {
          dialogOpen = next;
        }}
      >
        <UI.DialogContent>
          <UI.DialogHeader>
            <UI.DialogTitle>Edit</UI.DialogTitle>
            <UI.DialogDescription>Pick item</UI.DialogDescription>
          </UI.DialogHeader>
          <UI.Select
            value="a"
            onValueChange={() => {
              selectOpen = false;
            }}
          >
            <UI.SelectTrigger aria-label="Item">
              <UI.SelectValue />
            </UI.SelectTrigger>
            <UI.SelectContent>
              <UI.SelectItem value="a">Alpha</UI.SelectItem>
            </UI.SelectContent>
          </UI.Select>
        </UI.DialogContent>
      </UI.Dialog>,
    );

    // Open Select inside Dialog
    fireEvent.click(document.querySelector('[data-slot="select-trigger"]')!);
    expect(document.querySelector('[data-slot="select-content"]')).not.toBeNull();

    // First Escape closes ONLY Select, leaving Dialog open!
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.querySelector('[data-slot="select-content"]')).toBeNull();
    expect(dialogOpen).toBe(true);
    void selectOpen;

    // Second Escape now closes Dialog!
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(dialogOpen).toBe(false);
    rerender(<div />);

    // Nested DropdownMenu inside Popover does not prematurely close Popover on mousedown
    const onMenuAction = vi.fn();
    render(
      <UI.Popover defaultOpen>
        <UI.PopoverTrigger asChild>
          <UI.Button>Outer</UI.Button>
        </UI.PopoverTrigger>
        <UI.PopoverContent>
          <UI.DropdownMenu defaultOpen>
            <UI.DropdownMenuTrigger asChild>
              <UI.Button>Inner</UI.Button>
            </UI.DropdownMenuTrigger>
            <UI.DropdownMenuContent>
              <UI.DropdownMenuItem onClick={onMenuAction}>Run action</UI.DropdownMenuItem>
            </UI.DropdownMenuContent>
          </UI.DropdownMenu>
        </UI.PopoverContent>
      </UI.Popover>,
    );

    const item = document.querySelector('[role="menuitem"]')!;
    fireEvent.mouseDown(item);
    fireEvent.click(item);
    expect(onMenuAction).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-slot="popover-content"]')).not.toBeNull();
  });

  it('prevents inert lockup across overlapping modal transitions and preserves rapid Floating reopen visibility', async () => {
    const { container, rerender } = render(
      <div>
        <UI.Dialog open instant>
          <UI.DialogContent>
            <UI.DialogTitle>A</UI.DialogTitle>
            <UI.DialogDescription>First</UI.DialogDescription>
          </UI.DialogContent>
        </UI.Dialog>
        <UI.Drawer open={false}>
          <UI.DrawerContent>
            <UI.DrawerTitle>B</UI.DrawerTitle>
            <UI.DrawerDescription>Second</UI.DrawerDescription>
          </UI.DrawerContent>
        </UI.Drawer>
      </div>,
    );

    // Open Drawer B while Dialog A is still open
    rerender(
      <div>
        <UI.Dialog open instant>
          <UI.DialogContent>
            <UI.DialogTitle>A</UI.DialogTitle>
            <UI.DialogDescription>First</UI.DialogDescription>
          </UI.DialogContent>
        </UI.Dialog>
        <UI.Drawer open>
          <UI.DrawerContent>
            <UI.DrawerTitle>B</UI.DrawerTitle>
            <UI.DrawerDescription>Second</UI.DrawerDescription>
          </UI.DrawerContent>
        </UI.Drawer>
      </div>,
    );

    // Close Dialog A first, then Drawer B
    rerender(
      <div>
        <UI.Dialog open={false} instant>
          <UI.DialogContent>
            <UI.DialogTitle>A</UI.DialogTitle>
            <UI.DialogDescription>First</UI.DialogDescription>
          </UI.DialogContent>
        </UI.Dialog>
        <UI.Drawer open>
          <UI.DrawerContent>
            <UI.DrawerTitle>B</UI.DrawerTitle>
            <UI.DrawerDescription>Second</UI.DrawerDescription>
          </UI.DrawerContent>
        </UI.Drawer>
      </div>,
    );

    rerender(
      <div>
        <UI.Dialog open={false} instant>
          <UI.DialogContent>
            <UI.DialogTitle>A</UI.DialogTitle>
            <UI.DialogDescription>First</UI.DialogDescription>
          </UI.DialogContent>
        </UI.Dialog>
        <UI.Drawer open={false}>
          <UI.DrawerContent>
            <UI.DrawerTitle>B</UI.DrawerTitle>
            <UI.DrawerDescription>Second</UI.DrawerDescription>
          </UI.DrawerContent>
        </UI.Drawer>
      </div>,
    );

    expect(Boolean(container.inert)).toBe(false);
    expect(container.getAttribute('aria-hidden')).toBeNull();

    // Rapid Floating open -> close -> open within same microtask tick
    const { rerender: rerenderPop } = render(
      <UI.Popover open>
        <UI.PopoverTrigger asChild>
          <UI.Button>Anchor</UI.Button>
        </UI.PopoverTrigger>
        <UI.PopoverContent>Popup</UI.PopoverContent>
      </UI.Popover>,
    );
    rerenderPop(
      <UI.Popover open={false}>
        <UI.PopoverTrigger asChild>
          <UI.Button>Anchor</UI.Button>
        </UI.PopoverTrigger>
        <UI.PopoverContent>Popup</UI.PopoverContent>
      </UI.Popover>,
    );
    rerenderPop(
      <UI.Popover open>
        <UI.PopoverTrigger asChild>
          <UI.Button>Anchor</UI.Button>
        </UI.PopoverTrigger>
        <UI.PopoverContent>Popup</UI.PopoverContent>
      </UI.Popover>,
    );
    await act(async () => {
      await Promise.resolve();
    });
    const pop = document.querySelector<HTMLElement>('[data-slot="popover-content"]')!;
    expect(pop.getAttribute('data-positioned')).toBe('true');
    expect(pop.style.visibility).toBe('visible');
  });

  it('prevents re-renders on useToastActions triggers, ToolCallCard payloads, and FileUpload URL leaks', () => {
    vi.useFakeTimers();
    try {
      // 1. useToastActions() causes 0 re-renders on trigger component when toasts mount/close
      let triggerRenders = 0;
      const TriggerOnly = () => {
        const { addToast } = UI.useToastActions();
        return (
          <UI.Button
            onClick={() => {
              addToast({ title: 'Sticky', duration: Number.POSITIVE_INFINITY });
              addToast({ title: 'Timed', duration: 1000 });
            }}
          >
            Fire
          </UI.Button>
        );
      };

      const { getByText, unmount: unmountToast } = render(
        <UI.ToastProvider>
          <Profiler
            id="toast-trigger"
            onRender={() => {
              triggerRenders += 1;
            }}
          >
            <TriggerOnly />
          </Profiler>
        </UI.ToastProvider>,
      );
      expect(triggerRenders).toBe(1);
      fireEvent.click(getByText('Fire'));
      expect(triggerRenders).toBe(1);
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      // Sticky toast (Infinity) must still be present (no 32-bit overflow!), triggerRenders still 1
      expect(getByText('Sticky')).toBeInTheDocument();
      expect(triggerRenders).toBe(1);
      unmountToast();

      // 2. ToolCallCard preserves elapsed duration across running -> success without re-rendering payload
      const start = Date.now();
      const { rerender: rerenderTool, container: toolContainer, unmount: unmountTool } = render(
        <UI.ToolCallCard name="query" status="running" startedAt={start} args={{ heavy: [1, 2, 3] }} />,
      );
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      rerenderTool(
        <UI.ToolCallCard name="query" status="success" startedAt={start} args={{ heavy: [1, 2, 3] }} />,
      );
      expect(toolContainer.textContent).not.toContain('0.0s');
      unmountTool();

      // 3. HoldToConfirm same-tick pointerdown -> pointerup cancels cleanly without firing onConfirm
      const onConfirm = vi.fn();
      const { getByRole, unmount: unmountHold } = render(
        <UI.HoldToConfirm duration={500} onConfirm={onConfirm}>
          Hold
        </UI.HoldToConfirm>,
      );
      const holdBtn = getByRole('button');
      fireEvent.pointerDown(holdBtn, { button: 0 });
      fireEvent.pointerUp(holdBtn);
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(onConfirm).not.toHaveBeenCalled();
      unmountHold();
    } finally {
      vi.useRealTimers();
    }

    // 4. FileUpload revokes replaced image blob URLs in single-file mode and on unmount
    const created: string[] = [];
    const revoked: string[] = [];
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => {
      const url = `blob:mock-${created.length + 1}`;
      created.push(url);
      return url;
    });
    URL.revokeObjectURL = vi.fn((url: string) => {
      revoked.push(url);
    });
    try {
      const fileA = new File(['a'], 'a.png', { type: 'image/png', lastModified: 1 });
      const fileB = new File(['b'], 'b.png', { type: 'image/png', lastModified: 2 });
      const { rerender: rerenderUpload, unmount: unmountUpload } = render(
        <UI.FileUpload value={[fileA]} />,
      );
      expect(created).toEqual(['blob:mock-1']);
      expect(revoked).toEqual([]);

      rerenderUpload(<UI.FileUpload value={[fileB]} />);
      expect(created).toEqual(['blob:mock-1', 'blob:mock-2']);
      expect(revoked).toEqual(['blob:mock-1']);

      unmountUpload();
      expect(revoked).toEqual(['blob:mock-1', 'blob:mock-2']);
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });

  it('guards edge-case regressions across ThinkingLoader, Countdown, Calendar, Stepper, Command, Chart, and Collapsible', () => {
    // 1. ThinkingLoader mounted directly with done=true shows 0s instead of Unix epoch seconds
    const { container: thinkContainer } = render(<UI.ThinkingLoader done />);
    expect(thinkContainer.textContent).toContain('Thought for 0s');

    // 2. Countdown with invalid NaN target does not infinite-loop
    const { container: cdContainer } = render(<UI.Countdown target="invalid-date" />);
    expect(cdContainer.textContent).toContain('Live now');

    // 3. Calendar on Jan 31 steps cleanly to February instead of skipping to March
    const onMonthChange = vi.fn();
    const { getByLabelText } = render(
      <UI.Calendar month={new Date(2026, 0, 31)} onMonthChange={onMonthChange} />,
    );
    fireEvent.click(getByLabelText(/next month/i));
    expect(onMonthChange).toHaveBeenCalledTimes(1);
    expect((onMonthChange.mock.calls[0][0] as Date).getMonth()).toBe(1); // February!

    // 4. Stepper handles IEEE-754 decimal steps (0 -> 0.1 -> 0.2 -> 0.3) up to max=0.3
    const { getByLabelText: getStepBtn, container: stepContainer } = render(
      <UI.Stepper defaultValue={0} min={0} max={0.3} step={0.1} />,
    );
    const inc = getStepBtn('Increase value');
    fireEvent.click(inc);
    fireEvent.click(inc);
    expect(inc).not.toBeDisabled();
    fireEvent.click(inc);
    expect(stepContainer.textContent).toContain('0.3');
    expect(inc).toBeDisabled();

    // 5. CommandEmpty hides when items match query and shows when 0 items match
    const { container: cmdContainer, getByPlaceholderText } = render(
      <UI.Command>
        <UI.CommandInput placeholder="Find..." />
        <UI.CommandList>
          <UI.CommandEmpty>Nothing matched</UI.CommandEmpty>
          <UI.CommandItem value="billing">Billing</UI.CommandItem>
        </UI.CommandList>
      </UI.Command>,
    );
    fireEvent.change(getByPlaceholderText('Find...'), { target: { value: 'bill' } });
    expect(within(cmdContainer).queryByRole('status')).toBeNull();
    fireEvent.change(getByPlaceholderText('Find...'), { target: { value: 'zzzz' } });
    expect(within(cmdContainer).queryByRole('status')).toHaveTextContent('Nothing matched');

    // 6. DivergingBarChart survives subnormal float values without hanging
    const { container: chartContainer } = render(
      <UI.DivergingBarChart data={[{ label: 'Tiny', value: 1e-320 }]} />,
    );
    expect(chartContainer.querySelector('svg')).not.toBeNull();

    // 7. CollapsibleTrigger asChild merges Button without nested <button> or prop warning
    const onChildClick = vi.fn();
    const { getByRole: getColBtn } = render(
      <UI.Collapsible>
        <UI.CollapsibleTrigger asChild>
          <UI.Button onClick={onChildClick}>Toggle Details</UI.Button>
        </UI.CollapsibleTrigger>
        <UI.CollapsibleContent>Hidden details</UI.CollapsibleContent>
      </UI.Collapsible>,
    );
    const triggerBtn = getColBtn('button', { name: 'Toggle Details' });
    expect(triggerBtn.querySelector('button')).toBeNull();
    fireEvent.click(triggerBtn);
    expect(onChildClick).toHaveBeenCalledTimes(1);
    expect(triggerBtn).toHaveAttribute('aria-expanded', 'true');
  });
});
