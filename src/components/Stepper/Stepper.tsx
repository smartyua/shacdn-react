import { forwardRef, useCallback, useState, type HTMLAttributes } from 'react';
import { Minus, Plus } from 'lucide-react';
import styles from './Stepper.module.scss';

export interface StepperProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
}

const getStepPrecision = (step: number): number => {
  const s = step.toString();
  if (s.includes('e-')) return Number.parseInt(s.split('e-')[1] ?? '0', 10);
  const dec = s.split('.')[1];
  return dec ? dec.length : 0;
};

const roundToStep = (val: number, step: number): number => {
  if (!Number.isFinite(val) || !Number.isFinite(step) || step <= 0) return val;
  const precision = getStepPrecision(step);
  return Number(val.toFixed(precision));
};

export const Stepper = forwardRef<HTMLDivElement, StepperProps>(
  (
    {
      value,
      defaultValue = 0,
      onValueChange,
      min = Number.NEGATIVE_INFINITY,
      max = Number.POSITIVE_INFINITY,
      step = 1,
      disabled = false,
      id,
      'aria-label': ariaLabel,
      className,
      ...props
    },
    ref
  ) => {
    const [internalValue, setInternalValue] = useState(value ?? defaultValue);
    const currentValue = value ?? internalValue;

    const clamp = useCallback(
      (next: number) => Math.min(max, Math.max(min, next)),
      [max, min]
    );

    const updateValue = useCallback(
      (next: number) => {
        const clamped = clamp(roundToStep(next, step));
        if (value === undefined) {
          setInternalValue(clamped);
        }
        onValueChange?.(clamped);
      },
      [clamp, onValueChange, step, value]
    );

    const decrement = () => updateValue(roundToStep(currentValue - step, step));
    const increment = () => updateValue(roundToStep(currentValue + step, step));

    const canDecrement = !disabled && currentValue > min;
    const canIncrement = !disabled && currentValue < max;

    return (
      <div
        ref={ref}
        id={id}
        role="group"
        aria-label={ariaLabel}
        className={`${styles.stepper} ${disabled ? styles.disabled : ''} ${className || ''}`}
        {...props}
      >
        <button
          type="button"
          className={styles.button}
          aria-label="Decrease value"
          disabled={!canDecrement}
          onClick={decrement}
        >
          <Minus size={14} strokeWidth={2.5} />
        </button>
        <span className={styles.value} aria-live="polite">
          {currentValue}
        </span>
        <button
          type="button"
          className={styles.button}
          aria-label="Increase value"
          disabled={!canIncrement}
          onClick={increment}
        >
          <Plus size={14} strokeWidth={2.5} />
        </button>
      </div>
    );
  }
);

Stepper.displayName = 'Stepper';
