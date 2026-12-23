////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useId, type KeyboardEvent, type RefObject } from 'react';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './comments.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** Where the name goes that comments are signed with. It is asked once, beside what is being written, and may be left empty. */
export const NameField = ({
  field,
  defaultValue = '',
  onChange,
  onKeyDown,
}: {
  field?: RefObject<HTMLInputElement | null>;
  defaultValue?: string;
  onChange?: (name: string) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
}) => {
  const id = useId();
  return (
    <div className={classes.name}>
      <label htmlFor={id}>Your name</label>
      <input
        ref={field}
        id={id}
        type="text"
        autoComplete="name"
        placeholder="Optional"
        maxLength={100}
        defaultValue={defaultValue}
        aria-describedby={`${id}-use`}
        onChange={onChange && (event => onChange(event.currentTarget.value))}
        onKeyDown={onKeyDown}
      />
      <p id={`${id}-use`}>It is written into the file with your comments, and kept in this browser.</p>
    </div>
  );
};
