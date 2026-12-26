import {
  cloneElement,
  createContext,
  forwardRef,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type HTMLAttributes,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { prefersReducedMotion } from '../../lib/prefersReducedMotion';
import styles from './Collapsible.module.scss';

type CollapsibleContextValue = {
  open: boolean;
  setOpen: (next: boolean) => void;
  contentId: string;
};

const CollapsibleContext = createContext<CollapsibleContextValue | null>(null);

const useCollapsibleContext = (component: string): CollapsibleContextValue => {
  const ctx = useContext(CollapsibleContext);
  if (!ctx) {
    throw new Error(`${component} must be used within <Collapsible>`);
  }
  return ctx;
};

export interface CollapsibleProps extends HTMLAttributes<HTMLDivElement> {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}

export const Collapsible = ({
  open: openControlled,
  defaultOpen = false,
  onOpenChange,
  className = '',
  children,
  ...props
}: CollapsibleProps) => {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const contentId = useId();
  const open = openControlled ?? internalOpen;

  const setOpen = useCallback(
    (next: boolean) => {
      if (openControlled === undefined) {
        setInternalOpen(next);
      }
      onOpenChange?.(next);
    },
    [openControlled, onOpenChange]
  );

  const value = useMemo(() => ({ open, setOpen, contentId }), [open, setOpen, contentId]);

  return (
    <CollapsibleContext.Provider value={value}>
      <div className={`${styles.root} ${className}`} data-state={open ? 'open' : 'closed'} {...props}>
        {children}
      </div>
    </CollapsibleContext.Provider>
  );
};

export interface CollapsibleTriggerProps extends HTMLAttributes<HTMLButtonElement> {
  asChild?: boolean;
}

const composeCollapsibleRefs =
  <T,>(...refs: Array<Ref<T> | undefined>) =>
  (node: T | null) => {
    refs.forEach(r => {
      if (typeof r === 'function') r(node);
      else if (r) (r as { current: T | null }).current = node;
    });
  };

export const CollapsibleTrigger = forwardRef<HTMLButtonElement, CollapsibleTriggerProps>(
  ({ asChild = false, className = '', children, onClick, ...props }, ref) => {
    const { open, setOpen, contentId } = useCollapsibleContext('CollapsibleTrigger');

    const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
      onClick?.(e);
      if (!e.defaultPrevented) {
        setOpen(!open);
      }
    };

    if (asChild && isValidElement(children)) {
      const child = children as ReactElement<{
        className?: string;
        onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
        ref?: Ref<HTMLButtonElement>;
      }>;
      const mergedRef = (node: HTMLButtonElement | null) => {
        composeCollapsibleRefs(ref, child.props.ref)(node);
      };
      // eslint-disable-next-line react-hooks/refs -- asChild ref merge runs on commit, not during render
      return cloneElement(child, {
        ...props,
        ref: mergedRef,
        className: [child.props.className, className].filter(Boolean).join(' ').trim() || undefined,
        'aria-expanded': open,
        'aria-controls': contentId,
        'data-state': open ? 'open' : 'closed',
        onClick: (e: MouseEvent<HTMLButtonElement>) => {
          child.props.onClick?.(e);
          handleClick(e);
        },
      } as Record<string, unknown>);
    }

    return (
      <button
        ref={ref}
        type="button"
        className={`${styles.trigger} ${className}`}
        aria-expanded={open}
        aria-controls={contentId}
        data-state={open ? 'open' : 'closed'}
        {...props}
        onClick={handleClick}
      >
        {children}
      </button>
    );
  }
);

CollapsibleTrigger.displayName = 'CollapsibleTrigger';

export type CollapsibleContentProps = HTMLAttributes<HTMLDivElement>;

export const CollapsibleContent = ({ className = '', children, ...props }: CollapsibleContentProps) => {
  const { open, contentId } = useCollapsibleContext('CollapsibleContent');
  const [exiting, setExiting] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);
  const [initialOpen, setInitialOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setInitialOpen(false);
      if (!prefersReducedMotion()) {
        setExiting(true);
      }
    } else {
      setExiting(false);
    }
  }

  useEffect(() => {
    if (!exiting) return undefined;
    const timer = window.setTimeout(() => setExiting(false), 180);
    return () => window.clearTimeout(timer);
  }, [exiting]);

  if (!open && !exiting) {
    return null;
  }

  return (
    <div
      id={contentId}
      role="region"
      className={open ? `${styles.contentWrapper} ${styles.contentOpen}` : styles.contentWrapper}
      data-state={open ? 'open' : 'closed'}
      data-initial-open={initialOpen ? 'true' : undefined}
      aria-hidden={!open ? true : undefined}
      inert={!open ? true : undefined}
      {...props}
    >
      <div className={styles.contentClip}>
        <div className={`${styles.content} ${className}`}>{children}</div>
      </div>
    </div>
  );
};
