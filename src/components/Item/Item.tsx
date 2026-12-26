import { type HTMLAttributes, forwardRef } from 'react';
import styles from './Item.module.scss';

export interface ItemProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'outline' | 'muted';
}

export const Item = forwardRef<HTMLDivElement, ItemProps>(
  ({ variant = 'default', className = '', ...props }, ref) => (
    <div
      ref={ref}
      data-slot="item"
      data-variant={variant}
      className={`${styles.item} ${styles[variant]} ${className}`.trim()}
      {...props}
    />
  )
);
Item.displayName = 'Item';

export const ItemMedia = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className = '', ...props }, ref) => (
    <div ref={ref} className={`${styles.media} ${className}`} {...props} />
  )
);
ItemMedia.displayName = 'ItemMedia';

export const ItemContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className = '', ...props }, ref) => (
    <div ref={ref} className={`${styles.content} ${className}`} {...props} />
  )
);
ItemContent.displayName = 'ItemContent';

export const ItemTitle = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className = '', ...props }, ref) => (
    <div ref={ref} className={`${styles.title} ${className}`} {...props} />
  )
);
ItemTitle.displayName = 'ItemTitle';

export const ItemDescription = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className = '', ...props }, ref) => (
    <div ref={ref} className={`${styles.description} ${className}`} {...props} />
  )
);
ItemDescription.displayName = 'ItemDescription';
