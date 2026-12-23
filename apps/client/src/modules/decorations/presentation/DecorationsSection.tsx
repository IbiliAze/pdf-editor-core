////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { NativeSelect, Slider, Text, TextInput } from '@mantine/core';
import { useId } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { FAMILIES, familyLabel, useDocument, type FontFamily, type PageNumbers, type TextBand, type Watermark } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { newBand, newBates, newPageNumbers, newWatermark } from '../domain/defaults';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import NumberField, { tenths } from '../../../components/NumberField';
import BatesFields from './BatesFields';
import { ColourField, Decoration, PagesField, Row, WhereField, type Editing } from './Decoration';
////////////////////////////////////////////////////////////////////////////////////////??

const PLACES = [
  { place: 'left', label: 'On the left' },
  { place: 'center', label: 'In the centre' },
  { place: 'right', label: 'On the right' },
] as const;

const WatermarkFields = ({ value, change }: Editing<Watermark>) => {
  const opacityId = useId();
  return (
    <>
      <TextInput size="xs" label="Words" value={value.text} onChange={event => change({ text: event.currentTarget.value })} />
      <Row>
        <NumberField label="Size" {...tenths} min={8} max={300} value={value.size} onNumber={size => change({ size })} />
        <NumberField label="Angle" min={-90} max={90} value={value.angle} onNumber={angle => change({ angle })} />
      </Row>
      <ColourField value={value.color} onColour={color => change({ color })} />
      <div>
        <Text id={opacityId} size="xs" fw={500} mb={8}>
          Opacity
        </Text>
        <Slider
          thumbProps={{ 'aria-labelledby': opacityId }}
          min={5}
          max={100}
          label={percent => `${percent}%`}
          value={Math.round(value.opacity * 100)}
          onChange={percent => change({ opacity: percent / 100 })}
        />
      </div>
      <PagesField value={value.pages} onPages={pages => change({ pages })} />
    </>
  );
};

const NumberFields = ({ value, change }: Editing<PageNumbers>) => (
  <>
    <TextInput
      size="xs"
      label="Words"
      description="{n} is the page, {N} the last one."
      value={value.template}
      onChange={event => change({ template: event.currentTarget.value })}
    />
    <WhereField value={value.position} onWhere={position => change({ position })} />
    <Row>
      <NumberField label="Size" {...tenths} min={5} max={48} value={value.size} onNumber={size => change({ size })} />
      <NumberField label="Starts at" min={1} max={99_999} value={value.startAt} onNumber={startAt => change({ startAt })} />
    </Row>
    <ColourField value={value.color} onColour={color => change({ color })} />
  </>
);

const BandFields = ({ value, change }: Editing<TextBand>) => (
  <>
    {PLACES.map(({ place, label }) => (
      <TextInput key={place} size="xs" label={label} value={value[place]} onChange={event => change({ [place]: event.currentTarget.value })} />
    ))}
    <Row>
      <NativeSelect
        size="xs"
        label="Font"
        data={FAMILIES.map(family => ({ value: family, label: familyLabel(family) }))}
        value={value.font.family}
        onChange={event => change({ font: { ...value.font, family: event.currentTarget.value as FontFamily } })}
      />
      <NumberField label="Size" {...tenths} min={5} max={48} value={value.size} onNumber={size => change({ size })} />
    </Row>
  </>
);

/** Watermark, page numbers, Bates numbers, header and footer, seen on every page as they are set. */
export default function DecorationsSection() {
  const { watermark, pageNumbers, bates, header, footer } = useDocument(s => s.decorations);
  const set = useDocument(s => s.setDecorations);

  return (
    <>
      <Decoration title="Watermark" on={!!watermark} onSwitch={on => set({ watermark: on ? newWatermark() : undefined })}>
        {watermark && <WatermarkFields value={watermark} change={patch => set({ watermark: { ...watermark, ...patch } })} />}
      </Decoration>
      <Decoration title="Page numbers" on={!!pageNumbers} onSwitch={on => set({ pageNumbers: on ? newPageNumbers() : undefined })}>
        {pageNumbers && <NumberFields value={pageNumbers} change={patch => set({ pageNumbers: { ...pageNumbers, ...patch } })} />}
      </Decoration>
      <Decoration title="Bates numbers" on={!!bates} onSwitch={on => set({ bates: on ? newBates() : undefined })}>
        {bates && <BatesFields value={bates} change={patch => set({ bates: { ...bates, ...patch } })} />}
      </Decoration>
      <Decoration title="Header" on={!!header} onSwitch={on => set({ header: on ? newBand('{filename}') : undefined })}>
        {header && <BandFields value={header} change={patch => set({ header: { ...header, ...patch } })} />}
      </Decoration>
      <Decoration title="Footer" on={!!footer} onSwitch={on => set({ footer: on ? newBand() : undefined })}>
        {footer && <BandFields value={footer} change={patch => set({ footer: { ...footer, ...patch } })} />}
      </Decoration>
    </>
  );
}
