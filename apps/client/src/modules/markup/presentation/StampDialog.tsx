////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, Checkbox, TextInput } from '@mantine/core';
import { useId, useState, type FormEvent } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useFontsLoaded } from '../../workspace';
import { DOCUMENT_COLOURS } from '../../workspace/domain/documentColours';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { stampWith, useStamping, type StampChoice } from '../application/stamps';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { StampElement } from '../domain/elements';
import { LONGEST_STAMP, OWN_COLOUR, STAMP_FONT, STAMP_SIZE, STAMPS, tidyWords, unstampable } from '../domain/stamp';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './StampDialog.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Modal from '../../../components/Modal';
import StampDrawing from './StampDrawing';
import Swatches from './Swatches';
////////////////////////////////////////////////////////////////////////////////////////??

/** White is for covering, and a white stamp could not be seen. */
const COLOURS = DOCUMENT_COLOURS.filter(({ name }) => name !== 'White');

const today = (): string => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** What the dialog has to say for a stamp to be the one that is there. */
const choiceOf = ({ text, date, color }: StampElement): StampChoice => {
  const usual = STAMPS.find(stamp => stamp.text === text);
  return { usual: usual?.name ?? null, own: usual ? '' : text, dated: date !== undefined, color: color === usual?.color ? null : color };
};

/** Asks what a stamp says, before it is put down or when it is opened again. */
const StampDialogHost = () => {
  const asked = useStamping(s => s.asked);
  const last = useStamping(s => s.last);
  if (!asked) return null;
  const stamp = 'stamp' in asked ? asked.stamp : null;
  return <StampDialog stamp={stamp} first={stamp ? choiceOf(stamp) : last} />;
};

const StampDialog = ({ stamp, first }: { stamp: StampElement | null; first: StampChoice }) => {
  const [choice, setChoice] = useState(first);
  const change = (patch: Partial<StampChoice>) => setChoice(chosen => ({ ...chosen, ...patch }));
  // The day it was stamped on stays, unless today's is asked for.
  const [date, setDate] = useState(() => stamp?.date ?? today());
  const id = useId();
  useFontsLoaded();

  const usual = STAMPS.find(({ name }) => name === choice.usual);
  const text = usual?.text ?? tidyWords(choice.own);
  const color = choice.color ?? usual?.color ?? OWN_COLOUR;
  const unknown = usual ? [] : unstampable(text);
  const isReady = text !== '' && unknown.length === 0;
  const words = { text, color, ...(choice.dated && { date }) };

  const close = () => useStamping.setState({ asked: null });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isReady) stampWith(words, choice);
  };

  return (
    <Modal
      title={stamp ? 'Change the stamp' : 'Add a stamp'}
      width={480}
      onClose={close}
      footer={
        <>
          <Button variant="default" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" form={id} disabled={!isReady}>
            {stamp ? 'Save' : 'Place stamp'}
          </Button>
        </>
      }
    >
      <form id={id} onSubmit={submit} className={classes.form}>
        <fieldset className={classes.choices}>
          <legend className={classes.legend}>What it says</legend>
          {STAMPS.map(({ name, text: says, color: ink }) => (
            <label key={name} className={classes.choice} style={{ color: ink }}>
              <input
                type="radio"
                name={id}
                aria-label={name}
                data-autofocus={choice.usual === name || undefined}
                checked={choice.usual === name}
                onChange={() => change({ usual: name })}
              />
              {says}
            </label>
          ))}
          <label className={classes.choice} style={{ color: OWN_COLOUR }}>
            <input type="radio" name={id} data-autofocus={!usual || undefined} checked={!usual} onChange={() => change({ usual: null })} />
            Your own words
          </label>
        </fieldset>
        {!usual && (
          <TextInput
            label="Your words"
            maxLength={LONGEST_STAMP}
            error={unknown.length > 0 && `A stamp cannot hold ${unknown.join(' ')}. Take it out, or add it as an image.`}
            value={choice.own}
            onChange={event => change({ own: event.currentTarget.value })}
          />
        )}
        <Checkbox
          label={`With the date, ${date}`}
          checked={choice.dated}
          onChange={event => {
            if (!event.currentTarget.checked) setDate(today());
            change({ dated: event.currentTarget.checked });
          }}
        />
        <div>
          <div className={classes.label}>Colour</div>
          <Swatches label="Colour" colours={COLOURS} value={color} onChoose={chosen => change({ color: chosen })} />
        </div>
        <div className={classes.preview}>{isReady && <StampDrawing stamp={{ ...words, font: stamp?.font ?? STAMP_FONT, size: STAMP_SIZE }} scale={1.2} />}</div>
      </form>
    </Modal>
  );
};

export default StampDialogHost;
