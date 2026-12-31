import { TopicTitleStyle } from './types';

const ANONY_PART_A = '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥';
const ANONY_PART_B =
  '王李张刘陈杨黄吴赵周徐孙马朱胡林郭何高罗郑梁谢宋唐许邓冯韩曹曾彭萧蔡潘田董袁于余叶蒋杜苏魏程吕丁沈任姚卢傅钟姜崔谭廖范汪陆金石戴贾韦夏邱方侯邹熊孟秦白江阎薛尹段雷黎史龙陶贺顾毛郝龚邵万钱严赖覃洪武莫孔汤向常温康施文牛樊葛邢安齐易乔伍庞颜倪庄聂章鲁岳翟殷詹申欧耿关兰焦俞左柳甘祝包宁尚符舒阮柯纪梅童凌毕单季裴霍涂成苗谷盛曲翁冉骆蓝路游辛靳管柴蒙鲍华喻祁蒲房滕屈饶解牟艾尤阳时穆农司卓古吉缪简车项连芦麦褚娄窦戚岑景党宫费卜冷晏席卫米柏宗瞿桂全佟应臧闵苟邬边卞姬师和仇栾隋商刁沙荣巫寇桑郎甄丛仲虞敖巩明佘池查麻苑迟邝';

/**
 * Safely sanitizes NGA pseudo-JSON payloads:
 * - Strips JS variable wrapper like `window.script_muti_get_var_store=`
 * - Escapes bare ASCII control characters inside string literals
 * - Quotes unquoted object keys (e.g. `{0: 1}`) outside strings without corrupting URLs
 */
export function sanitizeNgaJson(raw: string): string {
  let text = raw.replace(/^\uFEFF/, '').trim();
  const assignMatch = text.match(/^(?:window\.)?script_muti_get_var_store\s*=\s*/);
  if (assignMatch) {
    text = text.slice(assignMatch[0].length).trim();
    if (text.endsWith(';')) {
      text = text.slice(0, -1).trim();
    }
  }

  const out: string[] = [];
  const stack: Array<{ type: '{' | '['; expectKey: boolean }> = [];
  let inString = false;
  let i = 0;

  while (i < text.length) {
    const ch = text[i];

    if (inString) {
      if (ch === '\\') {
        if (i + 1 < text.length) {
          const next = text[i + 1];
          // Invalid JSON escape \' sometimes appears in JS literals
          if (next === "'") {
            out.push("'");
          } else {
            out.push('\\', next);
          }
          i += 2;
          continue;
        }
        out.push('\\\\');
        i += 1;
        continue;
      }

      if (ch === '"') {
        inString = false;
        out.push('"');
        i += 1;
        continue;
      }

      const code = ch.charCodeAt(0);
      if (code < 0x20) {
        if (code === 0x0a) out.push('\\n');
        else if (code === 0x0d) out.push('\\r');
        else if (code === 0x09) out.push('\\t');
        else out.push(' ');
        i += 1;
        continue;
      }

      out.push(ch);
      i += 1;
      continue;
    }

    // Outside string
    if (ch === '"') {
      inString = true;
      const top = stack[stack.length - 1];
      if (top && top.type === '{' && top.expectKey) {
        top.expectKey = false;
      }
      out.push('"');
      i += 1;
      continue;
    }

    if (ch === '{') {
      stack.push({ type: '{', expectKey: true });
      out.push('{');
      i += 1;
      continue;
    }

    if (ch === '[') {
      stack.push({ type: '[', expectKey: false });
      out.push('[');
      i += 1;
      continue;
    }

    if (ch === '}' || ch === ']') {
      // Drop trailing comma before closing brace/bracket if present
      for (let k = out.length - 1; k >= 0; k--) {
        if (/^\s+$/.test(out[k])) continue;
        if (out[k] === ',') {
          out[k] = '';
        }
        break;
      }
      stack.pop();
      out.push(ch);
      i += 1;
      continue;
    }

    if (ch === ',') {
      const top = stack[stack.length - 1];
      if (top && top.type === '{') {
        top.expectKey = true;
      }
      out.push(',');
      i += 1;
      continue;
    }

    if (ch === ':') {
      const top = stack[stack.length - 1];
      if (top && top.type === '{') {
        top.expectKey = false;
      }
      out.push(':');
      i += 1;
      continue;
    }

    const top = stack[stack.length - 1];
    if (top && top.type === '{' && top.expectKey && /[A-Za-z0-9_$-]/.test(ch)) {
      let j = i;
      while (j < text.length && /[A-Za-z0-9_$-]/.test(text[j])) {
        j += 1;
      }
      const keyToken = text.slice(i, j);
      let k = j;
      while (k < text.length && /\s/.test(text[k])) {
        k += 1;
      }
      if (text[k] === ':') {
        out.push(`"${keyToken}"`);
        top.expectKey = false;
        i = j;
        continue;
      }
    }

    out.push(ch);
    i += 1;
  }

  return out.join('');
}

