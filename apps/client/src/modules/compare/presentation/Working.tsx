////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Progress } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useComparison } from '../application/comparison';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './Working.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** What is shown until the first of it can be seen. */
export default function Working() {
  const { doing, share } = useComparison();
  return (
    <div className={classes.desk}>
      <div className={classes.card}>
        <p className={classes.text} role="status">
          {doing}…
        </p>
        <Progress value={share * 100} aria-label="How much is done" />
        <p className={classes.quiet}>You can close this at any time. Your document is not changed by it.</p>
      </div>
    </div>
  );
}
