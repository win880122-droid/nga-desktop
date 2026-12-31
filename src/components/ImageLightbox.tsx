import React, { useEffect, useState } from 'react';
import { ExternalLink, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

interface ImageLightboxProps {
  src: string | null;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({ src, onClose }) => {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    setScale(1);
  }, [src]);

  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div className="lightbox-backdrop" onClick={onClose}>
      <div className="lightbox-toolbar" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="btn" onClick={() => setScale((s) => Math.max(0.4, s - 0.25))} title="缩小">
          <ZoomOut size={15} />
        </button>
        <button type="button" className="btn" onClick={() => setScale((s) => Math.min(3, s + 0.25))} title="放大">
          <ZoomIn size={15} />
        </button>
        <button type="button" className="btn" onClick={() => setScale(1)} title="重置">
          <RotateCcw size={15} />
        </button>
        <button type="button" className="btn" onClick={() => void window.nga.openExternal(src)} title="在浏览器打开原图">
          <ExternalLink size={15} />
        </button>
        <button type="button" className="btn" onClick={onClose} title="关闭 (Esc)">
          <X size={15} />
        </button>
      </div>
      <img
        src={src}
        alt="预览"
        className="lightbox-img"
        style={{ transform: `scale(${scale})` }}
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );
};
