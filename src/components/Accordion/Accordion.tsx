import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../Collapsible/Collapsible';
import styles from './Accordion.module.scss';

type AccordionContextValue = {
  type: 'single' | 'multiple';
  value: string | string[] | undefined;
  onItemOpen: (itemValue: string, open: boolean) => void;
};

const AccordionContext = createContext<AccordionContextValue | null>(null);

const useAccordionContext = (component: string): AccordionContextValue => {
  const ctx = useContext(AccordionContext);
  if (!ctx) {
    throw new Error(`${component} must be used within <Accordion>`);
  }
  return ctx;
};

type ItemContextValue = { value: string };
const ItemContext = createContext<ItemContextValue | null>(null);

export interface AccordionProps extends HTMLAttributes<HTMLDivElement> {
  type?: 'single' | 'multiple';
  value?: string | string[];
  defaultValue?: string | string[];
  onValueChange?: (value: string | string[] | undefined) => void;
  collapsible?: boolean;
  children: ReactNode;
}

export const Accordion = (rawProps: AccordionProps) => {
  const isControlled = Object.prototype.hasOwnProperty.call(rawProps, 'value');
  const {
    type = 'single',
    value: valueControlled,
    defaultValue,
    onValueChange,
    collapsible = true,
    className = '',
    children,
    ...props
  } = rawProps;

  const [internal, setInternal] = useState<string | string[] | undefined>(() => {
    if (type === 'multiple') {
      if (Array.isArray(defaultValue)) return defaultValue;
      if (typeof defaultValue === 'string') return [defaultValue];
      return [];
    }
    return typeof defaultValue === 'string' ? defaultValue : undefined;
  });

  const value = isControlled ? valueControlled : internal;
  const valueRef = useRef(value);
  const onValueChangeRef = useRef(onValueChange);

  useLayoutEffect(() => {
    valueRef.current = value;
    onValueChangeRef.current = onValueChange;
  }, [value, onValueChange]);

  const onItemOpen = useCallback(
    (itemValue: string, nextOpen: boolean) => {
      const currentVal = valueRef.current;
      if (type === 'single') {
        const current = typeof currentVal === 'string' ? currentVal : undefined;
        let next: string | undefined;
        if (nextOpen) {
          next = itemValue;
        } else if (collapsible && current === itemValue) {
          next = undefined;
        } else {
          next = current;
        }
        if (!isControlled) {
          valueRef.current = next;
          setInternal(next);
        }
        onValueChangeRef.current?.(next);
        return;
      }

      const list = Array.isArray(currentVal)
        ? [...currentVal]
        : typeof currentVal === 'string'
          ? [currentVal]
          : [];
      const nextList = nextOpen
        ? list.includes(itemValue)
          ? list
          : [...list, itemValue]
        : list.filter(v => v !== itemValue);
      if (!isControlled) {
        valueRef.current = nextList;
        setInternal(nextList);
      }
      onValueChangeRef.current?.(nextList);
    },
    [type, isControlled, collapsible]
  );

  const ctx = useMemo(() => ({ type, value, onItemOpen }), [type, value, onItemOpen]);

  return (
    <AccordionContext.Provider value={ctx}>
      <div className={`${styles.accordion} ${className}`} {...props}>
        {children}
      </div>
    </AccordionContext.Provider>
  );
};

export interface AccordionItemProps extends HTMLAttributes<HTMLDivElement> {
  value: string;
}

export const AccordionItem = ({ value: itemValue, className = '', children, ...props }: AccordionItemProps) => {
  const { type, value, onItemOpen } = useAccordionContext('AccordionItem');

  const open =
    type === 'single'
      ? value === itemValue
      : Array.isArray(value) && value.includes(itemValue);

  const itemCtx = useMemo(() => ({ value: itemValue }), [itemValue]);
  const handleOpenChange = useCallback(
    (next: boolean) => onItemOpen(itemValue, next),
    [onItemOpen, itemValue]
  );

  return (
    <ItemContext.Provider value={itemCtx}>
      <Collapsible
        open={open}
        onOpenChange={handleOpenChange}
        className={`${styles.item} ${className}`}
        {...props}
      >
        {children}
      </Collapsible>
    </ItemContext.Provider>
  );
};

export type AccordionTriggerProps = ButtonHTMLAttributes<HTMLButtonElement>;

export const AccordionTrigger = ({ className = '', children, ...props }: AccordionTriggerProps) => {
  const ctx = useContext(ItemContext);
  if (!ctx) {
    throw new Error('AccordionTrigger must be inside AccordionItem');
  }

  const accordion = useAccordionContext('AccordionTrigger');
  const open =
    accordion.type === 'single'
      ? accordion.value === ctx.value
      : Array.isArray(accordion.value) && accordion.value.includes(ctx.value);

  return (
    <CollapsibleTrigger className={`${styles.trigger} ${className}`} {...props}>
      <span className={styles.triggerLabel}>{children}</span>
      <ChevronIcon className={`${styles.chevron} ${open ? styles.chevronOpen : ''}`} />
    </CollapsibleTrigger>
  );
};

export type AccordionContentProps = HTMLAttributes<HTMLDivElement>;

export const AccordionContent = ({ className = '', children, ...props }: AccordionContentProps) => {
  return (
    <CollapsibleContent className={`${styles.content} ${className}`} {...props}>
      {children}
    </CollapsibleContent>
  );
};

const ChevronIcon = ({ className }: { className?: string }) => {
  return (
    <svg
      className={className}
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
};
