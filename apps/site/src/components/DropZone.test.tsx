////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HANDOVER } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { leaveFile, UnreadableFileError } from '../handover';
import { goTo } from '../navigation';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import DropZone from './DropZone';
////////////////////////////////////////////////////////////////////////////////////////??

vi.mock('../navigation', () => ({ goTo: vi.fn() }));
vi.mock('../handover', async original => ({ ...(await original<object>()), leaveFile: vi.fn() }));

const zone = (
  <DropZone title="Open a PDF to redact it" editor="/app?task=redact" editorWithFile="/app?task=redact&dropped=1" handover={HANDOVER}>
    drawing
  </DropZone>
);
const HINT = 'Choose a file, or drop it anywhere on this page. It stays in your browser.';
const pdf = new File(['%PDF'], 'lease.pdf', { type: 'application/pdf' });
const text = new File(['hello'], 'notes.txt', { type: 'text/plain' });

const button = () => screen.getByRole('button', { name: 'Open a PDF' });
const card = () => document.querySelector('.card');
const drag = (type: 'dragover' | 'dragleave' | 'drop', files: File[], relatedTarget: Element | null = null) => {
  const event = Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, relatedTarget }), {
    dataTransfer: { types: files.length ? ['Files'] : ['text/plain'], files },
  });
  act(() => void document.body.dispatchEvent(event));
  return event;
};

beforeEach(() => {
  vi.mocked(leaveFile).mockReset().mockResolvedValue();
  vi.mocked(goTo).mockReset();
});

it('is a link to the editor until there is JavaScript to do better', () => {
  document.body.innerHTML = renderToStaticMarkup(zone);
  expect(screen.getByRole('link', { name: 'Open a PDF' })).toHaveAttribute('href', '/app?task=redact');
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  document.body.innerHTML = '';
});

describe('a PDF', () => {
  it('that is dropped anywhere on the page is left for the editor, which is then opened', async () => {
    render(zone);
    expect(drag('dragover', [pdf]).defaultPrevented).toBe(true);
    expect(card()).toHaveAttribute('data-over');
    // The browser would open the file itself.
    expect(drag('drop', [pdf]).defaultPrevented).toBe(true);
    expect(card()).not.toHaveAttribute('data-over');
    await waitFor(() => expect(goTo).toHaveBeenCalledExactlyOnceWith('/app?task=redact&dropped=1'));
    expect(leaveFile).toHaveBeenCalledExactlyOnceWith(pdf, HANDOVER);
  });

  it('that is chosen goes the same way', async () => {
    render(zone);
    const input = screen.getByLabelText<HTMLInputElement>('Choose a PDF');
    const asked = vi.spyOn(input, 'click');
    fireEvent.click(button());
    expect(asked).toHaveBeenCalledOnce();
    fireEvent.change(input, { target: { files: [pdf] } });
    await waitFor(() => expect(goTo).toHaveBeenCalledOnce());
  });

  it('is one at a time: the page says that it is on its way, and takes no other', async () => {
    render(zone);
    drag('drop', [pdf]);
    expect(screen.getByRole('status')).toHaveTextContent('Opening lease.pdf…');
    expect(button()).toBeDisabled();
    drag('drop', [pdf]);
    await waitFor(() => expect(goTo).toHaveBeenCalledOnce());
    expect(leaveFile).toHaveBeenCalledOnce();
    // Back from the editor, to the page as the browser kept it.
    fireEvent(window, new Event('pageshow'));
    expect(button()).toBeEnabled();
    expect(screen.getByRole('status')).toHaveTextContent(HINT);
  });
});

describe('what cannot be opened', () => {
  it('is refused, saying what to do, until something is that can', async () => {
    render(zone);
    drag('drop', [text]);
    expect(screen.getByRole('alert')).toHaveTextContent('Only PDF files can be opened here. Choose a file that ends in .pdf.');
    expect(leaveFile).not.toHaveBeenCalled();
    drag('drop', [pdf]);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await waitFor(() => expect(goTo).toHaveBeenCalledOnce());
  });

  it('may be a file that has gone', async () => {
    vi.mocked(leaveFile).mockRejectedValue(new UnreadableFileError());
    render(zone);
    drag('drop', [pdf]);
    expect(await screen.findByRole('alert')).toHaveTextContent('That file could not be read. If it has moved, find it again and choose it.');
    expect(button()).toBeEnabled();
    expect(goTo).not.toHaveBeenCalled();
  });

  it('is nothing at all when the chooser is closed again', () => {
    render(zone);
    fireEvent.change(screen.getByLabelText('Choose a PDF'), { target: { files: [] } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('dragging', () => {
  it('ends when the pointer leaves the window, and not when it goes from one thing to the next', () => {
    render(zone);
    drag('dragover', [pdf]);
    drag('dragleave', [pdf], document.body);
    expect(card()).toHaveAttribute('data-over');
    drag('dragleave', [pdf]);
    expect(card()).not.toHaveAttribute('data-over');
  });

  it('is left to the browser when it is words and not a file', () => {
    render(zone);
    expect(drag('dragover', []).defaultPrevented).toBe(false);
    expect(drag('drop', []).defaultPrevented).toBe(false);
    expect(card()).not.toHaveAttribute('data-over');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('is nobody’s business once the zone has gone', () => {
    render(zone).unmount();
    expect(drag('dragover', [pdf]).defaultPrevented).toBe(false);
  });
});