export function isLongPostImage(width: number, height: number): boolean {
  return width > 0 && height >= width * 2;
}

export function normalizeNgaImageUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  let next = trimmed.replace(/nga\.178\.com/gi, 'nga.cn');
  if (next.startsWith('./')) {
    next = `https://img.nga.cn/attachments/${next.slice(2)}`;
  } else if (next.startsWith('mon_')) {
    next = `https://img.nga.cn/attachments/${next}`;
  } else if (next.startsWith('//')) {
    next = `https:${next}`;
  } else if (/^http:\/\/([^/]*\.)?(nga\.cn|ngabbs\.com)/i.test(next)) {
    next = next.replace(/^http:\/\//i, 'https://');
  }
  return next;
}

export function resolveForumIconUrl(
  fid: number | string,
  stid?: number | string,
  explicitIcon?: string
): string {
  if (explicitIcon && explicitIcon.trim()) {
    const normalized = normalizeNgaImageUrl(explicitIcon);
    if (normalized.startsWith('http')) return normalized;
    return `https://img4.nga.cn/ngabbs/nga_classic/f/app/${normalized}`;
  }
  const targetId = stid !== undefined && String(stid) !== '' && String(stid) !== '0' ? stid : fid;
  return `https://img4.nga.cn/ngabbs/nga_classic/f/app/${targetId}.png`;
}

function decodeBase64Bytes(input: string): Uint8Array | null {
  try {
    let normalized = input.trim().replace(/-/g, '+').replace(/_/g, '/');
    while (normalized.length % 4 !== 0) {
      normalized += '=';
    }
    const binary = atob(normalized);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function parseTopicTitleStyle(topicMisc?: string, titleFont?: string): TopicTitleStyle {
  const style: TopicTitleStyle = {};
  let bits = 0;

  const tryBase64 = (raw?: string) => {
    if (!raw || !raw.trim()) return;
    const trimmed = raw.trim();
    if (trimmed.startsWith('~')) {
      const parts = trimmed.split('~').filter(Boolean);
      for (const p of parts) {
        const lower = p.toLowerCase();
        if (lower === 'red' || lower === 'blue' || lower === 'green' || lower === 'orange' || lower === 'silver') {
          style.color = lower;
        } else if (lower === 'b' || lower === 'bold') {
          style.bold = true;
        } else if (lower === 'i' || lower === 'italic') {
          style.italic = true;
        } else if (lower === 'u' || lower === 'underline') {
          style.underline = true;
        } else if (/^\d+$/.test(p)) {
          bits |= Number(p);
        }
      }
      return;
    }
    if (/^\d+$/.test(trimmed)) {
      bits |= Number(trimmed);
      return;
    }
    const bytes = decodeBase64Bytes(trimmed);
    if (!bytes) return;
    for (let i = 0; i + 4 < bytes.length; i += 5) {
      const type = bytes[i];
      if (type === 1) {
        const val =
          ((bytes[i + 1] << 24) |
            (bytes[i + 2] << 16) |
            (bytes[i + 3] << 8) |
            bytes[i + 4]) >>>
          0;
        bits |= val;
      }
    }
  };

  tryBase64(topicMisc);
  if (!bits && !style.color && !style.bold && !style.italic && !style.underline) {
    tryBase64(titleFont);
  }

  if (bits & 0x1) style.color = 'red';
  else if (bits & 0x2) style.color = 'blue';
  else if (bits & 0x4) style.color = 'green';
  else if (bits & 0x8) style.color = 'orange';
  else if (bits & 0x10) style.color = 'silver';

  if (bits & 0x20) style.bold = true;
  if (bits & 0x40) style.italic = true;
  if (bits & 0x80) style.underline = true;

  return style;
}

export function parseNgaAvatar(raw: unknown): string {
  if (!raw) return '';
  if (typeof raw === 'string') {
    const first = raw.trim().split(/\s+/)[0] || '';
    if (!first || first === '0') return '';
    return normalizeNgaImageUrl(first);
  }
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const candidate = obj['0'] ?? obj['avatar'] ?? obj['url'] ?? Object.values(obj).find((v) => typeof v === 'string');
    if (typeof candidate === 'string') {
      return parseNgaAvatar(candidate);
    }
  }
  return '';
}

export function formatCurrency(money: number): { gold: number; silver: number; copper: number } {
  const safe = Math.max(0, Math.floor(Number(money) || 0));
  const gold = Math.floor(safe / 10000);
  const silver = Math.floor((safe % 10000) / 100);
  const copper = safe % 100;
  return { gold, silver, copper };
}

export function formatReputation(rvrc: number): number {
  const num = Number(rvrc) || 0;
  return Math.trunc(num / 10);
}

export function parseNgaTimestamp(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.trunc(raw) : 0;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return 0;
    if (/^\d+$/.test(trimmed)) {
      const n = Number(trimmed);
      return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
    }
    const ms = Date.parse(trimmed.replace(/-/g, '/'));
    return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  }
  return 0;
}

