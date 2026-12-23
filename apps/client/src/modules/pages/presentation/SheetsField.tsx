////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Checkbox, NativeSelect, Text } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { PAGE_SIZES } from '../../document';
import type { DownloadFieldProps } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { PAGES_PER_LEAFLET, type SheetLayout, type Sheets } from '../domain/sheets';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './SheetsField.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

const LAYOUTS: { value: string; layout?: SheetLayout; label: string }[] = [
  { value: '1', label: '1, as they are' },
  { value: '2', layout: 2, label: '2' },
  { value: '4', layout: 4, label: '4' },
  { value: '6', layout: 6, label: '6' },
  { value: '9', layout: 9, label: '9' },
  { value: 'booklet', layout: 'booklet', label: 'Booklet, to fold' },
];

const AT_FIRST: Omit<Sheets, 'layout'> = { paper: 'A4', frames: false };

const counted = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`;

const outcome = ({ layout, paper }: Sheets, pages: number): string => {
  if (layout !== 'booklet') return `Makes ${counted(Math.ceil(pages / layout), 'side')} of ${paper}.`;
  const sheets = Math.ceil(pages / PAGES_PER_LEAFLET);
  const blank = sheets * PAGES_PER_LEAFLET - pages;
  const rest = blank ? `, with ${counted(blank, 'blank page')} at the end` : '';
  return `Makes ${counted(sheets, 'sheet')} of ${paper}${rest}. Print on both sides, flipped on the short edge, then fold in the middle.`;
};

/** For paper: several pages on one side of a sheet, or a booklet. */
const SheetsField = ({ options: { sheets }, change, pageIds }: DownloadFieldProps) => {
  const choose = (value: string) => {
    const layout = LAYOUTS.find(known => known.value === value)?.layout;
    change({ sheets: layout && { ...AT_FIRST, ...sheets, layout } });
  };

  return (
    <>
      <NativeSelect
        label="Pages per sheet"
        data={LAYOUTS.map(({ value, label }) => ({ value, label }))}
        value={String(sheets?.layout ?? 1)}
        onChange={event => choose(event.currentTarget.value)}
      />
      {sheets && (
        <div className={classes.more}>
          <NativeSelect
            label="Paper"
            data={Object.keys(PAGE_SIZES)}
            value={sheets.paper}
            onChange={event => change({ sheets: { ...sheets, paper: event.currentTarget.value } })}
          />
          <Checkbox
            label="Thin frames around the pages"
            checked={sheets.frames}
            onChange={event => change({ sheets: { ...sheets, frames: event.currentTarget.checked } })}
          />
          {pageIds.length > 0 && (
            <Text size="sm" role="status">
              {outcome(sheets, pageIds.length)}
            </Text>
          )}
          <Text size="sm" c="dimmed">
            This file is for printing. Links, notes, bookmarks and attachments are left out, and what is filled in on a form cannot be changed any more.
          </Text>
        </div>
      )}
    </>
  );
};

export default SheetsField;
