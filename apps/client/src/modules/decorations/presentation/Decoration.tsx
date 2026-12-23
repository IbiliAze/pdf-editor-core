////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Checkbox, ColorInput, NativeSelect, TextInput } from '@mantine/core';
import { useId, useState, type ReactNode } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { NumberPosition } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './Decoration.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** What a decoration is, and how some of it is changed. */
export interface Editing<T> {
  value: T;
  change: (patch: Partial<T>) => void;
}

/** One thing that every page can have, and how it is set, once it is on. */
export const Decoration = ({ title, on, onSwitch, children }: { title: string; on: boolean; onSwitch: (on: boolean) => void; children: ReactNode }) => {
  const id = useId();
  return (
    <section aria-labelledby={id} className={classes.decoration} data-decoration={title}>
      <h2 className={classes.title}>
        <Checkbox id={`${id}-on`} label={<span id={id}>{title}</span>} checked={on} onChange={event => onSwitch(event.currentTarget.checked)} />
      </h2>
      {on && <div className={classes.fields}>{children}</div>}
    </section>
  );
};

/** Several short fields in one row. */
export const Row = ({ children }: { children: ReactNode }) => <div className={classes.row}>{children}</div>;

const POSITIONS: { value: NumberPosition; label: string }[] = [
  { value: 'tl', label: 'Top left' },
  { value: 'tc', label: 'Top centre' },
  { value: 'tr', label: 'Top right' },
  { value: 'bl', label: 'Bottom left' },
  { value: 'bc', label: 'Bottom centre' },
  { value: 'br', label: 'Bottom right' },
];

export const WhereField = ({ value, onWhere }: { value: NumberPosition; onWhere: (value: NumberPosition) => void }) => (
  <NativeSelect size="xs" label="Where" data={POSITIONS} value={value} onChange={event => onWhere(event.currentTarget.value as NumberPosition)} />
);

export const PagesField = ({ value, onPages }: { value: string; onPages: (value: string) => void }) => (
  <TextInput size="xs" label="Pages" description="all, or for example 1-3, 7" value={value} onChange={event => onPages(event.currentTarget.value)} />
);

/** A colour as six digits, from its short form of three as well. */
const inFull = (colour: string): string => colour.replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i, '#$1$1$2$2$3$3');

/** On the way to a colour, what is typed is none. That stays in the field and changes nothing, as in `NumberField`. */
export const ColourField = ({ value, onColour }: { value: string; onColour: (value: string) => void }) => {
  const [halfTyped, setHalfTyped] = useState<string | null>(null);

  const type = (typed: string) => {
    const isColour = /^#[0-9a-f]{6}$/i.test(typed);
    setHalfTyped(isColour ? null : typed);
    if (isColour) onColour(typed);
  };

  const leave = () => {
    if (halfTyped !== null) type(inFull(halfTyped));
    setHalfTyped(null);
  };

  return (
    <ColorInput
      size="xs"
      label="Colour"
      format="hex"
      fixOnBlur={false}
      value={halfTyped ?? value}
      onChange={type}
      onBlur={leave}
      eyeDropperButtonProps={{ 'aria-label': 'Take a colour from the screen' }}
    />
  );
};
