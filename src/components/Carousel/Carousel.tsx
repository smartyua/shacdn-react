import {
  Children,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import styles from './Carousel.module.scss';

type CarouselActionsCtx = {
  scrollRef: React.RefObject<HTMLUListElement | null>;
  targetIndexRef: React.MutableRefObject<number | null>;
  setIndex: (i: number) => void;
  setCount: (n: number) => void;
  scrollToSlide: (i: number) => void;
};

type CarouselStateCtx = {
  index: number;
  count: number;
};

const CarouselActionsContext = createContext<CarouselActionsCtx | null>(null);
const CarouselStateContext = createContext<CarouselStateCtx | null>(null);

const useCarouselActions = (): CarouselActionsCtx => {
  const ctx = useContext(CarouselActionsContext);
  if (!ctx) {
    throw new Error('Carousel parts must be used within Carousel');
  }
  return ctx;
};

const useCarouselState = (): CarouselStateCtx => {
  const ctx = useContext(CarouselStateContext);
  if (!ctx) {
    throw new Error('Carousel parts must be used within Carousel');
  }
  return ctx;
};

export interface CarouselProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export const Carousel = ({ className = '', children, ...props }: CarouselProps) => {
  const scrollRef = useRef<HTMLUListElement>(null);
  const targetIndexRef = useRef<number | null>(null);
  const [index, setIndexState] = useState(0);
  const [count, setCountState] = useState(0);
  const clampedIndex = count > 0 ? Math.min(index, count - 1) : 0;

  if (clampedIndex !== index) {
    setIndexState(clampedIndex);
  }

  const setIndex = useCallback((next: number) => {
    setIndexState(prev => (prev === next ? prev : next));
  }, []);
  const setCount = useCallback((next: number) => {
    setCountState(prev => (prev === next ? prev : next));
  }, []);

  const scrollToSlide = useCallback(
    (nextIndex: number) => {
      const el = scrollRef.current;
      targetIndexRef.current = nextIndex;
      setIndexState(prev => (prev === nextIndex ? prev : nextIndex));
      if (!el) return;
      el.scrollTo({ left: nextIndex * el.clientWidth, behavior: 'smooth' });
    },
    []
  );

  const actions = useMemo(
    () => ({ scrollRef, targetIndexRef, setIndex, setCount, scrollToSlide }),
    [setIndex, setCount, scrollToSlide]
  );
  const state = useMemo(() => ({ index: clampedIndex, count }), [clampedIndex, count]);

  return (
    <CarouselActionsContext.Provider value={actions}>
      <CarouselStateContext.Provider value={state}>
        <div className={`${styles.root} ${className}`} role="region" aria-roledescription="carousel" {...props}>
          {children}
        </div>
      </CarouselStateContext.Provider>
    </CarouselActionsContext.Provider>
  );
};

Carousel.displayName = 'Carousel';

export const CarouselViewport = ({
  className = '',
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) => (
  <div className={`${styles.viewport} ${className}`} {...props}>
    {children}
  </div>
);

CarouselViewport.displayName = 'CarouselViewport';

export const CarouselContent = ({
  className = '',
  children,
  ...props
}: HTMLAttributes<HTMLUListElement>) => {
  const { scrollRef, targetIndexRef, setIndex, setCount } = useCarouselActions();
  const childCount = Children.count(children);

  useEffect(() => {
    setCount(childCount);
  }, [childCount, setCount]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCount(el.children.length);
    let rafId = 0;
    const clearProgrammaticTarget = () => {
      targetIndexRef.current = null;
    };
    const onScroll = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const w = el.clientWidth || 1;
        const pendingTarget = targetIndexRef.current;
        if (pendingTarget !== null) {
          if (Math.abs(el.scrollLeft - pendingTarget * w) <= 2) {
            targetIndexRef.current = null;
            setIndex(pendingTarget);
          }
          return;
        }
        setIndex(Math.round(el.scrollLeft / w));
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('wheel', clearProgrammaticTarget, { passive: true });
    el.addEventListener('pointerdown', clearProgrammaticTarget, { passive: true });
    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('wheel', clearProgrammaticTarget);
      el.removeEventListener('pointerdown', clearProgrammaticTarget);
    };
  }, [scrollRef, targetIndexRef, setIndex, setCount]);

  return (
    <ul ref={scrollRef} className={`${styles.content} ${className}`} {...props}>
      {children}
    </ul>
  );
};

CarouselContent.displayName = 'CarouselContent';

export const CarouselItem = ({
  className = '',
  children,
  ...props
}: HTMLAttributes<HTMLLIElement>) => (
  <li className={`${styles.item} ${className}`} role="group" aria-roledescription="slide" {...props}>
    {children}
  </li>
);

CarouselItem.displayName = 'CarouselItem';

export const CarouselPrevious = ({
  className = '',
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) => {
  const { targetIndexRef, scrollToSlide } = useCarouselActions();
  const { index } = useCarouselState();

  const go = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      onClick?.(e);
      if (e.defaultPrevented) return;
      const base = targetIndexRef.current ?? index;
      scrollToSlide(Math.max(0, base - 1));
    },
    [onClick, targetIndexRef, index, scrollToSlide]
  );

  return (
    <button
      type="button"
      className={`${styles.control} ${styles.previous} ${className}`}
      aria-label="Previous slide"
      disabled={index <= 0}
      {...props}
      onClick={go}
    >
      <ChevronLeft size={16} aria-hidden />
    </button>
  );
};

CarouselPrevious.displayName = 'CarouselPrevious';

export const CarouselNext = ({
  className = '',
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) => {
  const { targetIndexRef, scrollToSlide } = useCarouselActions();
  const { index, count } = useCarouselState();

  const go = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      onClick?.(e);
      if (e.defaultPrevented || count <= 0) return;
      const base = targetIndexRef.current ?? index;
      scrollToSlide(Math.min(count - 1, base + 1));
    },
    [onClick, targetIndexRef, index, count, scrollToSlide]
  );

  return (
    <button
      type="button"
      className={`${styles.control} ${styles.next} ${className}`}
      aria-label="Next slide"
      disabled={index >= count - 1}
      {...props}
      onClick={go}
    >
      <ChevronRight size={16} aria-hidden />
    </button>
  );
};

CarouselNext.displayName = 'CarouselNext';

export const CarouselDots = ({ className = '' }: { className?: string }) => {
  const { scrollToSlide } = useCarouselActions();
  const { index, count } = useCarouselState();

  if (count <= 1) return null;

  return (
    <ul className={`${styles.dots} ${className}`} aria-label="Slide pagination">
      {Array.from({ length: count }, (_, i) => (
        <li key={i}>
          <button
            type="button"
            className={styles.dot}
            data-active={i === index ? 'true' : 'false'}
            aria-label={`Go to slide ${i + 1}`}
            aria-current={i === index ? 'true' : undefined}
            onClick={() => scrollToSlide(i)}
          />
        </li>
      ))}
    </ul>
  );
};

CarouselDots.displayName = 'CarouselDots';

export const CarouselSlide = ({
  className = '',
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) => (
  <div className={`${styles.slide} ${className}`} {...props}>
    {children}
  </div>
);

CarouselSlide.displayName = 'CarouselSlide';
