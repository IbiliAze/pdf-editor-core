////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useEffect, useRef } from 'react';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useKinds } from '../application/kindsStore';
import { useSearch } from '../application/searchStore';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import FindBySwitch from './FindBySwitch';
import KindFinder from './KindFinder';
import WordFinder from './WordFinder';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * What is in the document: words that somebody types, or everything of a kind. Either takes the focus when the panel opens
 * and when a command asks for it. Whoever goes from one to the other has the focus on the switch, and keeps it there.
 */
export default function SearchPanel() {
  const by = useKinds(s => s.by);
  const calls = useKinds(s => s.calls) + useSearch(s => s.calls);
  const seen = useRef(-1);
  useEffect(() => {
    seen.current = calls;
  }, [calls]);

  const Finder = by === 'words' ? WordFinder : KindFinder;
  return (
    <>
      <FindBySwitch />
      <Finder takesFocus={calls !== seen.current} />
    </>
  );
}
