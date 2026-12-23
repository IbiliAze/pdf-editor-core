////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, Checkbox, NativeSelect, Text } from '@mantine/core';
import { IconTrash } from '@eightmile/icons/dynamic';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument, type FormField } from '../../document';
import { Section, useEditor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { takenNames } from '../application/fieldNames';
import { changeField, changeGroup, changeOption, changeOptions, changeStart } from '../application/fieldTool';
import { heldField, removeFromFile, useHeldField } from '../application/fileFields';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { DATE_FORMATS, isField, isTicked, labelOfKind, type FieldElement } from '../domain/fieldElement';
import { buttonsOf, nameProblem, optionProblem, optionsOf } from '../domain/names';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useOneStep } from './useOneStep';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './FieldSection.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import NumberField, { tenths } from '../../../components/NumberField';
import WordsField from './WordsField';
////////////////////////////////////////////////////////////////////////////////////////??

/** Enough for three lines of the usual size. */
const SEVERAL_LINES = 66;
const MOST_CHARACTERS = 9999;
const LEAST_SIZE = 4;

const tenth = (n: number): number => Math.round(n * 10) / 10;

const inLines = (typed: string): string[] => [
  ...new Set(
    typed
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean),
  ),
];

const TextFields = ({ el }: { el: FieldElement }) => {
  const step = useOneStep();
  return (
    <>
      <Checkbox
        label="Several lines"
        checked={el.multiline ?? false}
        onChange={event => {
          const multiline = event.currentTarget.checked;
          const side = (el.turn ?? 0) % 180 ? 'w' : 'h';
          changeField(el.id, field => ({ ...field, multiline, ...(multiline && { [side]: Math.max(field[side], SEVERAL_LINES) }) }));
        }}
      />
      <NumberField
        label="Characters at most"
        description="0 means no limit."
        min={0}
        max={MOST_CHARACTERS}
        value={el.maxLen ?? 0}
        onNumber={most => changeField(el.id, ({ maxLen: _before, ...field }) => ({ ...field, ...(most && { maxLen: most }) }), step.isNew())}
        onBlurCapture={step.onBlur}
      />
    </>
  );
};

const DateFields = ({ el }: { el: FieldElement }) => (
  <NativeSelect
    size="xs"
    label="How the date is written"
    description="It is said in the empty field. Nothing checks what somebody types."
    data={[...DATE_FORMATS]}
    value={el.format}
    onChange={event => {
      const format = event.currentTarget.value;
      changeField(el.id, field => ({ ...field, format }));
    }}
  />
);

const DropdownFields = ({ el }: { el: FieldElement }) => (
  <WordsField
    label="Choices"
    description="One on each line."
    rows={3}
    value={(el.options ?? []).join('\n')}
    problem={typed => (inLines(typed).length ? null : 'Give it at least one choice.')}
    onWords={(typed, isNew) => changeOptions(el, inLines(typed), isNew)}
  />
);

const StartField = ({ el }: { el: FieldElement }) => {
  if (isTicked(el))
    return (
      <Checkbox
        label={el.kind === 'radio' ? 'Chosen from the start' : 'Ticked from the start'}
        checked={el.start === true}
        onChange={event => changeStart(el, event.currentTarget.checked)}
      />
    );
  const label = 'What it says from the start';
  if (el.kind === 'dropdown')
    return (
      <NativeSelect
        size="xs"
        label={label}
        data={[{ value: '', label: 'Nothing' }, ...(el.options ?? [])]}
        value={String(el.start)}
        onChange={event => changeStart(el, event.currentTarget.value)}
      />
    );
  return (
    <WordsField
      label={label}
      rows={el.multiline ? 2 : undefined}
      maxLength={el.maxLen}
      value={String(el.start)}
      onWords={(words, isNew) => changeStart(el, words, isNew)}
    />
  );
};

