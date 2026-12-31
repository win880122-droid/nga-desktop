import React, { useEffect, useRef, useState } from 'react';
import { CaseSensitive } from 'lucide-react';
import { useOutsideDismiss } from '@/hooks/useOutsideDismiss';

interface FontSizeControlProps {
  fontSize: number;
  onFontSizeChange: (size: number) => void;
}

export const FontSizeControl: React.FC<FontSizeControlProps> = ({ fontSize, onFontSizeChange }) => {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(fontSize);
  const container = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  useOutsideDismiss(open, () => setOpen(false), () => [container.current]);

  useEffect(() => {
    const input = slider.current;
    if (!open || !input) return;
    // Native change fires on release, while input previews each step during a drag.
    const commit = () => onFontSizeChange(input.valueAsNumber);
    input.addEventListener('change', commit);
    return () => input.removeEventListener('change', commit);
  }, [open, onFontSizeChange]);

  useEffect(() => {
    if (!open) return;
    const style = document.documentElement.style;
    style.setProperty('--content-font-size', preview + 'px');
    return () => style.setProperty('--content-font-size', fontSize + 'px');
  }, [open, preview, fontSize]);

  return (
    <div className="font-size-control" ref={container}>
      <button
        type="button"
        className={`cmd-btn${open ? ' active' : ''}`}
        title="调整字号"
        aria-label="调整字号"
        aria-expanded={open}
        onClick={() => {
          setPreview(fontSize);
          setOpen(!open);
        }}
      >
        <CaseSensitive size={18} />
      </button>
      {open && (
        <div className="popover-menu font-size-popover">
          <div className="font-size-label">
            正文字号
            <output>{preview} px</output>
          </div>
          <div className="font-size-track">
            <span aria-hidden="true">小</span>
            <input
              autoFocus
              ref={slider}
              type="range"
              aria-label="正文字号"
              aria-valuetext={preview + ' 像素'}
              min={12}
              max={22}
              step={1}
              defaultValue={fontSize}
              onInput={(event) => setPreview(event.currentTarget.valueAsNumber)}
            />
            <span aria-hidden="true">大</span>
          </div>
        </div>
      )}
    </div>
  );
};
