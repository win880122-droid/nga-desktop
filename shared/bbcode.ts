import { resolveEmoticonUrl } from './emoticons';
import { decodeHtmlEntities, normalizeNgaImageUrl } from './ngaUtils';

export type BBNode =
  | { type: 'text'; text: string }
  | { type: 'newline' }
  | { type: 'bold'; children: BBNode[] }
  | { type: 'italic'; children: BBNode[] }
  | { type: 'underline'; children: BBNode[] }
  | { type: 'strike'; children: BBNode[] }
  | { type: 'sup' | 'sub'; children: BBNode[] }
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
      internalPage?: number;
      internalFid?: number;
      internalUid?: string;
    }
  | { type: 'code'; lang?: string; code: string }
  | { type: 'list'; ordered: boolean; items: BBNode[][] }
  | { type: 'table'; rows: BBNode[][][] }
  | { type: 'emoticon'; group: string; name: string; url: string; code: string }
  | { type: 'mention'; uid?: string; tid?: number; pid?: number; page?: number; label: string }
  | { type: 'dice'; expression: string }
  | { type: 'audio'; src: string }
  | { type: 'video'; src: string; poster?: string }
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
  if (trimmed.startsWith('//')) return 'https:' + trimmed;
  if (trimmed.startsWith('/')) return `https://bbs.nga.cn${trimmed}`;
  if (/^(?:read|thread|nuke)\.php/i.test(trimmed)) return `https://bbs.nga.cn/${trimmed}`;
  if (/^https?:\/\//i.test(trimmed)) return trimmed.replace(/nga\.178\.com/gi, 'nga.cn');
  if (/^www\./i.test(trimmed)) return `https://${trimmed}`;
  return null;
}

function validPage(value: string | null): number | undefined {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : undefined;
}

