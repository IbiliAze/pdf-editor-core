////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, CloseButton } from '@mantine/core';
import { useEffect } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
import { DeskFoot, useEditor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { askToCrop, clearFrame, CROP_TOOL, cropToFrame, showWhole, useCropping } from '../application/crop';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { sizeInWords } from '../domain/crop';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import glass from '../../../theme/glass.module.css';
import classes from './CropBar.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** What can be done with the frame that was drawn. It is there for as long as the frame is. */
const CropBar = () => {
  const inHand = useEditor(s => s.tool === CROP_TOOL);
  const frame = useCropping(s => s.frame);
  const isAsking = useCropping(s => s.asking !== null);
  const isThere = useDocument(s => Boolean(frame && s.pages.includes(frame.page)));
  const isShown = inHand && isThere;

  // A frame is given up with the tool, or it would lie there the next time.
  useEffect(() => {
    if (!inHand) clearFrame();
  }, [inHand]);

  useEffect(() => {
    // The dialog closes with Escape as well, and the frame is still wanted then. It is on the way down that the key is
    // heard: the press that closes the dialog would otherwise reach the listener that is put here because of it.
    if (!isShown || isAsking) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') clearFrame();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [isShown, isAsking]);

  if (!isShown || !frame) return null;
  const { page, rect } = frame;

  return (
    <DeskFoot>
      <div role="group" aria-label="Crop" className={`${classes.bar} ${glass.raised}`}>
        <span className={classes.size}>{sizeInWords(rect)}</span>
        {page.crop && (
          <Button size="xs" variant="default" onClick={() => showWhole([page.id])}>
            Show the whole page
          </Button>
        )}
        <Button size="xs" variant="default" onClick={() => askToCrop([page.id])}>
          Other pages or exact margins
        </Button>
        <Button size="xs" onClick={cropToFrame}>
          Crop this page
        </Button>
        <CloseButton size="sm" aria-label="Give up the frame" title="Give up the frame" onClick={clearFrame} />
      </div>
    </DeskFoot>
  );
};

export default CropBar;
