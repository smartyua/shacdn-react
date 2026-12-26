import { INTERNAL_DEPS } from '../catalog.js';

export const resolveDependencyTree = (componentNames: string[]): string[] => {
  const visited = new Set<string>();
  const queue = [...componentNames];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);

    const deps = INTERNAL_DEPS[current] ?? [];
    for (const dep of deps) {
      if (!visited.has(dep)) queue.push(dep);
    }
  }

  // Topological-ish order: deps first. The graph has cycles (Dialog ↔ Modal), so an
  // in-progress set is required — without it the recursion never terminates.
  const ordered: string[] = [];
  const added = new Set<string>();
  const visiting = new Set<string>();

  const addWithDeps = (name: string): void => {
    if (added.has(name) || visiting.has(name)) return;
    visiting.add(name);
    for (const dep of INTERNAL_DEPS[name] ?? []) {
      addWithDeps(dep);
    }
    visiting.delete(name);
    if (!added.has(name)) {
      ordered.push(name);
      added.add(name);
    }
  };

  for (const name of visited) {
    addWithDeps(name);
  }

  return ordered;
};

export const getProvidersForComponents = (componentNames: string[]): string[] => {
  const providers: string[] = [];
  if (componentNames.some((n) => n === 'Toast' || n === 'Sonner' || n === 'useToast' || n === 'useToastActions')) {
    providers.push('ToastProvider — wrap app root; call useToastActions() in triggers to avoid re-renders');
  }
  if (componentNames.some((n) => n === 'Tooltip')) {
    providers.push('TooltipProvider — wrap tree above first Tooltip (enables instant warm-handoff)');
  }
  if (componentNames.some((n) => n === 'MessageScroller')) {
    providers.push('MessageScrollerProvider — wrap chat thread around MessageScroller');
  }
  if (componentNames.some((n) => n === 'Direction')) {
    providers.push('DirectionProvider — optional at app root when supporting RTL');
  }
  return providers;
};
