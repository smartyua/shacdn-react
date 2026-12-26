/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { prefersReducedMotion } from '../../lib/prefersReducedMotion';

export type ModalVariant = 'dialog' | 'alertdialog' | 'drawer';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let scrollLockCount = 0;
let previousBodyOverflow = '';

const lockBodyScroll = (): void => {
  if (scrollLockCount === 0) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  scrollLockCount += 1;
};

const unlockBodyScroll = (): void => {
  scrollLockCount = Math.max(0, scrollLockCount - 1);
  if (scrollLockCount === 0) {
    document.body.style.overflow = previousBodyOverflow;
  }
};

export const useBodyScrollLock = (enabled: boolean): void => {
  useEffect(() => {
    if (!enabled) {
      return;
    }
    lockBodyScroll();
    return () => unlockBodyScroll();
  }, [enabled]);
};

type InertRegistryEntry = {
  count: number;
  ariaHidden: string | null;
  inert: boolean;
};

const outsideInertRegistry = new Map<Element, InertRegistryEntry>();

const applyOutsideInert = (portalContainer: HTMLElement): Element[] => {
  const affected: Element[] = [];

  Array.from(document.body.children).forEach(child => {
    if (child === portalContainer || child.contains(portalContainer)) {
      return;
    }
    if (
      child.hasAttribute('data-shacdn-modal-layer') ||
      child.hasAttribute('data-positioned')
    ) {
      return;
    }

    const el = child as HTMLElement;
    const existing = outsideInertRegistry.get(child);
    if (existing) {
      existing.count += 1;
    } else {
      outsideInertRegistry.set(child, {
        count: 1,
        ariaHidden: el.getAttribute('aria-hidden'),
        inert: el.inert,
      });
      el.setAttribute('aria-hidden', 'true');
      el.inert = true;
    }
    affected.push(child);
  });

  return affected;
};

const restoreOutsideInert = (affected: Element[]): void => {
  affected.forEach(element => {
    const entry = outsideInertRegistry.get(element);
    if (!entry) return;
    entry.count -= 1;
    if (entry.count <= 0) {
      outsideInertRegistry.delete(element);
      const el = element as HTMLElement;
      if (entry.ariaHidden === null) {
        el.removeAttribute('aria-hidden');
      } else {
        el.setAttribute('aria-hidden', entry.ariaHidden);
      }
      el.inert = entry.inert;
    }
  });
};

export const useOutsideInert = (enabled: boolean, portalRef: RefObject<HTMLElement | null>): void => {
  useLayoutEffect(() => {
    if (!enabled) {
      return;
    }
    const portalContainer = portalRef.current;
    if (!portalContainer) {
      return;
    }

    const restored = applyOutsideInert(portalContainer);
    return () => restoreOutsideInert(restored);
  }, [enabled, portalRef]);
};

export interface UseControllableOpenOptions {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export const useControllableOpen = ({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
}: UseControllableOpenOptions) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : uncontrolledOpen;

  const setOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(next);
      }
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange]
  );

  return { open, setOpen };
};

export interface ModalContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  requestClose: () => void;
  variant: ModalVariant;
  instant: boolean;
  defaultTitleId: string;
  defaultDescriptionId: string;
  titleId: string | null;
  descriptionId: string | null;
  registerTitleId: (id: string | null) => void;
  registerDescriptionId: (id: string | null) => void;
  contentRef: RefObject<HTMLDivElement | null>;
  portalRef: RefObject<HTMLDivElement | null>;
  dismissOnOverlayClick: boolean;
  dismissOnEscape: boolean;
  preferCancelFocus: boolean;
  setOnCloseCallback: (callback: (() => void) | undefined) => void;
  layerSlot: string;
}

const ModalContext = createContext<ModalContextValue | null>(null);

export const useModalContext = (): ModalContextValue => {
  const ctx = useContext(ModalContext);
  if (!ctx) {
    throw new Error('Modal components must be used within Dialog, Drawer, or AlertDialog');
  }
  return ctx;
};

export const useOptionalModalContext = (): ModalContextValue | null => useContext(ModalContext);

const getFocusableElements = (container: HTMLElement): HTMLElement[] =>
  Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    el => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true'
  );

