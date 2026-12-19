import { useEffect, useRef, useState } from 'react';
import { removePhoto, uploadPhoto } from '../lib/api';
import { Avatar, ErrorLine } from '../ui';

const VIEW = 240; // crop circle on screen, px
const OUT = 320;  // saved photo, px square

interface Props {
  userId: string;
  name: string;
  color: string | null;
  photo: string | null;
  photoV: number | null;
  onDone: (photoV: number | null) => void;
  onClose: () => void;
}

/** Edit a man's photo: pick one, drag and zoom it into the circle, save. Or remove it. */
export function PhotoSheet({ userId, name, color, photo, photoV, onDone, onClose }: Props) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const base = img ? Math.max(VIEW / img.naturalWidth, VIEW / img.naturalHeight) : 1;
  const w = img ? img.naturalWidth * base * zoom : VIEW;
  const h = img ? img.naturalHeight * base * zoom : VIEW;
  const clamp = (x: number, y: number) => ({ x: Math.min(0, Math.max(VIEW - w, x)), y: Math.min(0, Math.max(VIEW - h, y)) });

  // Keep the photo covering the circle when zoom changes, around the center.
  useEffect(() => {
    setPos((p) => clamp(p.x, p.y));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, img]);

  function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const b = Math.max(VIEW / im.naturalWidth, VIEW / im.naturalHeight);
      setImg(im);
      setZoom(1);
      setPos({ x: (VIEW - im.naturalWidth * b) / 2, y: (VIEW - im.naturalHeight * b) / 2 });
    };
    im.onerror = () => setError('That file isn\'t a photo this phone can open. Try another.');
    im.src = url;
  }

  function onZoom(z: number) {
    // Zoom around the circle's center.
    const cx = VIEW / 2 - pos.x, cy = VIEW / 2 - pos.y;
    const k = z / zoom;
    setZoom(z);
    setPos({ x: VIEW / 2 - cx * k, y: VIEW / 2 - cy * k });
  }

  async function save() {
    if (!img) return;
    setBusy(true);
    setError(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = OUT;
      canvas.height = OUT;
      const ctx = canvas.getContext('2d')!;
      const k = OUT / VIEW;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, pos.x * k, pos.y * k, w * k, h * k);
      const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Couldn\'t save that photo.'))), 'image/jpeg', 0.85));
      onDone(await uploadPhoto(userId, blob, photoV));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm('Remove your photo?')) return;
    setBusy(true);
    try {
      await removePhoto(userId, photoV);
      onDone(null);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet photo-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Edit your photo">
        <div className="spread"><h3 style={{ margin: 0 }}>Your photo</h3><button className="linkbtn" onClick={onClose}>Cancel</button></div>

        {img ? (
          <>
            <div className="crop" style={{ width: VIEW, height: VIEW }}
              onPointerDown={(e) => { (e.target as Element).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y }; }}
              onPointerMove={(e) => { const d = drag.current; if (d) setPos(clamp(d.px + e.clientX - d.x, d.py + e.clientY - d.y)); }}
              onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
              <img src={img.src} alt="" draggable={false} style={{ width: w, height: h, transform: `translate(${pos.x}px, ${pos.y}px)` }} />
            </div>
            <p className="helper center">Drag to move. Slide to zoom.</p>
            <input className="zoom" type="range" min={1} max={3} step={0.01} value={zoom} onChange={(e) => onZoom(Number(e.target.value))} aria-label="Zoom" />
            <ErrorLine error={error} />
            <button className="btn" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
            <button className="btn secondary" style={{ marginTop: 10 }} onClick={() => fileRef.current?.click()} disabled={busy}>Pick another</button>
          </>
        ) : (
          <>
            <div className="photo-now"><Avatar name={name} color={color} photo={photo} size={160} /></div>
            <ErrorLine error={error} />
            <button className="btn" onClick={() => fileRef.current?.click()} disabled={busy}>{photo ? 'Choose a new photo' : 'Choose a photo'}</button>
            {photoV && <button className="btn secondary" style={{ marginTop: 10 }} onClick={remove} disabled={busy}>Remove photo</button>}
            {photo && !photoV && <p className="helper center">This is your Google photo. Choose one to use instead.</p>}
          </>
        )}
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
    </div>
  );
}
