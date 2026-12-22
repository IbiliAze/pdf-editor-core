export type FontFamily =
  | 'Helvetica'
  | 'Times'
  | 'Courier'
  | 'Arimo'
  | 'Tinos'
  | 'Cousine'
  | 'Carlito'
  | 'Caladea'
  | 'Roboto'
  | 'Open Sans'
  | 'Lato'
  | 'Montserrat'
  | 'Merriweather'
  | 'Playfair Display'
  | 'Great Vibes';

/** Font match for a text run. */
export interface FontSpec {
  family: FontFamily;
  bold: boolean;
  italic: boolean;
}

export interface TextStyle {
  family: FontFamily;
  bold: boolean;
  italic: boolean;
  size: number;
  color: string;
}
