////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { library } from '../application/library';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './WelcomeRecent.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import RecentDocuments from './RecentDocuments';
////////////////////////////////////////////////////////////////////////////////////////??

/** As many as leave the place where a file is dropped in sight. The dialog has all of them. */
const SHOWN = 4;

/** What was worked on before, on the empty desk. */
const WelcomeRecent = () => (
  <div className={classes.place}>
    <RecentDocuments limit={SHOWN} onAll={() => library.set({ dialogOpen: true })} />
  </div>
);

export default WelcomeRecent;