const getInitialFocusTarget = (
  container: HTMLElement,
  preferCancelFocus: boolean
): HTMLElement | null => {
  if (preferCancelFocus) {
    const cancel = container.querySelector<HTMLElement>('[data-slot="alert-dialog-cancel"]');
    if (cancel && !cancel.hasAttribute('disabled')) {
      return cancel;
    }
  }
  const focusables = getFocusableElements(container);
  if (focusables.length > 0) {
    return focusables[0];
  }
  if (container.tabIndex < 0) {
    container.tabIndex = -1;
  }
  return container;
};

const activeFocusTrapStack: Array<RefObject<HTMLDivElement | null>> = [];
const activeModalEscapeStack: Array<() => void> = [];
let modalEscapeAttached = false;

const onModalEscapeKeyDown = (event: KeyboardEvent): void => {
  if (event.key !== 'Escape' || event.defaultPrevented) {
    return;
  }
  const topHandler = activeModalEscapeStack[activeModalEscapeStack.length - 1];
  if (topHandler) {
    event.preventDefault();
    topHandler();
  }
};

const syncModalEscapeListener = (): void => {
  if (typeof document === 'undefined') return;
  const shouldAttach = activeModalEscapeStack.length > 0;
  if (shouldAttach && !modalEscapeAttached) {
    document.addEventListener('keydown', onModalEscapeKeyDown);
    modalEscapeAttached = true;
  } else if (!shouldAttach && modalEscapeAttached) {
    document.removeEventListener('keydown', onModalEscapeKeyDown);
    modalEscapeAttached = false;
  }
};

export const useModalFocus = (
  open: boolean,
  contentRef: RefObject<HTMLDivElement | null>,
  preferCancelFocus: boolean
): void => {
  const initialFocusAppliedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      initialFocusAppliedRef.current = false;
      return;
    }
    if (initialFocusAppliedRef.current) {
      return;
    }

    const container = contentRef.current;
    if (!container) {
      return;
    }

    const target = getInitialFocusTarget(container, preferCancelFocus);
    target?.focus({ preventScroll: true });
    initialFocusAppliedRef.current = true;
  }, [open, contentRef, preferCancelFocus]);

  useEffect(() => {
    if (!open) {
      return;
    }

    activeFocusTrapStack.push(contentRef);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') {
        return;
      }
      if (activeFocusTrapStack[activeFocusTrapStack.length - 1] !== contentRef) {
        return;
      }

      const container = contentRef.current;
      if (!container) {
        return;
      }

      const active = document.activeElement as HTMLElement | null;
      if (active && !container.contains(active) && active.closest?.('[data-positioned="true"]')) {
        return;
      }

      const focusables = getFocusableElements(container);
      if (focusables.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (event.shiftKey) {
        if (active === first || !active || !container.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !active || !container.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      const idx = activeFocusTrapStack.lastIndexOf(contentRef);
      if (idx !== -1) activeFocusTrapStack.splice(idx, 1);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, contentRef]);
};

export const useModalDismiss = (
  open: boolean,
  requestClose: () => void,
  dismissOnEscape: boolean
): void => {
  const requestCloseRef = useRef(requestClose);

  useEffect(() => {
    requestCloseRef.current = requestClose;
  }, [requestClose]);

  useEffect(() => {
    if (!open || !dismissOnEscape) {
      return;
    }

    const handler = () => requestCloseRef.current();
    activeModalEscapeStack.push(handler);
    syncModalEscapeListener();

    return () => {
      const idx = activeModalEscapeStack.lastIndexOf(handler);
      if (idx !== -1) activeModalEscapeStack.splice(idx, 1);
      syncModalEscapeListener();
    };
  }, [open, dismissOnEscape]);
};

let activeRestoreModalCount = 0;
let sharedPreModalFocus: HTMLElement | null = null;

export const useRestoreFocusOnClose = (open: boolean): void => {
  useLayoutEffect(() => {
    if (!open) {
      return undefined;
    }

    if (activeRestoreModalCount === 0) {
      const current = document.activeElement as HTMLElement | null;
      if (
        current &&
        current !== document.body &&
        !current.closest?.('[data-shacdn-modal-layer]')
      ) {
        sharedPreModalFocus = current;
      }
    }
    activeRestoreModalCount += 1;

    return () => {
      activeRestoreModalCount = Math.max(0, activeRestoreModalCount - 1);
      if (activeRestoreModalCount === 0) {
        const toRestore = sharedPreModalFocus;
        sharedPreModalFocus = null;
        if (toRestore && document.contains(toRestore)) {
          toRestore.focus({ preventScroll: true });
        }
      }
    };
  }, [open]);
};

export interface ModalProviderProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  variant?: ModalVariant;
  instant?: boolean;
  dismissOnOverlayClick?: boolean;
  dismissOnEscape?: boolean;
  preferCancelFocus?: boolean;
  layerSlot?: string;
  children: ReactNode;
}

