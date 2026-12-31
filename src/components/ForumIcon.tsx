import React, { useEffect, useState } from 'react';

interface ForumIconProps {
  fid: number;
  stid?: number;
  iconUrl: string;
  name: string;
}

export const ForumIcon: React.FC<ForumIconProps> = ({ fid, stid, iconUrl, name }) => {
  const candidates = React.useMemo(() => {
    const list = [iconUrl];
    if (stid) {
      list.push(`https://img4.nga.cn/ngabbs/nga_classic/f/app/${fid}.png`);
    }
    list.push('https://img4.nga.cn/ngabbs/nga_classic/f/app/0.png');
    return Array.from(new Set(list.filter(Boolean)));
  }, [fid, stid, iconUrl]);

  const [step, setStep] = useState(0);

  useEffect(() => {
    setStep(0);
  }, [iconUrl, fid, stid]);

  const currentSrc = candidates[step];

  return (
    <div className="forum-icon-wrap">
      {currentSrc ? (
        <img
          src={currentSrc}
          alt={name}
          className="forum-icon-img"
          loading="lazy"
          onError={() => setStep((s) => s + 1)}
        />
      ) : (
        <span style={{ fontSize: 18, fontWeight: 700, color: '#A97434' }}>
          {name.slice(0, 1)}
        </span>
      )}
    </div>
  );
};
