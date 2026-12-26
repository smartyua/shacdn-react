import {
  cloneElement,
  createContext,
  forwardRef,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  composeRefs,
  FloatingPortal,
  mergeSlotProps,
  useFloatingPosition,
  type FloatingSide,
} from '../Floating/Floating';
import styles from './Tooltip.module.scss';

export interface TooltipProps {
  children: ReactNode;
}

export interface TooltipTriggerProps extends HTMLAttributes<HTMLElement> {
  children: ReactNode;
  asChild?: boolean;
}

export interface TooltipContentProps extends HTMLAttributes<HTMLDivElement> {
  side?: FloatingSide;
  sideOffset?: number;
}

export interface TooltipProviderProps {
  children: ReactNode;
  delayDuration?: number;
  skipDelayDuration?: number;
}

type TooltipProviderContextValue = {
  delayDuration: number;
  isWarm: () => boolean;
  notifyOpen: () => void;
  notifyClose: () => void;
};

const TooltipProviderContext = createContext<TooltipProviderContextValue | null>(null);

type TooltipContextValue = {
  open: boolean;
  instant: boolean;
  requestOpen: () => void;
  requestClose: () => void;
  triggerRef: RefObject<HTMLElement | null>;
};

const TooltipContext = createContext<TooltipContextValue | null>(null);

const useTooltip = (): TooltipContextValue => {
  const context = useContext(TooltipContext);
  if (!context) {
    throw new Error('Tooltip components must be used within Tooltip');
  }
  return context;
};

export const TooltipProvider = ({
  children,
  delayDuration = 0,
  skipDelayDuration = 300,
}: TooltipProviderProps) => {
  const warmRef = useRef(false);
  const warmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (warmTimerRef.current) clearTimeout(warmTimerRef.current);
    },
    []
  );

  const isWarm = useCallback(() => warmRef.current, []);

  const notifyOpen = useCallback(() => {
    if (warmTimerRef.current) {
      clearTimeout(warmTimerRef.current);
      warmTimerRef.current = null;
    }
    warmRef.current = true;
  }, []);

  const notifyClose = useCallback(() => {
    if (warmTimerRef.current) clearTimeout(warmTimerRef.current);
    warmTimerRef.current = setTimeout(() => {
      warmRef.current = false;
      warmTimerRef.current = null;
    }, skipDelayDuration);
  }, [skipDelayDuration]);

  const value = useMemo(
    () => ({ delayDuration, isWarm, notifyOpen, notifyClose }),
    [delayDuration, isWarm, notifyOpen, notifyClose]
  );

  return (
    <TooltipProviderContext.Provider value={value}>{children}</TooltipProviderContext.Provider>
  );
};

export const Tooltip = ({ children }: TooltipProps) => {
  const provider = useContext(TooltipProviderContext);
  const [open, setOpenState] = useState(false);
  const [instant, setInstant] = useState(false);
  const triggerRef = useRef<HTMLElement | null>(null);
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isOpenRef = useRef(false);
  const providerRef = useRef(provider);

  useEffect(() => {
    isOpenRef.current = open;
    providerRef.current = provider;
  }, [open, provider]);

  useEffect(
    () => () => {
      if (openTimerRef.current) clearTimeout(openTimerRef.current);
      if (isOpenRef.current) {
        providerRef.current?.notifyClose();
      }
    },
    []
  );

  const requestOpen = useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    const warm = provider?.isWarm() ?? false;
    const delay = warm ? 0 : (provider?.delayDuration ?? 0);
    if (delay <= 0) {
      setInstant(warm);
      setOpenState(true);
      provider?.notifyOpen();
    } else {
      openTimerRef.current = setTimeout(() => {
        setInstant(false);
        setOpenState(true);
        provider?.notifyOpen();
      }, delay);
    }
  }, [provider]);

  const requestClose = useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    setOpenState(prev => {
      if (prev) provider?.notifyClose();
      return false;
    });
  }, [provider]);

  const contextValue = useMemo(
    () => ({ open, instant, requestOpen, requestClose, triggerRef }),
    [open, instant, requestOpen, requestClose]
  );

  return (
    <TooltipContext.Provider value={contextValue}>
      {children}
    </TooltipContext.Provider>
  );
};

export const TooltipTrigger = forwardRef<HTMLElement, TooltipTriggerProps>(
  ({ children, asChild = false, ...restProps }, ref) => {
    const { requestOpen, requestClose, triggerRef } = useTooltip();

    const slotProps: Record<string, unknown> = {
      ...restProps,
      onMouseEnter: () => requestOpen(),
      onMouseLeave: () => requestClose(),
      onFocus: () => requestOpen(),
      onBlur: () => requestClose(),
    };

    if (isValidElement(children)) {
      const child = children as ReactElement<
        Record<string, unknown> & { ref?: RefObject<HTMLElement | null> }
      >;
      const childRef = child.props.ref;
      const mergedRef = (node: HTMLElement | null) => {
        composeRefs(ref, triggerRef, childRef)(node);
      };

      void asChild;
      // eslint-disable-next-line react-hooks/refs -- asChild ref merge runs on commit, not during render
      return cloneElement(child, {
        ...mergeSlotProps(slotProps, child.props),
        ref: mergedRef as unknown as RefObject<HTMLElement | null>,
      });
    }

    return (
      <span
        ref={composeRefs(ref as RefObject<HTMLSpanElement>, triggerRef as RefObject<HTMLSpanElement>)}
        style={{ display: 'inline-flex', ...restProps.style }}
        {...restProps}
        onMouseEnter={e => {
          restProps.onMouseEnter?.(e);
          requestOpen();
        }}
        onMouseLeave={e => {
          restProps.onMouseLeave?.(e);
          requestClose();
        }}
        onFocus={e => {
          restProps.onFocus?.(e);
          requestOpen();
        }}
        onBlur={e => {
          restProps.onBlur?.(e);
          requestClose();
        }}
      >
        {children}
      </span>
    );
  }
);

TooltipTrigger.displayName = 'TooltipTrigger';

type TooltipContentPositionedProps = TooltipContentProps;

const TooltipContentPositioned = ({
  className = '',
  side = 'top',
  sideOffset = 4,
  children,
  ...props
}: TooltipContentPositionedProps) => {
  const { triggerRef, instant } = useTooltip();
  const contentRef = useRef<HTMLDivElement>(null);

  const { style, floatingProps } = useFloatingPosition({
    anchorRef: triggerRef,
    floatingRef: contentRef,
    open: true,
    side,
    align: 'center',
    sideOffset,
  });

  return (
    <FloatingPortal>
      <div
        ref={contentRef}
        role="tooltip"
        data-slot="tooltip-content"
        data-instant={instant ? 'true' : undefined}
        className={`${styles.tooltipContent} ${styles[floatingProps['data-side']]} ${className}`}
        style={style}
        {...floatingProps}
        {...props}
      >
        {children}
      </div>
    </FloatingPortal>
  );
};

TooltipContentPositioned.displayName = 'TooltipContentPositioned';

export const TooltipContent = ({
  className = '',
  side = 'top',
  sideOffset = 4,
  children,
  ...props
}: TooltipContentProps) => {
  const { open } = useTooltip();

  if (!open) {
    return null;
  }

  return (
    <TooltipContentPositioned
      className={className}
      side={side}
      sideOffset={sideOffset}
      {...props}
    >
      {children}
    </TooltipContentPositioned>
  );
};

TooltipContent.displayName = 'TooltipContent';
