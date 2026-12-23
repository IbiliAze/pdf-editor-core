////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { NumberInput, type NumberInputProps } from '@mantine/core';
import { useState } from 'react';
////////////////////////////////////////////////////////////////////////////////////////??

/** For a size of type, which is often 10.5. Other numbers are whole. */
export const tenths = { allowDecimal: true, decimalScale: 1 } as const;

type Props = Omit<NumberInputProps, 'value' | 'onChange' | 'onBlur' | 'min' | 'max'> & {
  value: number;
  min: number;
  max: number;
  onNumber: (value: number) => void;
};

/**
 * A number between two others. On the way to one, what is typed is often none: "24" starts as "2". That stays in the field
 * and changes nothing. Whoever leaves it there gets the nearest number that is allowed, or the last one back.
 */
export default function NumberField({ value, min, max, onNumber, ...field }: Props) {
  const [halfTyped, setHalfTyped] = useState<number | string | null>(null);

  const type = (typed: number | string) => {
    const isAllowed = typeof typed === 'number' && typed >= min && typed <= max;
    setHalfTyped(isAllowed ? null : typed);
    if (isAllowed) onNumber(typed);
  };

  const leave = () => {
    if (typeof halfTyped === 'number') onNumber(Math.min(max, Math.max(min, halfTyped)));
    setHalfTyped(null);
  };

  return (
    <NumberInput
      size="xs"
      hideControls={false}
      allowNegative={min < 0}
      clampBehavior="none"
      {...field}
      min={min}
      max={max}
      value={halfTyped ?? value}
      onChange={type}
      onBlur={leave}
    />
  );
}
