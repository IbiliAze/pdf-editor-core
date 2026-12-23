////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFHexString, PDFName, PDFNumber } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { ExportCtx } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { NOTE_SIZE, type LinkElement, type NoteElement } from '../domain/elements';
import { asciiUrl, normalizeUrl } from '../domain/links';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { colorArray, rectArray } from './drawMarks';
import { writeComment } from './writeComments';
////////////////////////////////////////////////////////////////////////////////////////??

/** Write a sticky note as a real /Text annotation, so readers show it as a comment rather than as ink on the page. */
export async function drawNote(el: NoteElement, ctx: ExportCtx): Promise<void> {
  const Rect = rectArray(ctx, { x: el.x, y: el.y, w: NOTE_SIZE, h: NOTE_SIZE });
  writeComment(ctx.page, { Subtype: 'Text', Name: 'Comment', Rect, C: colorArray(ctx, el.color), Open: false }, { ...el, text: el.text ?? '' }, el.id);
}

/** An address as a string that needs no escaping: a bracket without its other half would end a plain one too late, or too soon. */
const written = (url: string): PDFHexString =>
  PDFHexString.of(Array.from(asciiUrl(url), letter => letter.charCodeAt(0).toString(16).padStart(2, '0')).join(''));

export async function drawLink(el: LinkElement, ctx: ExportCtx): Promise<void> {
  const border = PDFArray.withContext(ctx.out.context);
  for (const n of [0, 0, el.border ? 1 : 0]) border.push(PDFNumber.of(n));

  const base: Record<string, unknown> = {
    Type: 'Annot',
    Subtype: 'Link',
    Rect: rectArray(ctx, el),
    Border: border,
    F: PDFNumber.of(4),
  };
  if (el.border) base.C = colorArray(ctx, '#2563eb');

  if (el.target.kind === 'url') {
    const url = el.target.url.trim();
    if (!url) return;
    base.A = ctx.out.context.obj({
      Type: 'Action',
      S: 'URI',
      URI: written(normalizeUrl(url)),
    });
  } else {
    const ref = ctx.refForPage(el.target.pageId);
    if (!ref) return;
    const dest = PDFArray.withContext(ctx.out.context);
    dest.push(ref as never);
    dest.push(PDFName.of('Fit'));
    base.Dest = dest;
  }

  ctx.page.node.addAnnot(ctx.out.context.register(ctx.out.context.obj(base as never)));
}
