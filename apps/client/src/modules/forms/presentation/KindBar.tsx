////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button } from '@mantine/core';
import { useEffect } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
import { DeskFoot, editor, pageInView, STYLE_PANEL, useEditor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { learnNames } from '../application/fieldNames';
import { addField, chooseKind, FIELD_TOOL, groupInHand, startGroup, useFieldTool } from '../application/fieldTool';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { FIELD_KINDS, isField } from '../domain/fieldElement';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import glass from '../../../theme/glass.module.css';
import classes from './KindBar.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { ICONS } from './kinds';
////////////////////////////////////////////////////////////////////////////////////////??

/** The group that the next radio button joins, watched in both stores that say so. */
const useGroup = (): string | null => {
  useDocument(s => s.elements);
  useEditor(s => s.selectedIds);
  useFieldTool(s => s.group);
  return groupInHand();
};

/** Under the pages while the tool is in hand: which kind of field goes where the page is pressed, and what comes next. */
const KindBar = () => {
  const inHand = useEditor(s => s.tool === FIELD_TOOL);
  const hasPages = useDocument(s => s.pages.length > 0);
  const sources = useDocument(s => s.sources);
  const kind = useFieldTool(s => s.kind);
  const isStyling = useEditor(s => s.panel === STYLE_PANEL);
  const selected = useEditor(s => (s.selectedIds.length === 1 ? s.selectedIds[0] : null));
  const isFieldSelected = useDocument(s => s.elements.some(el => el.id === selected && isField(el)));
  const group = useGroup();
  const isShown = inHand && hasPages;

  // The names that the file has already, before a new field is given one.
  useEffect(() => {
    if (isShown) void learnNames();
  }, [isShown, sources]);

  if (!isShown) return null;
  const joins = kind === 'radio' ? group : null;

  return (
    <DeskFoot>
      <div role="group" aria-label="Form field" className={`${classes.bar} ${glass.raised}`}>
        <div className={classes.kinds}>
          {FIELD_KINDS.map(({ kind: one, label, short }) => {
            const Icon = ICONS[one];
            return (
              <button
                key={one}
                type="button"
                className={classes.kind}
                aria-label={label}
                title={label}
                aria-pressed={one === kind}
                onClick={() => chooseKind(one)}
              >
                <Icon size={20} aria-hidden />
                <span>{short}</span>
              </button>
            );
          })}
        </div>
        <div className={classes.next}>
          <span className={classes.words} aria-live="polite">
            {joins === null ? 'Click where it goes, or drag to size it.' : `The next one joins the group “${joins}”.`}
          </span>
          {joins !== null && (
            <Button size="xs" variant="default" onClick={startGroup}>
              New group
            </Button>
          )}
          <Button
            size="xs"
            variant="default"
            title="For when you cannot click the page. The arrow keys move it from there."
            onClick={() => {
              const seen = pageInView();
              if (seen) addField(kind, seen);
            }}
          >
            Add to this page
          </Button>
          {isFieldSelected && !isStyling && (
            <Button size="xs" variant="default" onClick={() => editor.get().openPanel(STYLE_PANEL)}>
              Options
            </Button>
          )}
        </div>
      </div>
    </DeskFoot>
  );
};

export default KindBar;
