////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { CloseButton, VisuallyHidden } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor, STYLE_PANEL, useEditor } from '../application/editorStore';
import { toolById } from '../application/registry';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import glass from '../../../theme/glass.module.css';
import classes from './Hint.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import DeskFoot from './DeskFoot';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * What the tool that was just taken up does. It goes with the first press on a page. The style panel says the same for as
 * long as the tool is in hand, so while that is open it is only said to a screen reader.
 */
const Hint = () => {
  const introduced = useEditor(s => s.introduced);
  const panel = useEditor(s => s.panel);
  const hasDocument = useDocument(s => s.pages.length > 0);
  const tool = introduced && hasDocument ? toolById(introduced) : undefined;

  const isSaid = panel === STYLE_PANEL || tool?.hasBar;

  // The region is always there, or a screen reader would not hear what is put into it.
  return (
    <DeskFoot role="status">
      {tool && isSaid && <VisuallyHidden>{tool.hint}</VisuallyHidden>}
      {tool && !isSaid && (
        <div key={tool.id} className={`${classes.hint} ${glass.raised}`}>
          <tool.icon size={18} className={classes.icon} aria-hidden />
          <span>{tool.hint}</span>
          <CloseButton size="sm" className={classes.close} aria-label="Close the hint" onClick={() => editor.set({ introduced: null })} />
        </div>
      )}
    </DeskFoot>
  );
};

export default Hint;
