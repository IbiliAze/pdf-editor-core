////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Alert, Button, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { MM, parsePageRange, useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { cropThese, showWhole, useCropping } from '../application/crop';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { cropPages, croppedBy, sizeInWords, type Margins } from '../domain/crop';
import { rangeOf } from '../domain/split';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './CropDialog.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Modal from '../../../components/Modal';
import NumberField, { tenths } from '../../../components/NumberField';
////////////////////////////////////////////////////////////////////////////////////////??

const SIDES: { side: keyof Margins; label: string }[] = [
  { side: 'top', label: 'Off the top' },
  { side: 'bottom', label: 'Off the bottom' },
  { side: 'left', label: 'Off the left' },
  { side: 'right', label: 'Off the right' },
];

/** Wider than any page that a PDF can hold. */
const MOST = 5100;

const inMm = (points: number): number => Math.round((points / MM) * 10) / 10;

const OpenCropDialog = ({ asking, onClose }: { asking: { pageIds: readonly string[]; margins: Margins }; onClose: () => void }) => {
  const pages = useDocument(s => s.pages);
  const [range, setRange] = useState(() => rangeOf(pages.flatMap(({ id }, index) => (asking.pageIds.includes(id) ? [index] : []))));
  const [margins, setMargins] = useState(asking.margins);

  const chosen = parsePageRange(range, pages.length).map(index => pages[index]);
  const ids = chosen.map(({ id }) => id);
  const { tooSmall } = cropPages(chosen, ids, margins);
  const first = chosen.find(({ id }) => !tooSmall.includes(id));
  const left = first && croppedBy(first, margins);
  const isAnyCropped = chosen.some(({ crop }) => crop);

  const outcome = () => {
    if (!first || !left) return 'Nothing would be left. Cut off less.';
    const size = sizeInWords(left.crop ?? { w: left.width, h: left.height });
    const others = tooSmall.length ? ` ${tooSmall.length} of these pages will stay as they are, because they are too small for that.` : '';
    return chosen.length === 1 ? `Leaves ${size}.` : `Leaves ${size} of page ${pages.indexOf(first) + 1}.${others}`;
  };

  return (
    <Modal
      title="Crop pages"
      onClose={onClose}
      footer={
        <>
          {isAnyCropped && (
            <Button
              variant="default"
              onClick={() => {
                showWhole(ids);
                onClose();
              }}
            >
              {chosen.length === 1 ? 'Show the whole page' : 'Show whole pages'}
            </Button>
          )}
          <Button
            disabled={!left}
            onClick={() => {
              cropThese(ids, margins);
              onClose();
            }}
          >
            Crop
          </Button>
        </>
      }
    >
      <TextInput
        label="Pages"
        description="Write all, or for example 1-3, 7."
        error={!chosen.length && 'That range does not match any pages. Check the numbers.'}
        value={range}
        onChange={event => setRange(event.currentTarget.value)}
      />
      <div className={classes.margins}>
        {SIDES.map(({ side, label }, i) => (
          <NumberField
            key={side}
            label={label}
            suffix=" mm"
            {...tenths}
            data-autofocus={i === 0 || undefined}
            min={0}
            max={MOST}
            value={inMm(margins[side])}
            onNumber={mm => setMargins(all => ({ ...all, [side]: mm * MM }))}
          />
        ))}
      </div>
      {chosen.length > 0 && (
        <Text size="sm" c={left ? 'dimmed' : 'negative'} role="status">
          {outcome()}
        </Text>
      )}
      <Alert color="accent">
        <Text size="sm">
          Cropping hides what is outside and removes nothing: it stays in the file, and others can show it again. To remove something, use Redact.
        </Text>
      </Alert>
    </Modal>
  );
};

const CropDialog = () => {
  const asking = useCropping(s => s.asking);
  return asking && <OpenCropDialog asking={asking} onClose={() => useCropping.setState({ asking: null })} />;
};

export default CropDialog;
