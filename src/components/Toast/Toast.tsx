import {
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type FC,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { prefersReducedMotion } from '../../lib/prefersReducedMotion';
import styles from './Toast.module.scss';

export interface ToastProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'destructive';
  duration?: number;
  onClose?: () => void;
}

export type ToastPosition = 'top-center' | 'top-right' | 'bottom-right' | 'bottom-center';

interface Toast {
  id: string;
  title?: string;
  description?: string;
  variant?: 'default' | 'destructive';
  duration?: number;
  position?: ToastPosition;
  closing?: boolean;
}

interface ToastContextType {
  toasts: Toast[];
  addToast: (toast: Omit<Toast, 'id'>) => void;
  removeToast: (id: string) => void;
}

interface ToastActionsContextType {
  addToast: (toast: Omit<Toast, 'id'>) => void;
  removeToast: (id: string) => void;
}

interface ToastStore {
  subscribe: (listener: () => void) => () => void;
  getToasts: () => Toast[];
  addToast: (toast: Omit<Toast, 'id'>) => void;
  removeToast: (id: string) => void;
  setPointerPaused: (id: string, paused: boolean) => void;
  setFocusPaused: (id: string, paused: boolean) => void;
  dispose: () => void;
}

const DEFAULT_TOAST_DURATION = 5000;
const TOAST_EXIT_MS = 160;
const MAX_TIMEOUT_MS = 2_147_483_647;
let nextToastSeq = 0;

const createToastId = (): string => {
  nextToastSeq += 1;
  return `toast-${nextToastSeq}`;
};

const createToastStore = (): ToastStore => {
  let toasts: Toast[] = [];
  const listeners = new Set<() => void>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const exitTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const remainingMs = new Map<string, { remaining: number; startedAt: number }>();
  const pointerPaused = new Set<string>();
  const focusPaused = new Set<string>();

  const emit = (): void => {
    listeners.forEach((listener) => listener());
  };

  const clearTimer = (id: string): void => {
    const timer = timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      timers.delete(id);
    }
  };

  const clearExitTimer = (id: string): void => {
    const timer = exitTimers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      exitTimers.delete(id);
    }
  };

  const finalizeRemove = (id: string): void => {
    clearTimer(id);
    clearExitTimer(id);
    remainingMs.delete(id);
    pointerPaused.delete(id);
    focusPaused.delete(id);
    if (!toasts.some((toast) => toast.id === id)) {
      return;
    }
    toasts = toasts.filter((toast) => toast.id !== id);
    emit();
  };

  const removeToast = (id: string): void => {
    const target = toasts.find((toast) => toast.id === id);
    if (!target || target.closing) {
      return;
    }

    clearTimer(id);
    remainingMs.delete(id);
    pointerPaused.delete(id);
    focusPaused.delete(id);

    if (prefersReducedMotion()) {
      finalizeRemove(id);
      return;
    }

    toasts = toasts.map((toast) => (toast.id === id ? { ...toast, closing: true } : toast));
    emit();
    exitTimers.set(
      id,
      setTimeout(() => {
        finalizeRemove(id);
      }, TOAST_EXIT_MS),
    );
  };

  const scheduleDismiss = (id: string, duration: number): void => {
    if (duration <= 0 || !Number.isFinite(duration)) {
      return;
    }

    const safeDuration = Math.min(duration, MAX_TIMEOUT_MS);
    clearTimer(id);
    remainingMs.set(id, { remaining: safeDuration, startedAt: Date.now() });
    timers.set(
      id,
      setTimeout(() => {
        removeToast(id);
      }, safeDuration),
    );
  };

  const pauseToast = (id: string): void => {
    const meta = remainingMs.get(id);
    if (!meta || !timers.has(id)) {
      return;
    }
    clearTimer(id);
    const elapsed = Date.now() - meta.startedAt;
    remainingMs.set(id, {
      remaining: Math.max(400, meta.remaining - elapsed),
      startedAt: Date.now(),
    });
  };

  const resumeToastIfIdle = (id: string): void => {
    if (pointerPaused.has(id) || focusPaused.has(id)) {
      return;
    }
    const meta = remainingMs.get(id);
    const target = toasts.find((toast) => toast.id === id);
    if (!meta || !target || target.closing || timers.has(id)) {
      return;
    }
    scheduleDismiss(id, meta.remaining);
  };

  const setPointerPaused = (id: string, paused: boolean): void => {
    if (paused) {
      pointerPaused.add(id);
      pauseToast(id);
    } else {
      pointerPaused.delete(id);
      resumeToastIfIdle(id);
    }
  };

  const setFocusPaused = (id: string, paused: boolean): void => {
    if (paused) {
      focusPaused.add(id);
      pauseToast(id);
    } else {
      focusPaused.delete(id);
      resumeToastIfIdle(id);
    }
  };

  const addToast = (toast: Omit<Toast, 'id'>): void => {
    const id = createToastId();
    toasts = [...toasts, { ...toast, id }];
    emit();
    scheduleDismiss(id, toast.duration ?? DEFAULT_TOAST_DURATION);
  };

  const dispose = (): void => {
    timers.forEach((timer) => clearTimeout(timer));
    timers.clear();
    exitTimers.forEach((timer) => clearTimeout(timer));
    exitTimers.clear();
    remainingMs.clear();
    pointerPaused.clear();
    focusPaused.clear();
    toasts = [];
    listeners.clear();
  };

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getToasts: () => toasts,
    addToast,
    removeToast,
    setPointerPaused,
    setFocusPaused,
    dispose,
  };
};

