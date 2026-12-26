import { forwardRef, type HTMLAttributes } from 'react';
import styles from './Progress.module.scss';

export interface ProgressProps extends HTMLAttributes<HTMLDivElement> {
  value?: number;
  max?: number;
}

export const Progress = forwardRef<HTMLDivElement, ProgressProps>(
  ({ value = 0, max = 100, className, ...props }, ref) => {
    const safeMax = Number.isFinite(max) && max > 0 ? max : 100;
    const clampedValue = Math.min(Math.max(Number.isFinite(value) ? value : 0, 0), max > 0 ? max : 0);
    const percentage = max > 0 ? Math.min(Math.max((clampedValue / safeMax) * 100, 0), 100) : 0;

    return (
      <div
        ref={ref}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={clampedValue}
        className={`${styles.progress} ${className || ''}`}
        {...props}
      >
        <div
          className={styles.indicator}
          style={{ transform: `translateX(-${100 - percentage}%)` }}
        />
      </div>
    );
  }
);

Progress.displayName = 'Progress';
