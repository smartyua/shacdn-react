import {
  createContext,
  memo,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { Search } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../Dialog/Dialog';
import styles from './Command.module.scss';

type CommandMatchStore = {
  setMatch: (id: string, matched: boolean) => void;
  remove: (id: string) => void;
  subscribe: (cb: () => void) => () => void;
  getMatchCount: () => number;
};

const createCommandMatchStore = (): CommandMatchStore => {
  const matches = new Map<string, boolean>();
  const listeners = new Set<() => void>();
  let matchCount = 0;

  const recomputeAndNotify = () => {
    let next = 0;
    matches.forEach(v => {
      if (v) next += 1;
    });
    if (next !== matchCount) {
      matchCount = next;
      listeners.forEach(cb => cb());
    }
  };

  return {
    setMatch: (id, matched) => {
      if (matches.get(id) === matched) return;
      matches.set(id, matched);
      recomputeAndNotify();
    },
    remove: id => {
      if (!matches.has(id)) return;
      matches.delete(id);
      recomputeAndNotify();
    },
    subscribe: cb => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    getMatchCount: () => matchCount,
  };
};

type CommandQueryCtx = {
  query: string;
  setQuery: (q: string) => void;
  matchStore: CommandMatchStore;
};

type CommandSelectionCtx = {
  selected: string | null;
  setSelected: (id: string | null) => void;
};

const CommandQueryContext = createContext<CommandQueryCtx | null>(null);
const CommandSelectionContext = createContext<CommandSelectionCtx | null>(null);

const useCommandQuery = (): CommandQueryCtx => {
  const ctx = useContext(CommandQueryContext);
  if (!ctx) {
    throw new Error('Command parts must be used within Command');
  }
  return ctx;
};

const useCommandSelection = (): CommandSelectionCtx => {
  const ctx = useContext(CommandSelectionContext);
  if (!ctx) {
    throw new Error('Command parts must be used within Command');
  }
  return ctx;
};

export interface CommandProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export const Command = ({ className = '', children, ...props }: CommandProps) => {
  const [query, setQuery] = useState('');
  const [selected, setSelectedState] = useState<string | null>(null);
  const [matchStore] = useState(createCommandMatchStore);
  const setSelected = useCallback((next: string | null) => {
    setSelectedState(prev => (prev === next ? prev : next));
  }, []);

  const queryValue = useMemo(() => ({ query, setQuery, matchStore }), [query, matchStore]);
  const selectionValue = useMemo(() => ({ selected, setSelected }), [selected, setSelected]);

  return (
    <CommandQueryContext.Provider value={queryValue}>
      <CommandSelectionContext.Provider value={selectionValue}>
        <div
          className={`${styles.root} ${className}`}
          role="application"
          aria-label="Command palette"
          {...props}
        >
          {children}
        </div>
      </CommandSelectionContext.Provider>
    </CommandQueryContext.Provider>
  );
};

Command.displayName = 'Command';

export const CommandInput = ({
  className = '',
  placeholder = 'Type a command or search...',
  onChange,
  value: valueProp,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) => {
  const { query, setQuery } = useCommandQuery();

  return (
    <div className={styles.inputWrap}>
      <Search size={16} className={styles.inputIcon} aria-hidden />
      <input
        type="text"
        className={`${styles.input} ${className}`}
        placeholder={placeholder}
        value={valueProp ?? query}
        onChange={e => {
          onChange?.(e);
          if (!e.defaultPrevented) {
            setQuery(e.target.value);
          }
        }}
        aria-autocomplete="list"
        {...props}
      />
    </div>
  );
};

CommandInput.displayName = 'CommandInput';

export const CommandList = ({
  className = '',
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) => (
  <div className={`${styles.list} ${className}`} role="listbox" {...props}>
    {children}
  </div>
);

CommandList.displayName = 'CommandList';

export const CommandEmpty = ({
  className = '',
  children = 'No results found.',
  ...props
}: HTMLAttributes<HTMLDivElement>) => {
  const { query, matchStore } = useCommandQuery();
  const matchCount = useSyncExternalStore(
    matchStore.subscribe,
    matchStore.getMatchCount,
    matchStore.getMatchCount
  );
  if (!query.trim() || matchCount > 0) return null;

  return (
    <div className={`${styles.empty} ${className}`} role="status" {...props}>
      {children}
    </div>
  );
};

CommandEmpty.displayName = 'CommandEmpty';

export const CommandGroup = ({
  className = '',
  heading,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { heading?: string }) => (
  <div className={`${styles.group} ${className}`} role="group" {...props}>
    {heading ? <div className={styles.groupHeading}>{heading}</div> : null}
    {children}
  </div>
);

CommandGroup.displayName = 'CommandGroup';

export interface CommandItemProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  value: string;
  keywords?: string[];
  onSelect?: () => void;
}

export const CommandItem = memo(({
  value,
  keywords = [],
  onSelect,
  onClick,
  onMouseEnter,
  className = '',
  children,
  ...props
}: CommandItemProps) => {
  const itemId = useId();
  const { query, matchStore } = useCommandQuery();
  const { selected, setSelected } = useCommandSelection();
  const keywordsKey = keywords.join('\u0000');
  const haystack = useMemo(
    () => [value, ...(keywordsKey ? keywordsKey.split('\u0000') : [])].join(' ').toLowerCase(),
    [value, keywordsKey]
  );
  const q = query.trim().toLowerCase();
  const matches = !q || haystack.includes(q);

  useLayoutEffect(() => {
    matchStore.setMatch(itemId, matches);
    return () => {
      matchStore.remove(itemId);
    };
  }, [itemId, matches, matchStore]);

  if (!matches) return null;

  const isSelected = selected === value;

  return (
    <button
      type="button"
      role="option"
      aria-selected={isSelected}
      className={`${styles.item} ${className}`}
      data-selected={isSelected ? 'true' : 'false'}
      {...props}
      onMouseEnter={e => {
        onMouseEnter?.(e);
        if (!e.defaultPrevented && !isSelected) setSelected(value);
      }}
      onClick={e => {
        onClick?.(e);
        if (!e.defaultPrevented) {
          onSelect?.();
          setSelected(value);
        }
      }}
    >
      {children}
    </button>
  );
});

CommandItem.displayName = 'CommandItem';

export const CommandSeparator = ({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={`${styles.separator} ${className}`} role="separator" {...props} />
);

CommandSeparator.displayName = 'CommandSeparator';

export interface CommandDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title?: string;
  description?: string;
  children: ReactNode;
}

export const CommandDialog = ({
  open = false,
  onOpenChange,
  title = 'Command Palette',
  description = 'Search for a command to run...',
  children,
}: CommandDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange} instant>
    <DialogContent className={styles.dialogContent} onClose={() => onOpenChange?.(false)}>
      <DialogHeader className="visually-hidden">
        <DialogTitle className="visually-hidden">{title}</DialogTitle>
        <DialogDescription className="visually-hidden">{description}</DialogDescription>
      </DialogHeader>
      {children}
    </DialogContent>
  </Dialog>
);

CommandDialog.displayName = 'CommandDialog';
