////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useEffect, useRef } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useEditor, type PageLayerProps } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useSearch } from '../application/searchStore';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './MatchLayer.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** Outlines over search hits on one page, with the current one emphasised. */
export default function MatchLayer({ page }: PageLayerProps) {
  const zoom = useEditor(s => s.zoom);
  const panel = useEditor(s => s.panel);
  const matches = useSearch(s => s.matches);
  const index = useSearch(s => s.index);
  const looks = useSearch(s => s.looks);
  const current = matches.at(index);
  const currentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [current?.lineId, current?.start, looks]);

  if (panel !== 'search' || !matches.length) return null;

  return (
    <>
      {matches.map((m, i) =>
        m.pageId !== page.id ? null : (
          <div
            key={`${m.lineId}-${m.start}-${i}`}
            ref={i === index ? currentRef : undefined}
            className={classes.match}
            data-current={i === index || undefined}
            data-left-out={m.leftOut || undefined}
            style={{
              left: m.rect.x * zoom,
              top: m.rect.y * zoom,
              width: m.rect.w * zoom,
              height: m.rect.h * zoom,
            }}
          />
        ),
      )}
    </>
  );
}
