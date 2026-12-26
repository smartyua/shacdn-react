import { GripVertical } from 'lucide-react';
import {
  createContext,
  forwardRef,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { cn } from '../../lib/cn';
import { prefersReducedMotion } from '../../lib/prefersReducedMotion';
import { indexFromPointer, reorder } from './reorder';
import styles from './Sortable.module.scss';

interface SortableContextValue {
  draggingId: string | null;
  move: (id: string, delta: -1 | 1) => void;
  onPointerDown: (id: string, event: PointerEvent<HTMLLIElement>) => void;
  onPointerMove: (id: string, event: PointerEvent<HTMLLIElement>) => void;
  onPointerUp: (id: string, event: PointerEvent<HTMLLIElement>) => void;
  onPointerCancel: (id: string, event: PointerEvent<HTMLLIElement>) => void;
}

const SortableContext = createContext<SortableContextValue | null>(null);

const useSortable = (): SortableContextValue => {
  const context = useContext(SortableContext);
  if (!context) throw new Error('SortableItem must be used within Sortable');
  return context;
};

export interface SortableProps extends Omit<HTMLAttributes<HTMLUListElement>, 'onChange'> {
  value: string[];
  onValueChange: (value: string[]) => void;
  children: ReactNode;
}

export const Sortable = forwardRef<HTMLUListElement, SortableProps>(
  ({ value, onValueChange, className, children, ...props }, ref) => {
    const [draggingId, setDraggingId] = useState<string | null>(null);
    const draggingIdRef = useRef<string | null>(null);
    const overIndexRef = useRef<number | null>(null);
    const startYRef = useRef<number>(0);
    const bandsRef = useRef<Array<{ top: number; height: number }>>([]);
    const valueRef = useRef(value);
    const onValueChangeRef = useRef(onValueChange);

    if (draggingId !== null && !value.includes(draggingId)) {
      setDraggingId(null);
    }

    useEffect(() => {
      valueRef.current = value;
      onValueChangeRef.current = onValueChange;
      if (draggingIdRef.current !== null && !value.includes(draggingIdRef.current)) {
        draggingIdRef.current = null;
        overIndexRef.current = null;
        bandsRef.current = [];
      }
    }, [value, onValueChange]);

    const move = useCallback((id: string, delta: -1 | 1) => {
      if (draggingIdRef.current !== null) return;
      const current = valueRef.current;
      const from = current.indexOf(id);
      if (from < 0) return;
      const next = reorder(current, from, from + delta);
      if (next !== current) onValueChangeRef.current(next);
    }, []);

    const onPointerDown = useCallback((id: string, event: PointerEvent<HTMLLIElement>) => {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      draggingIdRef.current = id;
      overIndexRef.current = valueRef.current.indexOf(id);
      startYRef.current = event.clientY;
      const nodes =
        event.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[data-sortable-id]') ?? [];
      bandsRef.current = Array.from(nodes).map(node => {
        const rect = node.getBoundingClientRect();
        return { top: rect.top, height: rect.height };
      });
      setDraggingId(id);
    }, []);

    const onPointerMove = useCallback((id: string, event: PointerEvent<HTMLLIElement>) => {
      if (draggingIdRef.current !== id) return;
      let bands = bandsRef.current;
      if (bands.length === 0 || bands.every(b => b.height === 0)) {
        const nodes =
          event.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[data-sortable-id]') ?? [];
        bands = Array.from(nodes).map(node => {
          const rect = node.getBoundingClientRect();
          return { top: rect.top, height: rect.height };
        });
      }
      overIndexRef.current = indexFromPointer(bands, event.clientY);
      if (!prefersReducedMotion()) {
        const deltaY = event.clientY - startYRef.current;
        event.currentTarget.style.transform = `translate3d(0, ${deltaY}px, 0)`;
      }
    }, []);

    const onPointerUp = useCallback((id: string, event: PointerEvent<HTMLLIElement>) => {
      if (draggingIdRef.current !== id) return;
      const activeId = draggingIdRef.current;
      const targetIndex = overIndexRef.current;
      event.currentTarget.style.transform = '';
      if (activeId != null && targetIndex != null) {
        const current = valueRef.current;
        const from = current.indexOf(activeId);
        const next = reorder(current, from, targetIndex);
        if (next !== current) onValueChangeRef.current(next);
      }
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      draggingIdRef.current = null;
      overIndexRef.current = null;
      bandsRef.current = [];
      setDraggingId(null);
    }, []);

    const onPointerCancel = useCallback((id: string, event: PointerEvent<HTMLLIElement>) => {
      if (draggingIdRef.current !== id) return;
      event.currentTarget.style.transform = '';
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      draggingIdRef.current = null;
      overIndexRef.current = null;
      bandsRef.current = [];
      setDraggingId(null);
    }, []);

    const contextValue = useMemo<SortableContextValue>(
      () => ({ draggingId, move, onPointerDown, onPointerMove, onPointerUp, onPointerCancel }),
      [draggingId, move, onPointerDown, onPointerMove, onPointerUp, onPointerCancel]
    );

    return (
      <SortableContext.Provider value={contextValue}>
        <ul ref={ref} className={cn(styles.list, className)} data-slot="sortable" {...props}>
          {children}
        </ul>
      </SortableContext.Provider>
    );
  }
);

Sortable.displayName = 'Sortable';

export interface SortableItemProps extends HTMLAttributes<HTMLLIElement> {
  id: string;
}

export const SortableItem = memo(
  forwardRef<HTMLLIElement, SortableItemProps>(
    ({ id, className, children, onKeyDown, ...props }, ref) => {
      const sortable = useSortable();

      const onKey = (event: KeyboardEvent<HTMLLIElement>) => {
        onKeyDown?.(event);
        if (event.defaultPrevented) return;
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          sortable.move(id, -1);
        } else if (event.key === 'ArrowDown') {
          event.preventDefault();
          sortable.move(id, 1);
        }
      };

      return (
        <li
          ref={ref}
          className={cn(styles.item, className)}
          data-sortable-id={id}
          data-dragging={sortable.draggingId === id ? 'true' : 'false'}
          tabIndex={0}
          {...props}
          onKeyDown={onKey}
          onPointerDown={event => sortable.onPointerDown(id, event)}
          onPointerMove={event => sortable.onPointerMove(id, event)}
          onPointerUp={event => sortable.onPointerUp(id, event)}
          onPointerCancel={event => sortable.onPointerCancel(id, event)}
          onLostPointerCapture={event => sortable.onPointerCancel(id, event)}
        >
          <GripVertical className={styles.grip} size={16} aria-hidden />
          {children}
        </li>
      );
    }
  )
);

SortableItem.displayName = 'SortableItem';
