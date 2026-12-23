////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ActionIcon, Button, NativeSelect, Text } from '@mantine/core';
import { IconCopy, IconTrash } from '@eightmile/icons/dynamic';
import { useId, type PointerEvent } from 'react';
import { useShallow } from 'zustand/react/shallow';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { FAMILIES, familyLabel, useDocument, type FontFamily } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { runCommand } from '../application/commands';
import { STYLE_PANEL, useEditor } from '../application/editorStore';
import { toolById } from '../application/registry';
import { applyStyle, shownStyle } from '../application/style';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { DOCUMENT_COLOURS } from '../domain/documentColours';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './StylePanel.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import NumberField, { tenths } from '../../../components/NumberField';
import PanelBody from './PanelBody';
import PanelSections from './PanelSections';
import Section from './Section';
import { stylesTyping } from './keepTyping';
////////////////////////////////////////////////////////////////////////////////////////??

const SMALLEST = 4;
const LARGEST = 400;

/** Compared by its values: it is made anew on every change of either store. */
const useShownStyle = () => {
  const { pageText, elements } = useDocument(useShallow(s => ({ pageText: s.pageText, elements: s.elements })));
  return useEditor(useShallow(s => shownStyle(s, { pageText, elements })));
};

/** A press leaves the focus in the text, so that whoever types goes on typing. */
const keepsFocus = {
  onPointerDown: (event: PointerEvent) => event.preventDefault(),
  onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault(),
};

const Letter = ({ label, on, onClick, children }: { label: string; on: boolean; onClick: () => void; children: string }) => (
  <ActionIcon
    variant="default"
    size={32}
    className={classes.letter}
    aria-label={label}
    title={label}
    aria-pressed={on}
    data-letter={label}
    {...keepsFocus}
    onClick={onClick}
  >
    {children}
  </ActionIcon>
);

const Selection = () => {
  const count = useEditor(s => s.selectedIds.length);
  if (!count) return null;
  return (
    <Section title={count === 1 ? 'What you selected' : `${count} things selected`}>
      <div className={classes.row}>
        <Button size="xs" variant="default" fullWidth leftSection={<IconCopy size={16} aria-hidden />} onClick={() => runCommand('duplicate')}>
          Duplicate
        </Button>
        <Button size="xs" variant="default" fullWidth leftSection={<IconTrash size={16} aria-hidden />} onClick={() => runCommand('remove')}>
          Remove
        </Button>
      </div>
    </Section>
  );
};

/** The tool in hand and what it does, and the type and the colour of what is typed, selected or added next. */
const StylePanel = () => {
  const tool = toolById(useEditor(s => s.tool));
  const style = useShownStyle();
  const colourId = useId();
  // A press on the page selects something else before the focus leaves the field. A size that is half typed goes with what
  // it was typed for, or it would be given to what is selected now.
  const styled = useEditor(s => `${s.session?.kind ?? ''} ${s.selectedIds.join()}`);
  const isPreset = DOCUMENT_COLOURS.some(({ value }) => value === style.color.toLowerCase());

  return (
    <PanelBody>
      {tool && (
        <Section title={tool.label}>
          <Text size="sm" c="dimmed">
            {tool.hint}
          </Text>
        </Section>
      )}
      <Selection />
      <PanelSections panel={STYLE_PANEL} />
      <Section title="Text and colour">
        <div {...stylesTyping} className={classes.style}>
          <NativeSelect
            size="xs"
            label="Font"
            value={style.family}
            data={FAMILIES.map(family => ({ value: family, label: familyLabel(family) }))}
            onChange={event => applyStyle({ family: event.currentTarget.value as FontFamily })}
          />
          <div className={classes.row}>
            <NumberField
              key={styled}
              label="Font size"
              {...tenths}
              className={classes.size}
              min={SMALLEST}
              max={LARGEST}
              value={style.size}
              onNumber={size => applyStyle({ size })}
            />
            <Letter label="Bold" on={style.bold} onClick={() => applyStyle({ bold: !style.bold })}>
              B
            </Letter>
            <Letter label="Italic" on={style.italic} onClick={() => applyStyle({ italic: !style.italic })}>
              I
            </Letter>
          </div>
          <div role="group" aria-labelledby={colourId}>
            <div id={colourId} className={classes.label}>
              Colour
            </div>
            <div className={classes.colours}>
              {DOCUMENT_COLOURS.map(({ name, value }) => (
                <button
                  key={value}
                  type="button"
                  className={classes.colour}
                  style={{ backgroundColor: value }}
                  aria-label={name}
                  title={name}
                  aria-pressed={style.color.toLowerCase() === value}
                  {...keepsFocus}
                  onClick={() => applyStyle({ color: value })}
                />
              ))}
              <input
                type="color"
                className={classes.anyColour}
                aria-label="Another colour"
                title="Another colour"
                data-chosen={!isPreset || undefined}
                value={style.color}
                onChange={event => applyStyle({ color: event.target.value })}
              />
            </div>
          </div>
        </div>
      </Section>
    </PanelBody>
  );
};

export default StylePanel;
