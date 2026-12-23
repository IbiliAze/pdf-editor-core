////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createElement } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { nid } from '../document';
import { boxGeometry, boxTool, type Contribution, type ElementKind } from '../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { redactedPageIds, type RedactElement } from './domain/redactElement';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { rasterizePage } from './infrastructure/rasterize';
import { tellCropped } from './infrastructure/tellCropped';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { IconRedact } from '../../components/icons';
import RedactView from './presentation/RedactView';
////////////////////////////////////////////////////////////////////////////////////////??

const MIN_DRAG = 3;

const redactKind: ElementKind<RedactElement> = {
  type: 'redact',
  redacts: true,
  layer: 0,
  render: (el, ctx) => createElement(RedactView, { el, ctx }),
  // It is part of the picture its page becomes, so there is nothing to draw.
  draw: async () => undefined,
  ...boxGeometry<RedactElement>(),
};

export const redaction: Contribution = {
  name: 'redaction',
  elements: [redactKind],
  exportSteps: [{ name: 'cropped', at: 'finalize', order: 55, run: tellCropped }],
  picturer: { pages: redactedPageIds, picture: rasterizePage },
  tools: [
    {
      id: 'redact',
      label: 'Redact',
      icon: IconRedact,
      group: 'protect',
      order: 30,
      task: 'redact',
      behaviour: boxTool<RedactElement>({
        type: 'redact',
        make: ({ page, point }) => ({ id: nid(), type: 'redact', pageId: page.id, ...point, w: 0, h: 0 }),
        meant: (width, height) => width >= MIN_DRAG && height >= MIN_DRAG,
      }),
      hint: 'Drag over anything that must be removed. Redacted pages are exported as images without what is under the box, so the rest of that page stops being selectable text. The same words elsewhere stay until you mark them too.',
    },
  ],
};
