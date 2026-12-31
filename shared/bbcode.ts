import { resolveEmoticonUrl } from './emoticons';
import { decodeHtmlEntities, normalizeNgaImageUrl } from './ngaUtils';

export type BBNode =
  | { type: 'text'; text: string }
  | { type: 'newline' }
  | { type: 'bold'; children: BBNode[] }
  | { type: 'italic'; children: BBNode[] }
  | { type: 'underline'; children: BBNode[] }
  | { type: 'strike'; children: BBNode[] }
  | { type: 'heading'; children: BBNode[] }
  | { type: 'color'; color: string; children: BBNode[] }
  | { type: 'size'; size: string; children: BBNode[] }
  | { type: 'align'; align: 'left' | 'center' | 'right'; children: BBNode[] }
  | { type: 'quote'; tid?: number; pid?: number; uid?: string; children: BBNode[] }
  | { type: 'collapse'; title: string; children: BBNode[] }
  | { type: 'img'; src: string }
  | {
      type: 'url';
      href: string;
      children: BBNode[];
      internalTid?: number;
      internalPid?: number;
      internalFid?: number;
      internalUid?: string;
    }
  | { type: 'code'; lang?: string; code: string }
  | { type: 'list'; ordered: boolean; items: BBNode[][] }
  | { type: 'table'; rows: BBNode[][][] }
  | { type: 'emoticon'; group: string; name: string; url: string; code: string }
  | { type: 'mention'; uid?: string; tid?: number; pid?: number; label: string }
  | { type: 'dice'; expression: string }
  | { type: 'media'; kind: 'audio' | 'video' | 'flash'; src: string };

const ALLOWED_COLOR_RE = /^(?:#[0-9a-fA-F]{3,8}|[a-zA-Z]{2,20}|rgba?\([^)]+\))$/;

function stripOuterQuotes(v: string): string {
  const t = v.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1).trim();
  }
  return t;
}

function sanitizeHref(raw: string): string | null {
  const trimmed = stripOuterQuotes(raw);
  if (!trimmed) return null;
  if (/^\s*(?:javascript|vbscript|data):/i.test(trimmed)) return null;
  if (trimmed.startsWith('/')) return `https://bbs.nga.cn${trimmed}`;
  if (/^(?:read|thread|nuke)\.php/i.test(trimmed)) return `https://bbs.nga.cn/${trimmed}`;
  if (/^https?:\/\//i.test(trimmed)) return trimmed.replace(/nga\.178\.com/gi, 'nga.cn');
  if (/^www\./i.test(trimmed)) return `https://${trimmed}`;
  return null;
}

function parseInternalLink(href: string): { tid?: number; pid?: number; fid?: number; uid?: string } {
  try {
    const u = new URL(href);
    if (!/(?:nga\.cn|ngabbs\.com|nga\.178\.com)$/i.test(u.hostname)) {
      return {};
    }
    if (u.pathname.endsWith('/read.php')) {
      const tid = Number(u.searchParams.get('tid') || 0) || undefined;
      const pid = Number(u.searchParams.get('pid') || 0) || undefined;
      return { tid, pid };
    }
    if (u.pathname.endsWith('/thread.php')) {
      const fid = Number(u.searchParams.get('fid') || 0) || undefined;
      return { fid };
    }
    if (u.pathname.endsWith('/nuke.php') && u.searchParams.get('func') === 'ucp') {
      const uid = (u.searchParams.get('uid') || '').trim();
      if (/^\d+$/.test(uid) && Number(uid) > 0) {
        return { uid };
      }
    }
  } catch {
    // ignore malformed URL
  }
  return {};
}

function appendTextWithEmoticonsAndLines(target: BBNode[], rawText: string): void {
  if (!rawText) return;
  // Split by newlines and emoticon tags [s:group:name] or [@username]
  const tokenRe = /(\[s:([a-zA-Z0-9_-]+):([^\]]+)\]|\[@([^\]]+)\]|\n)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(rawText)) !== null) {
    if (match.index > lastIndex) {
      target.push({ type: 'text', text: rawText.slice(lastIndex, match.index) });
    }
    if (match[1] === '\n') {
      target.push({ type: 'newline' });
    } else if (match[2] !== undefined && match[3] !== undefined) {
      const group = match[2];
      const name = match[3];
      const url = resolveEmoticonUrl(group, name);
      if (url) {
        target.push({ type: 'emoticon', group, name, url, code: match[0] });
      } else {
        target.push({ type: 'text', text: match[0] });
      }
    } else if (match[4] !== undefined) {
      target.push({ type: 'mention', label: `@${match[4]}` });
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < rawText.length) {
    target.push({ type: 'text', text: rawText.slice(lastIndex) });
  }
}

