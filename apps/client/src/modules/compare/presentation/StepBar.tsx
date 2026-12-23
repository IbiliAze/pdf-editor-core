////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ActionIcon } from '@mantine/core';
import { IconChevronLeft, IconChevronRight } from '@eightmile/icons/dynamic';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useComparison } from '../application/comparison';
import { stepBy } from '../application/goTo';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { describe } from '../domain/describe';
import { counted } from '../domain/inWords';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './StepBar.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** From one change to the next under the pages of a phone, where the list is out of sight. */
export default function StepBar() {
  const { changes, current, later } = useComparison();
  const at = changes.findIndex(({ id }) => id === current);
  return (
    <div className={classes.bar} role="group" aria-label="Go through the changes">
      <ActionIcon size="lg" aria-label="Previous change" disabled={at < 1} onClick={() => stepBy(-1)}>
        <IconChevronLeft size={20} aria-hidden />
      </ActionIcon>
      <p className={classes.text} role="status">
        {at < 0 ? counted(changes.length, 'change') : `${at + 1} of ${changes.length}: ${describe(changes[at], later)}`}
      </p>
      <ActionIcon size="lg" aria-label="Next change" disabled={!changes.length || at === changes.length - 1} onClick={() => stepBy(1)}>
        <IconChevronRight size={20} aria-hidden />
      </ActionIcon>
    </div>
  );
}
