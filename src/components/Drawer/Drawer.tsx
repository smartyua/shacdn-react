import {
  Children,
  cloneElement,
  forwardRef,
  isValidElement,
  useEffect,
  type HTMLAttributes,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  ModalPortal,
  ModalProvider,
  useModalContext,
  useModalDescription,
  useModalDismiss,
  useModalFocus,
  useModalTitle,
  useOptionalModalContext,
} from '../Modal/modalLayer';
import styles from './Drawer.module.scss';

const composeRefs =
  <T,>(...refs: Array<React.Ref<T> | undefined>) =>
  (node: T | null) => {
    refs.forEach(ref => {
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        (ref as React.MutableRefObject<T | null>).current = node;
      }
    });
  };

export interface DrawerProps extends HTMLAttributes<HTMLDivElement> {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  side?: 'left' | 'right' | 'top' | 'bottom';
  children?: ReactNode;
}

export interface DrawerContentProps extends HTMLAttributes<HTMLDivElement> {
  onClose?: () => void;
  side?: 'left' | 'right' | 'top' | 'bottom';
}

export const Drawer = forwardRef<HTMLDivElement, DrawerProps>(
  ({ open, defaultOpen, onOpenChange, children, side, ...props }, ref) => (
    <ModalProvider
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
      variant="drawer"
      dismissOnOverlayClick
      dismissOnEscape
      layerSlot="drawer"
    >
      <div ref={ref} data-slot="drawer-root" {...props}>
        {Children.map(children, child => {
          if (isValidElement(child) && child.type === DrawerContent) {
            const contentChild = child as ReactElement<DrawerContentProps>;
            return cloneElement(contentChild, {
              side: contentChild.props.side ?? side ?? 'right',
            });
          }
          return child;
        })}
      </div>
    </ModalProvider>
  )
);

Drawer.displayName = 'Drawer';

export const DrawerOverlay = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className = '', onClick, ...props }, ref) => {
    const ctx = useOptionalModalContext();
    const dismissOnOverlayClick = ctx?.dismissOnOverlayClick ?? true;
    const requestClose = ctx?.requestClose;

    const handleClick = (event: MouseEvent<HTMLDivElement>) => {
      onClick?.(event);
      if (event.defaultPrevented || !dismissOnOverlayClick) {
        return;
      }
      requestClose?.();
    };

    return (
      <div
        ref={ref}
        className={`${styles.drawerOverlay} ${className}`}
        data-slot="drawer-overlay"
        onClick={handleClick}
        {...props}
      />
    );
  }
);

DrawerOverlay.displayName = 'DrawerOverlay';

export const DrawerContent = forwardRef<HTMLDivElement, DrawerContentProps>(
  ({ className = '', onClose, children, side = 'right', ...props }, ref) => {
    const {
      open,
      requestClose,
      contentRef,
      dismissOnEscape,
      preferCancelFocus,
      setOnCloseCallback,
      titleId,
      descriptionId,
      variant,
    } = useModalContext();

    useEffect(() => {
      setOnCloseCallback(onClose);
      return () => setOnCloseCallback(undefined);
    }, [onClose, setOnCloseCallback]);

    useModalFocus(open, contentRef, preferCancelFocus);
    useModalDismiss(open, requestClose, dismissOnEscape);

    const ariaProps: Record<string, string | boolean> = {
      role: variant === 'alertdialog' ? 'alertdialog' : 'dialog',
      'aria-modal': true,
    };
    if (titleId) {
      ariaProps['aria-labelledby'] = titleId;
    }
    if (descriptionId) {
      ariaProps['aria-describedby'] = descriptionId;
    }

    return (
      <ModalPortal className={styles.drawerRoot}>
        <DrawerOverlay />
        <div
          ref={composeRefs(ref, contentRef)}
          className={`${styles.drawerContent} ${styles[`drawerContent--${side}`]} ${className}`}
          data-slot="drawer-content"
          tabIndex={-1}
          {...ariaProps}
          {...props}
        >
          {children}
          {onClose && (
            <button
              type="button"
              className={styles.drawerClose}
              data-slot="drawer-close"
              onClick={() => requestClose()}
              aria-label="Close"
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 15 15"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M11.7816 4.03157C12.0062 3.80702 12.0062 3.44295 11.7816 3.2184C11.5571 2.99385 11.193 2.99385 10.9685 3.2184L7.50005 6.68682L4.03164 3.2184C3.80708 2.99385 3.44301 2.99385 3.21846 3.2184C2.99391 3.44295 2.99391 3.80702 3.21846 4.03157L6.68688 7.49999L3.21846 10.9684C2.99391 11.193 2.99391 11.557 3.21846 11.7816C3.44301 12.0061 3.80708 12.0061 4.03164 11.7816L7.50005 8.31316L10.9685 11.7816C11.193 12.0061 11.5571 12.0061 11.7816 11.7816C12.0062 11.557 12.0062 11.193 11.7816 10.9684L8.31322 7.49999L11.7816 4.03157Z"
                  fill="currentColor"
                />
              </svg>
            </button>
          )}
        </div>
      </ModalPortal>
    );
  }
);

DrawerContent.displayName = 'DrawerContent';

export const DrawerHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className = '', ...props }, ref) => (
    <div ref={ref} className={`${styles.drawerHeader} ${className}`} data-slot="drawer-header" {...props} />
  )
);

DrawerHeader.displayName = 'DrawerHeader';

export const DrawerFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className = '', ...props }, ref) => (
    <div ref={ref} className={`${styles.drawerFooter} ${className}`} data-slot="drawer-footer" {...props} />
  )
);

DrawerFooter.displayName = 'DrawerFooter';

export const DrawerTitle = forwardRef<HTMLHeadingElement, HTMLAttributes<HTMLHeadingElement>>(
  ({ className = '', id: idProp, ...props }, ref) => {
    const id = useModalTitle(idProp);

    return (
      <h2
        ref={ref}
        id={id}
        className={`${styles.drawerTitle} ${className}`}
        data-slot="drawer-title"
        {...props}
      />
    );
  }
);

DrawerTitle.displayName = 'DrawerTitle';

export const DrawerDescription = forwardRef<
  HTMLParagraphElement,
  HTMLAttributes<HTMLParagraphElement>
>(({ className = '', id: idProp, ...props }, ref) => {
  const id = useModalDescription(idProp);

  return (
    <p
      ref={ref}
      id={id}
      className={`${styles.drawerDescription} ${className}`}
      data-slot="drawer-description"
      {...props}
    />
  );
});

DrawerDescription.displayName = 'DrawerDescription';
