import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Dices } from 'lucide-react';
import { BBNode, parseBBCode } from '@shared/bbcode';
import { isLongPostImage } from '@shared/ngaUtils';
import { isNavigableUid } from '@shared/userProfile';

interface BBCodeRendererProps {
  content: string;
  showImages?: boolean;
  onImageClick: (src: string) => void;
  onNavigateThread: (tid: number, pid?: number, page?: number) => void;
  onNavigateBoard: (fid: number) => void;
  onNavigateUser?: (uid: string, username?: string) => void;
}

const CollapseBlock: React.FC<{
  title: string;
  children: React.ReactNode;
}> = ({ title, children }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="bb-collapse">
      <button type="button" className="bb-collapse-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        <span>{title}</span>
      </button>
      {open && <div className="bb-collapse-body">{children}</div>}
    </div>
  );
};

export const BBCodeRenderer: React.FC<BBCodeRendererProps> = ({
  content,
  showImages = true,
  onImageClick,
  onNavigateThread,
  onNavigateBoard,
  onNavigateUser,
}) => {
  const ast = React.useMemo(() => parseBBCode(content), [content]);

  const renderNodes = (nodes: BBNode[], keyPrefix = 'n'): React.ReactNode[] =>
    nodes.map((node, idx) => {
      const k = `${keyPrefix}-${idx}`;
      switch (node.type) {
        case 'text':
          return <React.Fragment key={k}>{node.text}</React.Fragment>;
        case 'newline':
          return <br key={k} />;
        case 'bold':
          return <strong key={k}>{renderNodes(node.children, k)}</strong>;
        case 'italic':
          return <em key={k}>{renderNodes(node.children, k)}</em>;
        case 'underline':
          return <u key={k}>{renderNodes(node.children, k)}</u>;
        case 'strike':
          return <del key={k}>{renderNodes(node.children, k)}</del>;
        case 'sup':
        case 'sub': {
          const Tag = node.type;
          return <Tag key={k}>{renderNodes(node.children, k)}</Tag>;
        }
        case 'heading':
          return (
            <h4 key={k} style={{ margin: '8px 0 4px', fontSize: '1.08em' }}>
              {renderNodes(node.children, k)}
            </h4>
          );
        case 'color':
          return (
            <span key={k} style={{ color: node.color }}>
              {renderNodes(node.children, k)}
            </span>
          );
        case 'size': {
          const pct = /^\d+%$/.test(node.size) ? node.size : undefined;
          return (
            <span key={k} style={pct ? { fontSize: pct } : undefined}>
              {renderNodes(node.children, k)}
            </span>
          );
        }
        case 'align':
          return (
            <div key={k} style={{ textAlign: node.align }}>
              {renderNodes(node.children, k)}
            </div>
          );
        case 'quote':
          return (
            <blockquote key={k} className="bb-quote">
              {renderNodes(node.children, k)}
            </blockquote>
          );
        case 'collapse':
          return (
            <CollapseBlock key={k} title={node.title}>
              {renderNodes(node.children, k)}
            </CollapseBlock>
          );
        case 'img':
          if (!showImages) {
            return (
              <button key={k} type="button" className="bb-mention" onClick={() => onImageClick(node.src)}>
                [查看图片]
              </button>
            );
          }
          return (
            <img
              key={k}
              className="bb-img"
              src={node.src}
              alt="附图"
              loading="lazy"
              onLoad={({ currentTarget: image }) => {
                image.classList.toggle('bb-img-long', isLongPostImage(image.naturalWidth, image.naturalHeight));
              }}
              onClick={() => onImageClick(node.src)}
            />
          );
        case 'emoticon':
          return <img key={k} className="bb-emoticon" src={node.url} alt={node.code} title={node.code} />;
        case 'url':
          return (
            <a
              key={k}
              href={node.href}
              onClick={(e) => {
                e.preventDefault();
                if (node.internalTid) {
                  onNavigateThread(node.internalTid, node.internalPid, node.internalPage);
                } else if (node.internalFid) {
                  onNavigateBoard(node.internalFid);
                } else if (node.internalUid && onNavigateUser) {
                  onNavigateUser(node.internalUid);
                } else {
                  void window.nga.openExternal(node.href);
                }
              }}
            >
              {renderNodes(node.children, k)}
            </a>
          );
        case 'code':
          return (
            <pre key={k} className="bb-code">
              <code>{node.code}</code>
            </pre>
          );
        case 'list': {
          const Tag = node.ordered ? 'ol' : 'ul';
          return (
            <Tag key={k} style={{ margin: '6px 0', paddingLeft: 20 }}>
              {node.items.map((item, i) => (
                <li key={`${k}-li-${i}`}>{renderNodes(item, `${k}-li-${i}`)}</li>
              ))}
            </Tag>
          );
        }
        case 'table':
          return (
            <table key={k} className="bb-table">
              <tbody>
                {node.rows.map((row, rIdx) => (
                  <tr key={`${k}-r-${rIdx}`}>
                    {row.map((cell, cIdx) => (
                      <td key={`${k}-c-${rIdx}-${cIdx}`}>{renderNodes(cell, `${k}-c-${rIdx}-${cIdx}`)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          );
        case 'mention':
          return (
            <button
              key={k}
              type="button"
              className="bb-mention"
              onClick={() => {
                if (node.tid) {
                  onNavigateThread(node.tid, node.pid, node.page);
                } else if (node.uid && isNavigableUid(node.uid) && onNavigateUser) {
                  onNavigateUser(node.uid, node.label.replace(/^@/, ''));
                }
              }}
            >
              {node.label}
            </button>
          );
        case 'dice':
          return (
            <span key={k} className="bb-dice">
              <Dices size={14} />
              <span>{node.expression}</span>
            </span>
          );
        case 'audio':
          return <audio key={k} className="bb-audio" controls preload="none" src={node.src} />;
        case 'video':
          return (
            <video
              key={k}
              className="bb-video"
              controls
              playsInline
              preload="metadata"
              src={node.src}
              poster={showImages ? node.poster : undefined}
            />
          );
        case 'media':
          return (
            <a
              key={k}
              href={node.src}
              onClick={(e) => {
                e.preventDefault();
                void window.nga.openExternal(node.src);
              }}
            >
              [{node.kind.toUpperCase()} 媒体链接]
            </a>
          );
        default:
          return null;
      }
    });

  return <div className="post-content">{renderNodes(ast)}</div>;
};
