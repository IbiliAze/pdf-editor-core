////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, CloseButton, FileInput, Tabs, TextInput } from '@mantine/core';
import { IconPhoto } from '@eightmile/icons/dynamic';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Point } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { INKS } from '../domain/inks';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { removeWhiteBackground, renderTypedSignature, strokePath, trimTransparent } from '../infrastructure/signatureImage';
import { loadSignatures, removeSignature, saveSignature } from '../infrastructure/signatureStorage';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './SignatureModal.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Modal from '../../../components/Modal';
import Swatches from './Swatches';
////////////////////////////////////////////////////////////////////////////////////////??

type Tab = 'draw' | 'type' | 'upload';

const TABS: { value: Tab; label: string }[] = [
  { value: 'draw', label: 'Draw' },
  { value: 'type', label: 'Type' },
  { value: 'upload', label: 'Upload' },
];

const SCRIPT_FONTS = [
  { label: 'Great Vibes', css: "'Great Vibes', cursive" },
  { label: 'Playfair Display', css: "'Playfair Display', serif" },
  { label: 'Merriweather', css: "'Merriweather', serif" },
];

interface Props {
  onClose: () => void;
  onPick: (dataUrl: string) => void;
}

export default function SignatureModal({ onClose, onPick }: Props) {
  const [tab, setTab] = useState<Tab>('draw');
  const [ink, setInk] = useState<string>(INKS[0].value);
  const [typed, setTyped] = useState('');
  const [fontIndex, setFontIndex] = useState(0);
  const [saved, setSaved] = useState<string[]>(() => loadSignatures());
  const [uploaded, setUploaded] = useState<string | null>(null);
  const [isUnreadable, setIsUnreadable] = useState(false);
  const [dirty, setDirty] = useState(false);

  // As state and not as a ref: a dialog is put in the page a moment after this has run, and the pad is sized once it is there.
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<Point[][]>([]);
  const currentRef = useRef<Point[] | null>(null);

  const repaint = useCallback(() => {
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const all = currentRef.current ? [...strokesRef.current, currentRef.current] : strokesRef.current;
    for (const stroke of all) strokePath(ctx, stroke, 3.2, ink);
  }, [canvas, ink]);

  useEffect(() => {
    if (!canvas) return;
    canvas.width = canvas.clientWidth * (window.devicePixelRatio || 1);
    canvas.height = canvas.clientHeight * (window.devicePixelRatio || 1);
    const ctx = canvas.getContext('2d');
    ctx?.scale(window.devicePixelRatio || 1, window.devicePixelRatio || 1);
    repaint();
  }, [canvas, tab, repaint]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const commit = async () => {
    let dataUrl: string | null = null;
    if (tab === 'draw') {
      if (!canvas || !strokesRef.current.length) return;
      dataUrl = trimTransparent(canvas).toDataURL('image/png');
    } else if (tab === 'type') {
      if (!typed.trim()) return;
      const c = await renderTypedSignature(typed, SCRIPT_FONTS[fontIndex].css, ink);
      dataUrl = c.toDataURL('image/png');
    } else if (uploaded) {
      dataUrl = uploaded;
    }
    if (!dataUrl) return;
    setSaved(saveSignature(dataUrl));
    onPick(dataUrl);
  };

  const onUpload = async (file: File) => {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
    setIsUnreadable(!bitmap);
    if (!bitmap) {
      setUploaded(null);
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
    bitmap.close?.();
    setUploaded(removeWhiteBackground(canvas).toDataURL('image/png'));
  };

  const clear = () => {
    strokesRef.current = [];
    currentRef.current = null;
    setDirty(false);
    repaint();
  };

  const isReady = { draw: dirty, type: typed.trim() !== '', upload: uploaded !== null }[tab];

  return (
    <Modal
      title="Add a signature"
      width={540}
      onClose={onClose}
      footer={
        <>
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!isReady} onClick={() => void commit()}>
            Place signature
          </Button>
        </>
      }
    >
      <Tabs value={tab} onChange={value => setTab(value as Tab)}>
        <Tabs.List mb={14} aria-label="How to sign">
          {TABS.map(({ value, label }) => (
            <Tabs.Tab key={value} value={value}>
              {label}
            </Tabs.Tab>
          ))}
        </Tabs.List>

        <Tabs.Panel value="draw">
          <canvas
            ref={setCanvas}
            className={classes.pad}
            aria-label="Draw your signature here"
            onPointerDown={event => {
              event.currentTarget.setPointerCapture(event.pointerId);
              currentRef.current = [point(event)];
              repaint();
            }}
            onPointerMove={event => {
              if (!currentRef.current) return;
              currentRef.current.push(point(event));
              repaint();
            }}
            onPointerUp={() => {
              if (currentRef.current?.length) {
                strokesRef.current.push(currentRef.current);
                setDirty(true);
              }
              currentRef.current = null;
              repaint();
            }}
          />
          <div className={classes.row}>
            <Swatches label="Ink" colours={INKS} value={ink} onChoose={setInk} />
            <Button size="xs" variant="default" disabled={!dirty} onClick={clear}>
              Clear
            </Button>
          </div>
        </Tabs.Panel>

        <Tabs.Panel value="type">
          <TextInput label="Your name" placeholder="Alex Morgan" value={typed} onChange={event => setTyped(event.currentTarget.value)} />
          <div role="group" aria-label="Hand" className={classes.hands}>
            {SCRIPT_FONTS.map(({ label, css }, i) => (
              <button
                key={label}
                type="button"
                className={classes.hand}
                style={{ fontFamily: css, color: ink }}
                aria-pressed={fontIndex === i}
                aria-label={label}
                onClick={() => setFontIndex(i)}
              >
                {typed || 'Your name'}
              </button>
            ))}
          </div>
          <div className={classes.row}>
            <Swatches label="Ink" colours={INKS} value={ink} onChoose={setInk} />
          </div>
        </Tabs.Panel>

        <Tabs.Panel value="upload">
          <FileInput
            label="A photo or a scan"
            placeholder="Choose a PNG or JPEG"
            accept="image/png,image/jpeg"
            leftSection={<IconPhoto size={18} aria-hidden />}
            description="The background is removed, so the signature sits on the page rather than in a white box."
            error={isUnreadable && 'That picture could not be read. Choose a PNG or JPEG.'}
            onChange={file => file && void onUpload(file)}
          />
          {uploaded && <img className={classes.uploaded} src={uploaded} alt="Your signature" />}
        </Tabs.Panel>
      </Tabs>

      {saved.length > 0 && (
        <section aria-label="Saved in this browser" className={classes.saved}>
          <h3 className={classes.savedTitle}>Saved in this browser</h3>
          <ul className={classes.savedList}>
            {saved.map((signature, i) => (
              <li key={signature}>
                <button
                  type="button"
                  className={classes.savedOne}
                  aria-label={`Use saved signature ${i + 1}`}
                  title="Use this signature"
                  onClick={() => onPick(signature)}
                >
                  <img src={signature} alt="" />
                </button>
                <CloseButton
                  size="sm"
                  aria-label={`Forget saved signature ${i + 1}`}
                  title="Forget this signature"
                  onClick={() => setSaved(removeSignature(signature))}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </Modal>
  );
}
