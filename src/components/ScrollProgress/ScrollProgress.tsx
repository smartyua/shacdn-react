import {
  forwardRef,
  useCallback,
  useLayoutEffect,
  useRef,
  type ProgressHTMLAttributes,
  type RefObject,
} from 'react';
import { cn } from '../../lib/cn';
import styles from './ScrollProgress.module.scss';

export interface ScrollProgressProps extends ProgressHTMLAttributes<HTMLProgressElement> {
  /** Element that scrolls. Defaults to the document. */
  target?: RefObject<HTMLElement | null>;
  label?: string;
}

const readRatio = (scroller: HTMLElement | null) => {
  const max = scroller
    ? scroller.scrollHeight - scroller.clientHeight
    : document.documentElement.scrollHeight - window.innerHeight;
  const top = scroller ? scroller.scrollTop : window.scrollY || document.documentElement.scrollTop;
  const ratio = max > 0 ? top / max : 0;
  return Math.round(Math.min(1, Math.max(0, ratio)) * 100);
};

export const ScrollProgress = forwardRef<HTMLProgressElement, ScrollProgressProps>(
  ({ target, label = 'Reading progress', className, ...props }, ref) => {
    const barRef = useRef<HTMLProgressElement | null>(null);
    const setRefs = useCallback(
      (node: HTMLProgressElement | null) => {
        barRef.current = node;
        if (typeof ref === 'function') {
          ref(node);
        } else if (ref) {
          ref.current = node;
        }
      },
      [ref]
    );

    const boundSourceRef = useRef<HTMLElement | Window | null>(null);
    const cleanupSourceRef = useRef<(() => void) | null>(null);

    useLayoutEffect(() => {
      const apply = () => {
        const bar = barRef.current;
        if (!bar) return;
        const next = readRatio(target?.current ?? null);
        const attr = String(next);
        if (bar.getAttribute('value') !== attr) {
          bar.setAttribute('value', attr);
          bar.value = next;
        }
      };

      const desiredSource: HTMLElement | Window = target?.current ?? window;
      if (boundSourceRef.current !== desiredSource) {
        cleanupSourceRef.current?.();
        let rafId = 0;
        const schedule = () => {
          if (rafId !== 0) return;
          rafId = window.requestAnimationFrame(() => {
            rafId = 0;
            apply();
          });
        };
        const onScroll = () => {
          apply();
        };
        desiredSource.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', schedule);
        boundSourceRef.current = desiredSource;
        apply();
        cleanupSourceRef.current = () => {
          if (rafId !== 0) window.cancelAnimationFrame(rafId);
          desiredSource.removeEventListener('scroll', onScroll);
          window.removeEventListener('resize', schedule);
          boundSourceRef.current = null;
        };
      } else {
        apply();
      }
    });

    useLayoutEffect(
      () => () => {
        cleanupSourceRef.current?.();
        cleanupSourceRef.current = null;
      },
      []
    );

    return (
      <progress
        {...props}
        ref={setRefs}
        className={cn(styles.bar, className)}
        data-slot="scroll-progress"
        max={100}
        aria-label={label}
      />
    );
  }
);

ScrollProgress.displayName = 'ScrollProgress';
