////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ActionIcon, Tooltip } from '@mantine/core';
import { eightmileUrl, REPORT_URL } from '@pdf-editor/contracts';
import { IconBrandGithub, IconHelpCircle } from '@eightmile/icons/dynamic';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { runCommand } from '../application/commands';
import { registry } from '../application/registry';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './Foot.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import AppearanceMenu from './AppearanceMenu';
////////////////////////////////////////////////////////////////////////////////////////??

/** Under the tools: what the contexts keep there, where to report a problem, how the editor looks, help, and who makes it. */
const Foot = ({ folded = false }: { folded?: boolean }) => (
  <div className={classes.foot} data-folded={folded || undefined}>
    {registry().footItems.map(({ name, Component }) => (
      <Component key={name} folded={folded} />
    ))}
    <Tooltip label="Report a problem or idea" position="right" withArrow openDelay={200} disabled={!folded}>
      <a
        href={REPORT_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={classes.report}
        aria-label="Report a problem or idea, opens GitHub in a new tab"
      >
        <IconBrandGithub size={20} aria-hidden />
        <span className={classes.name}>Report a problem or idea</span>
      </a>
    </Tooltip>
    <div className={classes.row}>
      <a href={eightmileUrl('header')} target="_blank" rel="noopener" className={classes.maker} aria-label="By Eight Mile, opens in a new tab">
        <span className={classes.mark} aria-hidden />
        <span className={classes.name}>By Eight Mile</span>
      </a>
      <AppearanceMenu folded={folded} />
      <ActionIcon aria-label="Help" title="Shortcuts and tools" aria-haspopup="dialog" onClick={() => runCommand('help')}>
        <IconHelpCircle size={18} aria-hidden />
      </ActionIcon>
    </div>
  </div>
);

export default Foot;
