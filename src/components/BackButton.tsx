import React from 'react';
import { ChevronLeft } from 'lucide-react';

export const BackButton: React.FC<{ onBack: () => void }> = ({ onBack }) => (
  <button type="button" className="cmd-btn back-btn" aria-label="返回" title="返回 (Cmd/Ctrl+[)" onClick={onBack}>
    <ChevronLeft size={18} aria-hidden="true" />
    返回
  </button>
);
