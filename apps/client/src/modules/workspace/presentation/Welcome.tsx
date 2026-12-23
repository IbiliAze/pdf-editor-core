////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button } from '@mantine/core';
import { EIGHTMILE_SAAS, eightmileUrl } from '@pdf-editor/contracts';
import { IconFolder } from '@eightmile/icons/dynamic';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { registry } from '../application/registry';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import glass from '../../../theme/glass.module.css';
import classes from './Welcome.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** What stands on the desk before a document does. */
const Welcome = ({ onPick, dropping }: { onPick: () => void; dropping: boolean }) => (
  <div className={`${classes.card} ${glass.surface}`} data-dropping={dropping || undefined}>
    <div className={classes.drop}>
      <img className={classes.logo} src="/app/eight-mile-pdf-logo.png" alt="" />
      <h1 className={classes.title}>Open a PDF to start editing</h1>
      <p className={classes.lead}>Drop a file anywhere here, or choose one. Click any text on the page to rewrite it. Your file stays in your browser.</p>
      <Button size="md" leftSection={<IconFolder size={20} aria-hidden />} onClick={onPick}>
        Choose a PDF
      </Button>
    </div>
    {registry().welcomeItems.map(({ name, Component }) => (
      <Component key={name} />
    ))}
    <p className={classes.maker}>
      Free, from{' '}
      <a href={eightmileUrl('empty-state', EIGHTMILE_SAAS)} target="_blank" rel="noopener">
        Eight Mile
      </a>
      . We design websites and build SaaS products for businesses.
    </p>
  </div>
);

export default Welcome;
