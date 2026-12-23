const KEY = 'em-pdf-keep-documents';
const OFF = 'off';

/** The choice where the browser writes nothing down. It lasts as long as the page. */
let unwritten: boolean | null = null;

/** Whether documents are kept in this browser. They are until somebody says otherwise, and only that is written down. */
export const isKeepingChosen = (): boolean => {
  try {
    return unwritten ?? localStorage.getItem(KEY) !== OFF;
  } catch {
    return true;
  }
};

export const chooseKeeping = (isOn: boolean): void => {
  unwritten = null;
  try {
    if (isOn) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, OFF);
  } catch {
    unwritten = isOn;
  }
};