export const ModalProvider = ({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  variant = 'dialog',
  instant = false,
  dismissOnOverlayClick = true,
  dismissOnEscape = true,
  preferCancelFocus = false,
  layerSlot = 'dialog',
  children,
}: ModalProviderProps) => {
  const { open, setOpen } = useControllableOpen({ open: openProp, defaultOpen, onOpenChange });
  const contentRef = useRef<HTMLDivElement | null>(null);
  const portalRef = useRef<HTMLDivElement | null>(null);
  const baseId = useId();
  const defaultTitleId = `${baseId}-title`;
  const defaultDescriptionId = `${baseId}-description`;
  const [titleId, setTitleId] = useState<string | null>(null);
  const [descriptionId, setDescriptionId] = useState<string | null>(null);
  const onCloseCallbackRef = useRef<(() => void) | undefined>(undefined);

  const registerTitleId = useCallback((id: string | null) => {
    setTitleId(id);
  }, []);

  const registerDescriptionId = useCallback((id: string | null) => {
    setDescriptionId(id);
  }, []);

  const setOnCloseCallback = useCallback((callback: (() => void) | undefined) => {
    onCloseCallbackRef.current = callback;
  }, []);

  const requestClose = useCallback(() => {
    setOpen(false);
    onCloseCallbackRef.current?.();
  }, [setOpen]);

  useBodyScrollLock(open);
  useRestoreFocusOnClose(open);

  const value = useMemo(
    (): ModalContextValue => ({
      open,
      setOpen,
      requestClose,
      variant,
      instant,
      defaultTitleId,
      defaultDescriptionId,
      titleId,
      descriptionId,
      registerTitleId,
      registerDescriptionId,
      contentRef,
      portalRef,
      dismissOnOverlayClick,
      dismissOnEscape,
      preferCancelFocus,
      setOnCloseCallback,
      layerSlot,
    }),
    [
      open,
      setOpen,
      requestClose,
      variant,
      instant,
      defaultTitleId,
      defaultDescriptionId,
      titleId,
      descriptionId,
      registerTitleId,
      registerDescriptionId,
      dismissOnOverlayClick,
      dismissOnEscape,
      preferCancelFocus,
      setOnCloseCallback,
      layerSlot,
    ]
  );

  return <ModalContext.Provider value={value}>{children}</ModalContext.Provider>;
};

export interface ModalPortalProps {
  children: ReactNode;
  className?: string;
}

export const ModalPortal = ({ children, className = '' }: ModalPortalProps) => {
  const { open, portalRef, layerSlot, variant, instant } = useModalContext();
  const [exiting, setExiting] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open && !instant && !prefersReducedMotion()) {
      setExiting(true);
    } else if (open) {
      setExiting(false);
    }
  }

  useOutsideInert(open, portalRef);

  useEffect(() => {
    if (!exiting) return undefined;
    const duration = variant === 'drawer' ? 160 : 120;
    const timer = window.setTimeout(() => setExiting(false), duration);
    return () => window.clearTimeout(timer);
  }, [exiting, variant]);

  if ((!open && !exiting) || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      ref={portalRef}
      className={className}
      data-shacdn-modal-layer
      data-slot={layerSlot}
      data-state={open ? 'open' : 'closed'}
      data-instant={instant ? 'true' : undefined}
      aria-hidden={!open ? true : undefined}
      inert={!open ? true : undefined}
      style={!open ? { pointerEvents: 'none' } : undefined}
    >
      {children}
    </div>,
    document.body
  );
};

export const useModalTitle = (customId?: string): string => {
  const { defaultTitleId, registerTitleId } = useModalContext();
  const resolvedId = customId ?? defaultTitleId;

  useLayoutEffect(() => {
    registerTitleId(resolvedId);
    return () => registerTitleId(null);
  }, [resolvedId, registerTitleId]);

  return resolvedId;
};

export const useModalDescription = (customId?: string): string => {
  const { defaultDescriptionId, registerDescriptionId } = useModalContext();
  const resolvedId = customId ?? defaultDescriptionId;

  useLayoutEffect(() => {
    registerDescriptionId(resolvedId);
    return () => registerDescriptionId(null);
  }, [resolvedId, registerDescriptionId]);

  return resolvedId;
};
