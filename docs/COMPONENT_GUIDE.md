# Component guide

Import from the component folder (copy-friendly). Optional barrel: `src/components/index.ts`.

```tsx
import { cn } from './lib/cn';
import { Button } from './components/Button/Button';
import { Input } from './components/Input/Input';
import { Label } from './components/Label/Label';
```

## Button

```tsx
<Button>Save</Button>
<Button variant="outline" size="sm">Cancel</Button>
<Button href="https://example.com">Docs</Button>
```

## Form

```tsx
<Form onSubmit={handleSubmit}>
  <FormField>
    <FormLabel htmlFor="email">Email</FormLabel>
    <Input id="email" type="email" aria-invalid={Boolean(error)} />
    <FormDescription>Work email only.</FormDescription>
    {error ? <FormMessage>{error}</FormMessage> : null}
  </FormField>
</Form>
```

Never fire a `Toast` for field validation errors — render `FormMessage` inline and set `aria-invalid`.

## Dialog

```tsx
<Dialog open={open} onOpenChange={setOpen}>
  <DialogContent onClose={() => setOpen(false)}>
    <DialogHeader>
      <DialogTitle>Edit</DialogTitle>
      <DialogDescription>Update the record.</DialogDescription>
    </DialogHeader>
    <DialogFooter>
      <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
      <Button onClick={handleSave}>Save</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

Copies `Modal/modalLayer.tsx` with the Dialog folder (includes `120ms` exit animation presence; pass `instant` on `<Dialog instant>` for `⌘K` palettes). Do not stack a `Dialog` inside another `Dialog` — use `Drawer` / `Sheet` for secondary detail panels.

## Toast (re-render-safe dispatch)

Wrap the app root with `ToastProvider`. In components that only *trigger* notifications, call `useToastActions()` so they do not re-render whenever a toast mounts or closes (`useToast()` subscribes to the active `toasts` list):

```tsx
const { addToast } = useToastActions();
addToast({ title: 'Saved', description: 'Profile updated.' });
```

## Tooltip / Popover / DropdownMenu (`asChild` triggers)

Always pass `asChild` on `*Trigger` when wrapping `<Button>` so `<Button>` renders the single `<button>` element and keeps its variant chrome. Mount `<TooltipProvider>` once above tooltips for instant warm-handoff across adjacent controls:

```tsx
<TooltipProvider>
  <Tooltip>
    <TooltipTrigger asChild>
      <Button variant="outline" size="sm">Hint</Button>
    </TooltipTrigger>
    <TooltipContent>More detail</TooltipContent>
  </Tooltip>
</TooltipProvider>
```

Floating surfaces need `Floating/` in the same `components` tree (copied automatically by `shacdn:install` / `install_to_project`).

## Nesting inside Card (no box-in-box)

`Card` owns the outer border (`$card` surface). Child primitives (`Accordion`, `Table`, `ChartContainer`, `Calendar`, `Item`, `Empty`, `CodeBlock`, `DataList`) are borderless by default — place them directly inside `CardContent` without extra bordered wrappers, and use `Item variant="muted"` when soft fill separation is needed.

## Theme

```tsx
import './styles/theme-init';
import './styles/globals.scss';
import { ThemeSwitcher } from './components/ThemeSwitcher/ThemeSwitcher';
```

`ThemeSwitcher` does not need `LocaleProvider`. Pass `labels` for i18n.

Task → component: [COMPONENTS_AI_REFERENCE.md](./COMPONENTS_AI_REFERENCE.md). Full AI workflow & composition rules: [AI_AGENT_GUIDE.md](./AI_AGENT_GUIDE.md).
