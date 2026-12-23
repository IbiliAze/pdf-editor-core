////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { SegmentedControl } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { findBy, useKinds, type FindBy } from '../application/kindsStore';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './FindBySwitch.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

const WAYS: { value: FindBy; label: string }[] = [
  { value: 'words', label: 'Words' },
  { value: 'kinds', label: 'By kind' },
];

const FindBySwitch = () => {
  const by = useKinds(s => s.by);
  return <SegmentedControl className={classes.switch} size="xs" aria-label="What to find" data={WAYS} value={by} onChange={findBy} />;
};

export default FindBySwitch;