export function formatNgaDate(timestampSec: number): string {
  if (!timestampSec || !Number.isFinite(timestampSec)) return '';
  const d = new Date(timestampSec * 1000);
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${year}/${month}/${day} ${hh}:${mm}:${ss}`;
}

export function parseDevice(fromClient?: string): 'android' | 'ios' | 'desktop' {
  const s = (fromClient || '').toLowerCase();
  if (s.includes('android')) return 'android';
  if (s.includes('ios') || s.includes('iphone') || s.includes('ipad') || s.includes('apple')) {
    return 'ios';
  }
  return 'desktop';
}

export function decodeAnonymousName(rawName: string): string {
  if (!rawName || !rawName.startsWith('#anony_')) {
    return rawName || '';
  }
  const code = rawName.slice('#anony_'.length);
  if (code.length !== 32) {
    return '匿名用户';
  }

  let i = 0;
  let out = '';
  for (let j = 0; j < 6; j++) {
    let ch: string | undefined;
    if (j === 0 || j === 3) {
      const val = parseInt(code.slice(i, i + 1), 16);
      if (Number.isNaN(val)) return '匿名用户';
      const idx = Math.max(0, Math.min(ANONY_PART_A.length - 1, val));
      ch = ANONY_PART_A[idx];
    } else {
      const val = parseInt(code.slice(i - 1, i + 1), 16);
      if (Number.isNaN(val)) return '匿名用户';
      const idx = Math.max(0, Math.min(ANONY_PART_B.length - 1, val));
      ch = ANONY_PART_B[idx];
    }
    if (!ch) return '匿名用户';
    out += ch;
    i += 2;
  }
  return out || '匿名用户';
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isInteger(code) && code <= 0x10ffff ? String.fromCodePoint(code) : _;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isInteger(code) && code <= 0x10ffff ? String.fromCodePoint(code) : _;
    })
    .replace(/&amp;/gi, '&');
}

/**
 * Converts supplementary-plane characters (such as emoji) into numeric HTML entities
 * so GBK submission to post.php preserves them instead of turning them into '?'.
 */
export function escapeForNgaSubmit(text: string): string {
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined && cp > 0xffff) {
      out += `&#x${cp.toString(16)};`;
    } else {
      out += ch;
    }
  }
  return out;
}