/** For whoever cannot drag it, and for fields that have to be of one size. */
const PlaceFields = ({ el }: { el: FieldElement }) => {
  const page = useDocument(s => s.pages.find(({ id }) => id === el.pageId));
  const step = useOneStep();
  if (!page) return null;
  const place = (side: 'x' | 'y' | 'w' | 'h', label: string, min: number, max: number) => (
    <NumberField
      label={label}
      {...tenths}
      min={min}
      max={Math.round(max)}
      value={tenth(el[side])}
      onNumber={value => changeField(el.id, field => ({ ...field, [side]: value }), step.isNew())}
    />
  );
  return (
    <div role="group" aria-label="Place and size, in points" className={classes.place} onBlur={step.onBlur}>
      {place('x', 'From the left', 0, page.width)}
      {place('y', 'From the top', 0, page.height)}
      {place('w', 'Width', LEAST_SIZE, page.width)}
      {place('h', 'Height', LEAST_SIZE, page.height)}
    </div>
  );
};

/** Everything that a field that was added can be. */
const AddedField = ({ el }: { el: FieldElement }) => {
  const elements = useDocument(s => s.elements);
  const isGroup = el.kind === 'radio';
  const others = optionsOf(buttonsOf(elements, el.name).filter(({ id }) => id !== el.id));
  return (
    <Section title={labelOfKind(el.kind)}>
      <div className={classes.fields}>
        {el.kind === 'signature' && (
          <Text size="xs" c="dimmed">
            An empty box that somebody signs with another program. Nothing is signed here.
          </Text>
        )}
        <WordsField
          label={isGroup ? 'Name of the group' : 'Name'}
          value={el.name}
          problem={name => nameProblem(name.trim(), takenNames(el.name))}
          onWords={(name, isNew) => changeGroup(el, { name: name.trim() }, isNew)}
        />
        {isGroup && (
          <WordsField
            label="What this button stands for"
            value={el.option ?? ''}
            problem={option => optionProblem(option.trim(), others)}
            onWords={(option, isNew) => changeOption(el, option.trim(), isNew)}
          />
        )}
        <WordsField
          label="What it is for"
          description="A screen reader says this, or the name when it is empty."
          value={el.label}
          onWords={(label, isNew) => changeGroup(el, { label: label.trim() }, isNew)}
        />
        {el.kind === 'text' && <TextFields el={el} />}
        {el.kind === 'date' && <DateFields el={el} />}
        {el.kind === 'dropdown' && <DropdownFields el={el} />}
        {el.kind !== 'signature' && <StartField el={el} />}
        <Checkbox label="Has to be filled in" checked={el.required} onChange={event => changeGroup(el, { required: event.currentTarget.checked })} />
        <Checkbox label="Cannot be changed" checked={el.readOnly} onChange={event => changeGroup(el, { readOnly: event.currentTarget.checked })} />
        <Checkbox
          label="A thin line around it"
          checked={el.frame}
          onChange={event => {
            const frame = event.currentTarget.checked;
            changeField(el.id, field => ({ ...field, frame }));
          }}
        />
        <PlaceFields el={el} />
      </div>
    </Section>
  );
};

/** A field that came with the file. How it is made is not changed here. */
const FileField = ({ field }: { field: FormField }) => (
  <Section title="A field of the file">
    <div className={classes.fields}>
      <Text size="sm" className={classes.said}>
        {field.label ?? field.name}
      </Text>
      <Text size="xs" c="dimmed">
        You can fill it in, or take it away. It is gone from the file then, with its answer. What is printed on the page stays.
      </Text>
      <Button size="xs" variant="default" leftSection={<IconTrash size={16} aria-hidden />} onClick={() => removeFromFile(field)}>
        Take this field away
      </Button>
    </div>
  </Section>
);

/** What is selected, when it is one field, in the panel for how things look. */
const FieldSection = () => {
  const selectedIds = useEditor(s => s.selectedIds);
  const el = useDocument(s => (selectedIds.length === 1 ? s.elements.find(({ id }) => id === selectedIds[0]) : undefined));
  useHeldField(s => s.held);
  useDocument(s => s.parts);
  useDocument(s => s.pages);

  // Another one is another form to fill in: what is half typed belongs to the one before.
  if (el && isField(el)) return <AddedField key={el.id} el={el} />;
  const held = selectedIds.length ? null : heldField();
  return held && <FileField field={held} />;
};

export default FieldSection;
