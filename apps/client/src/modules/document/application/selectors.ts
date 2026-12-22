////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useMemo } from 'react';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useDocument } from './documentStore';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { EditorElement, Line, PageText, TextBlock } from '../domain';
////////////////////////////////////////////////////////////////////////////////////////??

const byId = <T extends { id: string }>(items: T[]): Record<string, T> => Object.fromEntries(items.map(item => [item.id, item]));

export const linesByIdOf = (pageText: Record<string, PageText>): Record<string, Line> => byId(Object.values(pageText).flatMap(({ lines }) => lines));
export const blocksByIdOf = (pageText: Record<string, PageText>): Record<string, TextBlock> => byId(Object.values(pageText).flatMap(({ blocks }) => blocks));

/** What is on one page, in the order it was added. */
export const usePageElements = (pageId: string): EditorElement[] => {
  const all = useDocument(s => s.elements);
  return useMemo(() => all.filter(el => el.pageId === pageId), [all, pageId]);
};