const ToastActionsContext = createContext<ToastActionsContextType | undefined>(undefined);
const ToastStoreContext = createContext<ToastStore | undefined>(undefined);

// eslint-disable-next-line react-refresh/only-export-components
export const useToastActions = (): ToastActionsContextType => {
  const actions = useContext(ToastActionsContext);
  if (!actions) {
    throw new Error('useToastActions must be used within ToastProvider');
  }
  return actions;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = (): ToastContextType => {
  const actions = useContext(ToastActionsContext);
  const store = useContext(ToastStoreContext);

  if (!actions || !store) {
    throw new Error('useToast must be used within ToastProvider');
  }

  const toasts = useSyncExternalStore(store.subscribe, store.getToasts, store.getToasts);

  return useMemo(
    (): ToastContextType => ({
      toasts,
      addToast: actions.addToast,
      removeToast: actions.removeToast,
    }),
    [actions, toasts],
  );
};

export const ToastProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const [store] = useState(() => createToastStore());

  const actions = useMemo(
    () => ({
      addToast: (toast: Omit<Toast, 'id'>) => store.addToast(toast),
      removeToast: (id: string) => store.removeToast(id),
    }),
    [store],
  );

  useEffect(() => () => store.dispose(), [store]);

  return (
    <ToastStoreContext.Provider value={store}>
      <ToastActionsContext.Provider value={actions}>
        {children}
        <ToastViewport />
      </ToastActionsContext.Provider>
    </ToastStoreContext.Provider>
  );
};

export const ToastViewport: FC = () => {
  const store = useContext(ToastStoreContext);
  if (!store) {
    throw new Error('ToastViewport must be used within ToastProvider');
  }

  const toasts = useSyncExternalStore(store.subscribe, store.getToasts, store.getToasts);

  const toastsByPosition = toasts.reduce(
    (acc, toast) => {
      const position = toast.position ?? 'bottom-right';
      if (!acc[position]) {
        acc[position] = [];
      }
      acc[position].push(toast);
      return acc;
    },
    {} as Record<ToastPosition, Toast[]>,
  );

  return (
    <>
      {Object.entries(toastsByPosition).map(([position, positionToasts]) => (
        <div
          key={position}
          className={`${styles.toastViewport} ${styles[`viewport--${position}`]}`}
        >
          {positionToasts.map((toast) => (
            <ToastItem
              key={toast.id}
              variant={toast.variant}
              position={toast.position}
              data-state={toast.closing ? 'closing' : 'open'}
              onPointerEnter={() => store.setPointerPaused(toast.id, true)}
              onPointerLeave={() => store.setPointerPaused(toast.id, false)}
              onFocus={() => store.setFocusPaused(toast.id, true)}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  store.setFocusPaused(toast.id, false);
                }
              }}
              onClose={() => store.removeToast(toast.id)}
            >
              {toast.title ? <ToastTitle>{toast.title}</ToastTitle> : null}
              {toast.description ? <ToastDescription>{toast.description}</ToastDescription> : null}
            </ToastItem>
          ))}
        </div>
      ))}
    </>
  );
};

interface ToastItemProps extends ToastProps {
  position?: ToastPosition;
}

export const ToastItem = forwardRef<HTMLDivElement, ToastItemProps>(
  (
    {
      className = '',
      variant = 'default',
      position = 'bottom-right',
      onClose,
      children,
      ...props
    },
    ref,
  ) => {
    const isDestructive = variant === 'destructive';
    const positionClass = styles[`toast--${position}`];

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
      if (event.key === 'Escape' && onClose) {
        event.preventDefault();
        onClose();
      }
    };

    return (
      <div
        ref={ref}
        className={`${styles.toast} ${styles[`toast--${variant}`]} ${positionClass} ${className}`}
        onKeyDown={handleKeyDown}
        {...props}
      >
        <div
          className={styles.toastContent}
          role={isDestructive ? 'alert' : 'status'}
          aria-live={isDestructive ? 'assertive' : 'polite'}
          aria-atomic="true"
        >
          {children}
        </div>
        {onClose ? (
          <button
            type="button"
            className={styles.toastClose}
            onClick={onClose}
            aria-label="Close"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 15 15"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              focusable="false"
            >
              <path
                d="M11.7816 4.03157C12.0062 3.80702 12.0062 3.44295 11.7816 3.2184C11.5571 2.99385 11.193 2.99385 10.9685 3.2184L7.50005 6.68682L4.03164 3.2184C3.80708 2.99385 3.44301 2.99385 3.21846 3.2184C2.99391 3.44295 2.99391 3.80702 3.21846 4.03157L6.68688 7.49999L3.21846 10.9684C2.99391 11.193 2.99391 11.557 3.21846 11.7816C3.44301 12.0061 3.80708 12.0061 4.03164 11.7816L7.50005 8.31316L10.9685 11.7816C11.193 12.0061 11.5571 12.0061 11.7816 11.7816C12.0062 11.557 12.0062 11.193 11.7816 10.9684L8.31322 7.49999L11.7816 4.03157Z"
                fill="currentColor"
              />
            </svg>
          </button>
        ) : null}
      </div>
    );
  },
);

ToastItem.displayName = 'ToastItem';

export const ToastTitle = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className = '', ...props }, ref) => {
    return <div ref={ref} className={`${styles.toastTitle} ${className}`} {...props} />;
  },
);

ToastTitle.displayName = 'ToastTitle';

export const ToastDescription = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className = '', ...props }, ref) => {
    return <div ref={ref} className={`${styles.toastDescription} ${className}`} {...props} />;
  },
);

ToastDescription.displayName = 'ToastDescription';