interface OpenTag {
  tag: string;
  arg?: string;
  children: BBNode[];
  rawStart: number;
}

function buildQuoteMetadata(innerRaw: string): { tid?: number; pid?: number; uid?: string } {
  const pidMatch = innerRaw.match(/\[pid=(\d+)(?:,(\d+))?(?:,\d+)?\]/i);
  const tidMatch = innerRaw.match(/\[tid=(\d+)\]/i);
  const uidMatch = innerRaw.match(/\[uid=([^\]]+)\]/i);
  return {
    pid: pidMatch ? Number(pidMatch[1]) || undefined : undefined,
    tid: pidMatch?.[2] ? Number(pidMatch[2]) || undefined : tidMatch ? Number(tidMatch[1]) || undefined : undefined,
    uid: uidMatch ? uidMatch[1] : undefined,
  };
}

function findMatchingClose(input: string, fromIdx: number, tagName: string): { endTagStart: number; endTagEnd: number } | null {
  const lower = input.toLowerCase();
  const needle = `[/${tagName.toLowerCase()}]`;
  const idx = lower.indexOf(needle, fromIdx);
  if (idx === -1) return null;
  return { endTagStart: idx, endTagEnd: idx + needle.length };
}

function parseNodes(input: string): BBNode[] {
  const root: BBNode[] = [];
  const stack: OpenTag[] = [];

  const currentList = (): BBNode[] => (stack.length > 0 ? stack[stack.length - 1].children : root);

  const closeTag = (tag: OpenTag, innerRaw?: string): BBNode | null => {
    switch (tag.tag) {
      case 'b':
        return { type: 'bold', children: tag.children };
      case 'i':
        return { type: 'italic', children: tag.children };
      case 'u':
        return { type: 'underline', children: tag.children };
      case 'del':
      case 's':
        return { type: 'strike', children: tag.children };
      case 'h':
        return { type: 'heading', children: tag.children };
      case 'color': {
        const c = stripOuterQuotes(tag.arg || '');
        if (ALLOWED_COLOR_RE.test(c)) {
          return { type: 'color', color: c, children: tag.children };
        }
        return { type: 'bold', children: tag.children };
      }
      case 'size':
        return { type: 'size', size: stripOuterQuotes(tag.arg || ''), children: tag.children };
      case 'align': {
        const a = stripOuterQuotes(tag.arg || '').toLowerCase();
        const align: 'left' | 'center' | 'right' = a === 'center' ? 'center' : a === 'right' ? 'right' : 'left';
        return { type: 'align', align, children: tag.children };
      }
      case 'l':
        return { type: 'align', align: 'left', children: tag.children };
      case 'r':
        return { type: 'align', align: 'right', children: tag.children };
      case 'quote':
      case 'reply': {
        const meta = innerRaw ? buildQuoteMetadata(innerRaw) : {};
        return { type: 'quote', ...meta, children: tag.children };
      }
      case 'collapse':
        return {
          type: 'collapse',
          title: stripOuterQuotes(tag.arg || '') || '点击展开折叠内容',
          children: tag.children,
        };
      case 'url': {
        const textFallback = collectPlainText(tag.children).trim();
        const href = sanitizeHref(tag.arg || textFallback);
        if (!href) {
          return { type: 'text', text: textFallback || tag.arg || '' };
        }
        const internal = parseInternalLink(href);
        const children = tag.children.length > 0 ? tag.children : [{ type: 'text', text: href } as BBNode];
        return {
          type: 'url',
          href,
          children,
          internalTid: internal.tid,
          internalPid: internal.pid,
          internalFid: internal.fid,
          internalUid: internal.uid,
        };
      }
      case 'pid': {
        const parts = (tag.arg || '').split(',');
        const pid = Number(parts[0]) || undefined;
        const tid = Number(parts[1]) || undefined;
        const label = collectPlainText(tag.children).trim() || `回复 #${pid || ''}`;
        return { type: 'mention', pid, tid, label };
      }
      case 'tid': {
        const tid = Number(stripOuterQuotes(tag.arg || '')) || undefined;
        const label = collectPlainText(tag.children).trim() || `主题 #${tid || ''}`;
        return { type: 'mention', tid, label };
      }
      case 'uid': {
        const uid = stripOuterQuotes(tag.arg || '');
        const label = collectPlainText(tag.children).trim() || `@${uid}`;
        return { type: 'mention', uid, label };
      }
      case 'font':
        return { type: 'text', text: '' }; // font wrapper simplified via children flattening
      default:
        return null;
    }
  };

  let i = 0;
  let textStart = 0;

  const flushText = (endIdx: number) => {
    if (endIdx > textStart) {
      appendTextWithEmoticonsAndLines(currentList(), input.slice(textStart, endIdx));
    }
  };

  while (i < input.length) {
    if (input[i] !== '[') {
      i += 1;
      continue;
    }

    const closeBracket = input.indexOf(']', i + 1);
    if (closeBracket === -1) {
      i += 1;
      continue;
    }

    const rawTag = input.slice(i + 1, closeBracket);
    // Keep emoticon [s:group:name] and [@user] as text tokens for appendTextWithEmoticonsAndLines
    if (/^s:[a-zA-Z0-9_-]+:.+/.test(rawTag) || /^@.+/.test(rawTag)) {
      i = closeBracket + 1;
      continue;
    }

    // Closing tag [/tag]
    if (rawTag.startsWith('/')) {
      const closingName = rawTag.slice(1).trim().toLowerCase();
      let foundIdx = -1;
      for (let k = stack.length - 1; k >= 0; k--) {
        if (stack[k].tag === closingName) {
          foundIdx = k;
          break;
        }
      }

      if (foundIdx === -1) {
        i = closeBracket + 1;
        continue;
      }

      flushText(i);

      // Unwind any unclosed inner tags gracefully
      while (stack.length - 1 > foundIdx) {
        const unclosed = stack.pop()!;
        currentList().push(...unclosed.children);
      }

      const targetTag = stack.pop()!;
      const innerRaw = input.slice(targetTag.rawStart, i);

      if (targetTag.tag === 'font') {
        currentList().push(...targetTag.children);
      } else {
        const node = closeTag(targetTag, innerRaw);
        if (node) {
          currentList().push(node);
        } else {
          currentList().push(...targetTag.children);
        }
      }

      i = closeBracket + 1;
      textStart = i;
      continue;
    }

    // Opening tag [tag] or [tag=arg]
    const tagMatch = rawTag.match(/^([a-zA-Z*]+)(?:=([\s\S]*))?$/);
    if (!tagMatch) {
      i += 1;
      continue;
    }

    const tagName = tagMatch[1].toLowerCase();
    const tagArg = tagMatch[2];

    // Raw-content / atomic block tags
    if (tagName === 'code') {
      const close = findMatchingClose(input, closeBracket + 1, 'code');
      if (close) {
        flushText(i);
        const codeText = input.slice(closeBracket + 1, close.endTagStart).replace(/^\n+|\n+$/g, '');
        currentList().push({ type: 'code', lang: tagArg ? stripOuterQuotes(tagArg) : undefined, code: codeText });
        i = close.endTagEnd;
        textStart = i;
        continue;
      }
    }

    if (tagName === 'img') {
      const close = findMatchingClose(input, closeBracket + 1, 'img');
      if (close) {
        flushText(i);
        const rawUrl = input.slice(closeBracket + 1, close.endTagStart).trim();
        const normalized = normalizeNgaImageUrl(rawUrl);
        if (normalized && !/^\s*(?:javascript|vbscript|data):/i.test(normalized)) {
          currentList().push({ type: 'img', src: normalized });
        }
        i = close.endTagEnd;
        textStart = i;
        continue;
      }
    }

    if (tagName === 'dice') {
      const close = findMatchingClose(input, closeBracket + 1, 'dice');
      if (close) {
        flushText(i);
        const expr = input.slice(closeBracket + 1, close.endTagStart).trim();
        currentList().push({ type: 'dice', expression: expr });
        i = close.endTagEnd;
        textStart = i;
        continue;
      }
    }

    if (tagName === 'flash' || tagName === 'video' || tagName === 'audio') {
      const close = findMatchingClose(input, closeBracket + 1, tagName);
      if (close) {
        flushText(i);
        const rawSrc = input.slice(closeBracket + 1, close.endTagStart).trim();
        const safeSrc = sanitizeHref(rawSrc) || normalizeNgaImageUrl(rawSrc);
        if (safeSrc) {
          currentList().push({
            type: 'media',
            kind: tagName as 'flash' | 'video' | 'audio',
            src: safeSrc,
          });
        }
        i = close.endTagEnd;
        textStart = i;
        continue;
      }
    }

    if (tagName === 'list') {
      const close = findMatchingClose(input, closeBracket + 1, 'list');
      if (close) {
        flushText(i);
        const inner = input.slice(closeBracket + 1, close.endTagStart);
        const parts = inner.split(/\[\*\]/g).map((s) => s.trim()).filter(Boolean);
        currentList().push({
          type: 'list',
          ordered: Boolean(tagArg && /^(1|a|i)$/i.test(stripOuterQuotes(tagArg))),
          items: parts.map((p) => parseNodes(p)),
        });
        i = close.endTagEnd;
        textStart = i;
        continue;
      }
    }

    if (tagName === 'table') {
      const close = findMatchingClose(input, closeBracket + 1, 'table');
      if (close) {
        flushText(i);
        const inner = input.slice(closeBracket + 1, close.endTagStart);
        const rows: BBNode[][][] = [];
        const trRe = /\[tr\]([\s\S]*?)\[\/tr\]/gi;
        let trMatch: RegExpExecArray | null;
        while ((trMatch = trRe.exec(inner)) !== null) {
          const cells: BBNode[][] = [];
          const tdRe = /\[td(?:=[^\]]*)?\]([\s\S]*?)\[\/td\]/gi;
          let tdMatch: RegExpExecArray | null;
          while ((tdMatch = tdRe.exec(trMatch[1])) !== null) {
            cells.push(parseNodes(tdMatch[1].trim()));
          }
          if (cells.length > 0) rows.push(cells);
        }
        if (rows.length > 0) {
          currentList().push({ type: 'table', rows });
          i = close.endTagEnd;
          textStart = i;
          continue;
        }
      }
    }

    const supportedNested = new Set([
      'b',
      'i',
      'u',
      'del',
      's',
      'h',
      'color',
      'size',
      'font',
      'align',
      'l',
      'r',
      'quote',
      'reply',
      'collapse',
      'url',
      'pid',
      'tid',
      'uid',
    ]);

    if (supportedNested.has(tagName)) {
      flushText(i);
      stack.push({
        tag: tagName,
        arg: tagArg,
        children: [],
        rawStart: closeBracket + 1,
      });
      i = closeBracket + 1;
      textStart = i;
      continue;
    }

    i = closeBracket + 1;
  }

  flushText(input.length);

  while (stack.length > 0) {
    const unclosed = stack.pop()!;
    currentList().push(...unclosed.children);
  }

  return root;
}

