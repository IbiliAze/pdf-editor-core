////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { cssFontFor, useDocument, windowOf, type FontSpec, type TextBand } from '../../document';
import { useEditor, type PageLayerProps } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { batesAt } from '../domain/bates';
import { fillTemplate, inRange as isInRange, numberSlot } from '../domain/layout';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './DecorationLayer.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** Non-interactive preview of the document decorations on one page. */
export default function DecorationLayer({ page, index }: PageLayerProps) {
  const decorations = useDocument(s => s.decorations);
  const zoom = useEditor(s => s.zoom);
  const total = useDocument(s => s.pages.length);
  const fileName = useDocument(s => s.fileName);

  const { watermark, pageNumbers, bates, header, footer } = decorations;
  if (!watermark && !pageNumbers && !bates && !header && !footer) return null;

  const inRange = (range: string | undefined) => isInRange(range, index, total);
  const batesNumber = bates && batesAt(bates, index, total);
  const shown = windowOf(page);

  return (
    <div className={classes.layer}>
      {watermark && inRange(watermark.pages) && (
        <div
          className={classes.watermark}
          style={{
            left: (shown.x + shown.w / 2) * zoom,
            top: (shown.y + shown.h / 2) * zoom,
            fontSize: watermark.size * zoom,
            color: watermark.color,
            opacity: watermark.opacity,
            transform: `translate(-50%, -50%) rotate(${watermark.angle}deg)`,
            ...cssFontFor(watermark.font),
          }}
        >
          {watermark.text}
        </div>
      )}

      {pageNumbers && inRange(pageNumbers.pages) && (
        <Band
          text={fillTemplate(pageNumbers.template, index, total, fileName, pageNumbers.startAt)}
          slot={numberSlot(pageNumbers.position, shown, pageNumbers.margin, pageNumbers.size)}
          size={pageNumbers.size}
          color={pageNumbers.color}
          font={pageNumbers.font}
          zoom={zoom}
        />
      )}

      {bates && batesNumber && (
        <Band
          text={batesNumber}
          slot={numberSlot(bates.position, shown, bates.margin, bates.size)}
          size={bates.size}
          color={bates.color}
          font={bates.font}
          zoom={zoom}
        />
      )}

      {(
        [
          [header, true],
          [footer, false],
        ] as [TextBand | undefined, boolean][]
      ).map(([band, atTop]) =>
        band && inRange(band.pages)
          ? (['left', 'center', 'right'] as const).map(align =>
              band[align]?.trim() ? (
                <Band
                  key={`${atTop}-${align}`}
                  text={fillTemplate(band[align], index, total, fileName)}
                  slot={{ ...numberSlot(atTop ? 'tl' : 'bl', shown, band.margin, band.size), align }}
                  size={band.size}
                  color={band.color}
                  font={band.font}
                  zoom={zoom}
                />
              ) : null,
            )
          : null,
      )}
    </div>
  );
}

function Band({
  text,
  slot,
  size,
  color,
  font,
  zoom,
}: {
  text: string;
  slot: { x: number; y: number; width: number; align: 'left' | 'center' | 'right' };
  size: number;
  color: string;
  font: FontSpec;
  zoom: number;
}) {
  return (
    <div
      className={classes.band}
      style={{
        left: slot.x * zoom,
        top: slot.y * zoom,
        width: slot.width * zoom,
        fontSize: size * zoom,
        lineHeight: 1.2,
        textAlign: slot.align,
        color,
        ...cssFontFor(font),
      }}
    >
      {text}
    </div>
  );
}
