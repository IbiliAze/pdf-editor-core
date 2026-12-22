////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type DocumentStore, type EditorElement, type TextStyle } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor, type EditorStore } from './editorStore';
import { kindOf, sessionKindOf } from './registry';
////////////////////////////////////////////////////////////////////////////////////////??

const styleOfElement = (el: EditorElement, document: Pick<DocumentStore, 'pageText'>, otherwise: TextStyle): TextStyle => ({
  ...otherwise,
  ...kindOf(el)?.style?.(el, document.pageText[el.pageId]),
});

/** What the style controls show: what is being typed, or else what is selected, or else what the next text will be. */
export const shownStyle = (state: EditorStore, document: Pick<DocumentStore, 'pageText' | 'elements'>): TextStyle => {
  const typed = state.session ? sessionKindOf(state.session)?.style?.(state.session) : undefined;
  if (typed) return typed;
  const selected = document.elements.find(el => state.selectedIds.includes(el.id));
  return selected ? styleOfElement(selected, document, state.textStyle) : state.textStyle;
};

/** Changes the type of what is being typed, or else of what is selected, and always of the text that is added next. */
export const applyStyle = (patch: Partial<TextStyle>): void => {
  const { session, selectedIds, textStyle } = editor.get();
  editor.set({ textStyle: { ...textStyle, ...patch } });

  const restyle = session ? sessionKindOf(session)?.restyle : undefined;
  if (session && restyle) {
    editor.set({ session: restyle(session, patch) });
    return;
  }

  if (!selectedIds.length) return;
  const document = openDocument.get();
  document.commit(s => {
    const elements = s.elements.map(el =>
      selectedIds.includes(el.id) ? (kindOf(el)?.restyle?.(el, patch, styleOfElement(el, document, textStyle)) ?? el) : el,
    );
    // A rectangle has no size of type: then nothing changed, and there is nothing to undo.
    return elements.some((el, i) => el !== s.elements[i]) ? { ...s, elements } : s;
  });
};