export function collectPlainText(nodes: BBNode[]): string {
  let out = '';
  for (const n of nodes) {
    switch (n.type) {
      case 'text':
        out += n.text;
        break;
      case 'newline':
        out += '\n';
        break;
      case 'emoticon':
        out += n.code;
        break;
      case 'img':
        out += `[图片: ${n.src}]`;
        break;
      case 'code':
        out += n.code;
        break;
      case 'dice':
        out += `[骰子: ${n.expression}]`;
        break;
      case 'media':
        out += n.src;
        break;
      case 'mention':
        out += n.label;
        break;
      case 'list':
        out += n.items.map((item) => `• ${collectPlainText(item)}`).join('\n');
        break;
      case 'table':
        out += n.rows.map((r) => r.map((c) => collectPlainText(c)).join(' | ')).join('\n');
        break;
      default:
        if ('children' in n) {
          out += collectPlainText(n.children);
        }
        break;
    }
  }
  return out;
}

function convertSafeInlineHtml(raw: string): string {
  return raw.replace(/<(\/?)(b|i|u|del)>/gi, (_m, slash: string, tag: string) => {
    return `[${slash}${tag.toLowerCase()}]`;
  });
}

export function parseBBCode(raw: string): BBNode[] {
  if (!raw) return [];
  const withInlineBb = convertSafeInlineHtml(raw);
  const normalized = decodeHtmlEntities(withInlineBb).replace(/\r\n?/g, '\n');
  return parseNodes(normalized);
}
