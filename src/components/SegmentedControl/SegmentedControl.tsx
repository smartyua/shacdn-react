import {
  forwardRef,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { cn } from '../../lib/cn';
import styles from './SegmentedControl.module.scss';

export interface SegmentedControlOption {
  value: string;
  label: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> {
  options: SegmentedControlOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  size?: 'sm' | 'md';
  /** Stretch segments to fill the container width. */
  fullWidth?: boolean;
  disabled?: boolean;
}

interface IndicatorBox {
  x: number;
  width: number;
}

export const SegmentedControl = forwardRef<HTMLDivElement, SegmentedControlProps>(
  (
    {
      options,
      value,
      defaultValue,
      onValueChange,
      size = 'md',
      fullWidth = false,
      disabled = false,
      className,
      style,
      ...props
    },
    ref
  ) => {
    const firstEnabledValue = options.find(option => !option.disabled)?.value ?? options[0]?.value ?? '';
    const [internal, setInternal] = useState(defaultValue ?? firstEnabledValue);
    const current = value ?? internal;
    const rootRef = useRef<HTMLDivElement | null>(null);
    const indicatorRef = useRef<HTMLSpanElement | null>(null);
    const segmentRefs = useRef(new Map<string, HTMLButtonElement>());
    const boxRef = useRef<IndicatorBox | null>(null);
    const optionsKey = options.map(option => option.value).join('\u0000');

    useLayoutEffect(() => {
      const applyBox = (next: IndicatorBox | null) => {
        const indicator = indicatorRef.current;
        if (!indicator) return;
        const prev = boxRef.current;
        if (prev && next && prev.x === next.x && prev.width === next.width) {
          return;
        }
        boxRef.current = next;
        if (next && next.width > 0) {
          indicator.style.width = `${next.width}px`;
          indicator.style.transform = `translate3d(${next.x}px, 0, 0)`;
          indicator.setAttribute('data-ready', '');
        } else {
          indicator.removeAttribute('data-ready');
        }
      };

      const measure = () => {
        const node = segmentRefs.current.get(current);
        applyBox(node ? { x: node.offsetLeft, width: node.offsetWidth } : null);
      };

      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      if (rootRef.current) observer.observe(rootRef.current);
      segmentRefs.current.forEach(node => observer.observe(node));
      return () => observer.disconnect();
    }, [current, optionsKey]);

    const select = (next: string) => {
      if (next === current) return;
      if (value === undefined) setInternal(next);
      onValueChange?.(next);
    };

    const enabled = options.filter(option => !option.disabled && !disabled);
    const focusTargetValue =
      enabled.some(option => option.value === current) ? current : enabled[0]?.value;

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
      const index = enabled.findIndex(option => option.value === current);
      const keyMoves: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      let target: SegmentedControlOption | undefined;
      if (event.key in keyMoves) {
        target = enabled[(index + keyMoves[event.key] + enabled.length) % enabled.length];
      } else if (event.key === 'Home') {
        target = enabled[0];
      } else if (event.key === 'End') {
        target = enabled[enabled.length - 1];
      }
      if (!target) return;
      event.preventDefault();
      select(target.value);
      segmentRefs.current.get(target.value)?.focus();
    };

    const setRootRefs = (node: HTMLDivElement | null) => {
      rootRef.current = node;
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    };

    return (
      <div
        ref={setRootRefs}
        role="radiogroup"
        data-slot="segmented-control"
        aria-disabled={disabled || undefined}
        className={cn(styles.root, styles[size], fullWidth && styles.fullWidth, className)}
        style={style}
        onKeyDown={handleKeyDown}
        {...props}
      >
        <span ref={indicatorRef} className={styles.indicator} aria-hidden />
        {options.map(option => {
          const checked = option.value === current;
          return (
            <button
              key={option.value}
              ref={node => {
                if (node) segmentRefs.current.set(option.value, node);
                else segmentRefs.current.delete(option.value);
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={option.value === focusTargetValue ? 0 : -1}
              disabled={disabled || option.disabled}
              data-state={checked ? 'on' : 'off'}
              className={styles.segment}
              onClick={() => select(option.value)}
            >
              {option.icon ? <span className={styles.icon}>{option.icon}</span> : null}
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>
    );
  }
);

SegmentedControl.displayName = 'SegmentedControl';
