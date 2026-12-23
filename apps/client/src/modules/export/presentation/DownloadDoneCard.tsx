////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, CloseButton } from '@mantine/core';
import { eightmileUrl } from '@pdf-editor/contracts';
import { useEffect, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useEditor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useDownloads } from '../application/download';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { promoAllowed, promoSeen } from '../infrastructure/promoStorage';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import glass from '../../../theme/glass.module.css';
import classes from './DownloadDoneCard.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The one moment the tool asks for something back: after a download has landed, a single card says who built it.
 * Dismissing or following it keeps the card away for a fortnight in this browser.
 */
export default function DownloadDoneCard() {
  const lastDownloadAt = useDownloads(s => s.lastDownloadAt);
  const isBeside = useEditor(s => s.panel !== null);
  const [shownFor, setShownFor] = useState<number | null>(null);

  useEffect(() => {
    if (lastDownloadAt && promoAllowed()) setShownFor(lastDownloadAt);
  }, [lastDownloadAt]);

  if (!shownFor) return null;

  const dismiss = () => {
    promoSeen();
    setShownFor(null);
  };

  return (
    <div role="status" className={`${classes.card} ${glass.raised}`} data-beside={isBeside || undefined}>
      <div className={classes.head}>
        <strong>Your file is ready.</strong>
        <CloseButton aria-label="Not now" title="Not now" onClick={dismiss} />
      </div>
      <p className={classes.words}>Eight Mile PDF is built by Eight Mile, a studio that designs websites and builds SaaS products for businesses.</p>
      <Button size="xs" variant="light" component="a" href={eightmileUrl('post-download')} target="_blank" rel="noopener" onClick={dismiss}>
        See what we build
      </Button>
    </div>
  );
}
