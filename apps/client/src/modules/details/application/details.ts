////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useEffect, useMemo, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, useDocument } from '../../document';
import { chooseStrategy } from '../../export';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { hiddenInAll, NOTHING_WRITTEN, writtenWith, type Details, type Field, type Hidden, type Written } from '../domain/details';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { NO_DETAILS, readDetails, readHidden, type FileDetails } from '../infrastructure/readDetails';
////////////////////////////////////////////////////////////////////////////////////////??

/** What a file of the open document says, and what is in it. Nothing while it is being read. */
interface Found {
  details: FileDetails;
  hidden: Hidden | null;
}

export interface DetailsInView extends Found {
  /** What the download will say. */
  written: Written;
  isClean: boolean;
  /** The download is the file that was opened, changed, and so says what that one says. */
  isOriginal: boolean;
}

/** The details of the open document. The files are read when somebody looks at them first. */
export const useDetails = (): DetailsInView => {
  const sources = useDocument(s => s.sources);
  const pages = useDocument(s => s.pages);
  const elements = useDocument(s => s.elements);
  const own = useDocument(s => s.parts.details);
  const isOriginal = useMemo(
    () =>
      chooseStrategy(
        { sources, pages, elements },
        pages.map(({ id }) => id),
      ) === 'inplace',
    [sources, pages, elements],
  );
  const files = useMemo(() => {
    const used = new Set(pages.flatMap(({ source }) => (source.kind === 'pdf' ? [source.docId] : [])));
    return [...used].flatMap(id => (sources[id] ? [sources[id]] : []));
  }, [sources, pages]);

  const [found, setFound] = useState<Found>({ details: NO_DETAILS, hidden: null });
  useEffect(() => {
    let isCurrent = true;
    const keep = (patch: Partial<Found>) => {
      if (isCurrent) setFound(before => ({ ...before, ...patch }));
    };
    void readDetails(files.at(0)).then(details => keep({ details }));
    void Promise.all(files.map(readHidden)).then(all => keep({ hidden: hiddenInAll(all) }));
    return () => {
      isCurrent = false;
    };
  }, [files]);

  return { ...found, isOriginal, isClean: own?.clean ?? false, written: writtenWith(isOriginal ? found.details.written : NOTHING_WRITTEN, own) };
};

const withDetails = (patch: Details) => (s: ReturnType<ReturnType<typeof openDocument.get>['snapshot']>) => ({
  ...s,
  parts: { ...s.parts, details: { ...s.parts.details, ...patch } },
});

/** Changes one while it is typed. `isFirst` begins a step to go back to, so that undo takes back a word and not a letter. */
export const typeDetail = (field: Field, value: string, isFirst: boolean): void => {
  const { pushHistory, setNow } = openDocument.get();
  if (isFirst) pushHistory();
  setNow(withDetails({ [field]: value }));
};

export const removeDetails = (clean: boolean): void => openDocument.get().commit(withDetails({ clean }));