function parseInternalLink(href: string): { tid?: number; pid?: number; page?: number; fid?: number; uid?: string } {
  try {
    const u = new URL(href);
    if (!/(?:^|\.)(?:nga\.cn|ngabbs\.com|nga\.178\.com)$/i.test(u.hostname)) {
      return {};
    }
    if (u.pathname.endsWith('/read.php')) {
      const tid = Number(u.searchParams.get('tid') || 0) || undefined;
      const pid = Number(u.searchParams.get('pid') || 0) || undefined;
      return { tid, pid, page: validPage(u.searchParams.get('page')) };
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
  items?: BBNode[][];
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

function readAttribute(attributes: string, name: string): string {
  const attribute = /(?:^|\s)([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/g;
  for (const match of attributes.matchAll(attribute)) {
    if (match[1].toLowerCase() === name) return match[2] ?? match[3] ?? match[4];
  }
  return '';
}

function mediaUrl(attributes: string, name = 'src'): string | undefined {
  const url = normalizeNgaImageUrl(readAttribute(attributes, name));
  return /^https:\/\/(?:[\w-]+\.)+(?:nga\.cn|ngabbs\.com)\/[^\s<>]*$/i.test(url) ? url : undefined;
}

function mediaNode(kind: string, attrs: string, body: string): BBNode {
  let src = mediaUrl(attrs);
  for (const source of body.matchAll(/<source\b([^<>]*)>/gi)) {
    if (src) break;
    src = mediaUrl(source[1]);
  }
  if (!src) return { type: 'text', text: kind === 'audio' ? '[音频不可用]' : '[视频不可用]' };
  if (kind === 'audio') return { type: 'audio', src };
  return { type: 'video', src, poster: mediaUrl(attrs, 'poster') };
}

function finishListItem(tag: OpenTag): void {
  if (tag.children.some((node) => node.type !== 'newline' && (node.type !== 'text' || node.text.trim()))) {
    (tag.items ??= []).push(tag.children);
  }
  tag.children = [];
}

const supportedNested = new Set([
  'b',
  'i',
  'u',
  'del',
  's',
  'h',
  'sup',
  'sub',
  'center',
  'list',
  'spoiler',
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
      case 'sup':
      case 'sub':
        return { type: tag.tag, children: tag.children };
      case 'center':
        return { type: 'align', align: 'center', children: tag.children };
      case 'list':
        finishListItem(tag);
        return {
          type: 'list',
          ordered: /^(1|a|i)$/i.test(stripOuterQuotes(tag.arg ?? '')),
          items: tag.items ?? [],
        };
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
      case 'spoiler':
      case 'collapse':
        return {
          type: 'collapse',
          title: stripOuterQuotes(tag.arg || '') || (tag.tag === 'spoiler' ? '点击查看隐藏内容' : '点击展开折叠内容'),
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
          internalPage: internal.page,
          internalFid: internal.fid,
          internalUid: internal.uid,
        };
      }
      case 'pid': {
        const parts = (tag.arg || '').split(',');
        const pid = Number(parts[0]) || undefined;
        const tid = Number(parts[1]) || undefined;
        const label = collectPlainText(tag.children).trim() || `回复 #${pid || ''}`;
        return { type: 'mention', pid, tid, page: validPage(parts[2]), label };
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

  // Match at the parser cursor so [code] blocks keep their literal HTML.
  const mediaTag = /<(audio|video)\b([^<>]*?)(?:\/\s*>|>([\s\S]*?)<\/\1\s*>)/iy;
  while (i < input.length) {
    if (input[i] === '<') {
      mediaTag.lastIndex = i;
      const media = mediaTag.exec(input);
      if (media) {
        flushText(i);
        currentList().push(mediaNode(media[1].toLowerCase(), media[2], media[3] ?? ''));
        i = mediaTag.lastIndex;
        textStart = i;
        continue;
      }
    }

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
        currentList().push(...(unclosed.items?.flat() ?? []), ...unclosed.children);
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

    if (tagName === '*' && stack.at(-1)?.tag === 'list') {
      flushText(i);
      finishListItem(stack[stack.length - 1]);
      i = closeBracket + 1;
      textStart = i;
      continue;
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
    currentList().push(...(unclosed.items?.flat() ?? []), ...unclosed.children);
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
      case 'audio':
      case 'video':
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

function decodeMarkup(raw: string): string {
  const decoded = decodeHtmlEntities(raw);
  // Some API responses escape the markup twice. Limit decoding to two passes.
  return /&(?:lt|gt|quot|apos|nbsp|#\d+|#x[\da-f]+);/i.test(decoded)
    ? decodeHtmlEntities(decoded) : decoded;
}

// The app API embeds a web-only poll form. Keep each count beside its option.
function normalizeVoteForms(html: string): string {
  return html.replace(/<div\b[^<>]*\bvoteBlock\b[^<>]*>\s*<form\b[^<>]*>([\s\S]*?)<\/form>\s*<\/div>/gi,
    (_block, form: string) => '\n' + form
      .replace(/>\s+</g, '><')
      .replace(/<div\b[^<>]*\bvoteSubmit\b[^<>]*>[\s\S]*?<\/div>/gi, '')
      .replace(/<div\b[^<>]*\bpercentTxt\b[^<>]*>/gi, ' — ')
      .replace(/<label\b[^<>]*>/gi, '\n• ')
      .replace(/<p\b[^<>]*>/gi, '\n')
      .replace(/<\/?(?:input|label|div|span|h[1-6]|p)\b[^<>]*>/gi, '')
      .trim() + '\n');
}

// Only translate known presentation tags. Never insert server HTML into the DOM.
function normalizePostMarkup(raw: string): string {
  const inline: Record<string, string> = {
    sub: 'sub', sup: 'sup', center: 'center', tr: 'tr', table: 'table', td: 'td',
    b: 'b', strong: 'b', i: 'i', em: 'i', u: 'u', del: 'del', strike: 'del', s: 'del', blockquote: 'quote',
  };
  return normalizeVoteForms(decodeMarkup(raw))
    .replace(/<a\s+([^<>]*)>([\s\S]*?)<\/a\s*>/gi, (_tag, attrs: string, text: string) => {
      const href = sanitizeHref(readAttribute(attrs, 'href'));
      return href && !/[\[\]]/.test(href) ? '[url=' + href + ']' + text + '[/url]' : text;
    })
    .replace(/<img\s+([^<>]*)>/gi, (_tag, attrs: string) => {
      const src = normalizeNgaImageUrl(readAttribute(attrs, 'src'));
      if (/^https?:\/\/[^\s\[\]]+$/i.test(src)) return '[img]' + src + '[/img]';
      return '[图片不可用]';
    })
    .replace(/<caption(?:\s+[^<>]*)?>([\s\S]*?)<\/caption\s*>/gi, '[tr][td][b]$1[/b][/td][/tr]')
    .replace(/<table(?:\s+[^<>]*)?>\s*<\/table\s*>/gi, '')
    .replace(/<h[1-6]\b[^<>]*>[ \t]*<\/h[1-6]\s*>/gi, '\n')
    .replace(/<(\/?)(b|strong|i|em|u|del|strike|s|blockquote|sup|sub|center|ul|ol|li|table|thead|tbody|tfoot|tr|th|td|colgroup|col|br|hr|span|font|small|div|p|h[1-6])(?:\s+[^<>]*)?\/?>/gi,
      (_tag, slash: string, name: string) => {
        const key = name.toLowerCase();
        if (key === 'ul' || key === 'ol') return slash ? '[/list]' : key === 'ol' ? '[list=1]' : '[list]';
        if (key === 'li') return slash ? '' : '[*]';
        if (key === 'th') return slash ? '[/b][/td]' : '[td][b]';
        if (inline[key]) return '[' + slash + inline[key] + ']';
        if (/^h\d$/.test(key)) return '[' + slash + 'h]';
        if (key === 'br' || key === 'hr' || (slash && (key === 'p' || key === 'div'))) return '\n';
        return '';
      });
}

const codeBlock = /(\[code(?:=[^\]]*)?\][\s\S]*?\[\/code\])/gi;

export function parseBBCode(raw: string): BBNode[] {
  if (!raw) return [];
  const normalized = raw.replace(/\r\n?/g, '\n')
    .split(codeBlock)
    .map((part, index) => index % 2 ? part : normalizePostMarkup(part))
    .join('');
  return parseNodes(normalized);
}

// Keep plain labels independent from editor input, including user-defined [topic] prefixes.
export function plainDisplayText(raw: string): string {
  if (!/[<\[&\r\n]/.test(raw)) return raw;
  return raw.split(codeBlock)
    .map((part, index) => {
      if (index % 2) return part.replace(/^\[code(?:=[^\]]*)?\]|\[\/code\]$/gi, '');
      return normalizeVoteForms(decodeMarkup(part))
        .replace(/\[(img|video|audio|flash)(?:=[^\]]*)?\][\s\S]*?\[\/\1\]/gi, ' ')
        .replace(/\[(list|table)(?:=[^\]]*)?\]([\s\S]*?)\[\/\1\]/gi,
          (_match, _name, body: string) => body.replace(/\[\/?(?:tr|td|\*)(?:=[^\]]*)?\]/gi, ' '))
        .replace(/<(audio|video)\b[^<>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
        .replace(/<\/?(?:h[1-6]|br|hr|p|div|blockquote|ul|ol|li|table|caption|thead|tbody|tfoot|tr|td|th|colgroup|col|center|img|audio|video|source)(?:\s+[^<>]*)?\/?>/gi, ' ')
        .replace(/<\/?(?:a|b|strong|i|em|u|del|strike|s|span|small|font|sup|sub)(?:\s+[^<>]*)?\/?>/gi, '')
        .replace(/\[(spoiler|collapse)(?:=[^\]]*)?\][\s\S]*?\[\/\1\]/gi, '[隐藏内容]')
        .replace(/\[(b|i|u|s|del|sup|sub|h|center|align|size|font|color|url|uid|tid|pid|quote|reply)(?:=[^\]]*)?\]([\s\S]*?)\[\/\1\]/gi,
          (_match, _name, body: string) => collectPlainText(parseBBCode(body)));
    })
    .join('').replace(/\s+/g, ' ').trim();
}
