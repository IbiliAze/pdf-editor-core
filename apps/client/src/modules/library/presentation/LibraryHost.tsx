////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useEffect } from 'react';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { startKeeping } from '../application/keeping';
import { library, useLibrary } from '../application/library';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Modal from '../../../components/Modal';
import RecentDocuments from './RecentDocuments';
////////////////////////////////////////////////////////////////////////////////////////??

/** Keeps the open document while the editor is there, and shows the recent ones when they are asked for. */
const LibraryHost = () => {
  const isOpen = useLibrary(s => s.dialogOpen);
  useEffect(startKeeping, []);
  if (!isOpen) return null;
  return (
    <Modal title="Recent documents" width={520} onClose={() => library.set({ dialogOpen: false })}>
      <RecentDocuments isTitled />
    </Modal>
  );
};

export default LibraryHost;
