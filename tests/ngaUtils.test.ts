import { describe, expect, it } from 'vitest';
import {
  decodeAnonymousName,
  escapeForNgaSubmit,
  formatCurrency,
  formatReputation,
  isLongPostImage,
  normalizeNgaImageUrl,
  parseNgaAvatar,
  parseNgaTimestamp,
  parseTopicTitleStyle,
  sanitizeNgaJson,
} from '../shared/ngaUtils';

describe('isLongPostImage', () => {
  it('allows tall screenshots to exceed the inline height limit', () => {
    expect(isLongPostImage(640, 11792)).toBe(true);
    expect(isLongPostImage(1080, 2160)).toBe(true);
  });

  it('keeps the default limit for ordinary photos and missing dimensions', () => {
    expect(isLongPostImage(900, 1200)).toBe(false);
    expect(isLongPostImage(1200, 900)).toBe(false);
    expect(isLongPostImage(0, 0)).toBe(false);
  });
});

describe('sanitizeNgaJson', () => {
  it('quotes unquoted numeric and identifier keys without corrupting URLs or arrays', () => {
    const raw =
      'window.script_muti_get_var_store={0:2,1:[10,20,30],url:"https://bbs.nga.cn/read.php?tid=1",note:"line1\nline2\ttab"};';
    const clean = sanitizeNgaJson(raw);
    const parsed = JSON.parse(clean) as Record<string, unknown>;
    expect(parsed['0']).toBe(2);
    expect(parsed['1']).toEqual([10, 20, 30]);
    expect(parsed.url).toBe('https://bbs.nga.cn/read.php?tid=1');
    expect(parsed.note).toBe('line1\nline2\ttab');
  });

  it('handles nested unquoted keys and trailing commas', () => {
    const raw = '{data:{0:{tid:123,arr:[1,2,],},},}';
    const parsed = JSON.parse(sanitizeNgaJson(raw)) as {
      data: { '0': { tid: number; arr: number[] } };
    };
    expect(parsed.data['0'].tid).toBe(123);
    expect(parsed.data['0'].arr).toEqual([1, 2]);
  });
});

describe('parseTopicTitleStyle', () => {
  it('decodes base64 topic_misc bitmasks', () => {
    // type=1, value=0x20 (bold) -> [1,0,0,0,0x20] => AQAAACA
    expect(parseTopicTitleStyle('AQAAACA')).toEqual({ bold: true });

    // type=1, value=0x21 (red + bold) -> [1,0,0,0,0x21] => AQAAACE=
    expect(parseTopicTitleStyle('AQAAACE=')).toEqual({ color: 'red', bold: true });

    // type=1, value=0x42 (blue + italic) -> [1,0,0,0,0x42] => AQAAAEI=
    expect(parseTopicTitleStyle('AQAAAEI=')).toEqual({ color: 'blue', italic: true });
  });

  it('supports tilde-delimited fallback strings', () => {
    expect(parseTopicTitleStyle(undefined, '~green~b~u')).toEqual({
      color: 'green',
      bold: true,
      underline: true,
    });
  });
});

describe('currency, avatar, url, and encoding helpers', () => {
  it('formats copper into gold/silver/copper', () => {
    expect(formatCurrency(19900)).toEqual({ gold: 1, silver: 99, copper: 0 });
    expect(formatCurrency(3400)).toEqual({ gold: 0, silver: 34, copper: 0 });
    expect(formatCurrency(105)).toEqual({ gold: 0, silver: 1, copper: 5 });
  });

  it('formats reputation correctly for positive and negative values', () => {
    expect(formatReputation(10)).toBe(1);
    expect(formatReputation(-10)).toBe(-1);
    expect(formatReputation(0)).toBe(0);
  });

  it('normalizes legacy domains and relative attachment paths', () => {
    expect(normalizeNgaImageUrl('http://img.nga.178.com/attachments/a.png')).toBe(
      'https://img.nga.cn/attachments/a.png'
    );
    expect(normalizeNgaImageUrl('./mon_202612/30/pic.jpg')).toBe(
      'https://img.nga.cn/attachments/mon_202612/30/pic.jpg'
    );
  });

  it('parses avatars from strings and NGA objects', () => {
    expect(parseNgaAvatar('http://img.nga.178.com/a.jpg http://img.nga.178.com/b.jpg')).toBe(
      'https://img.nga.cn/a.jpg'
    );
    expect(parseNgaAvatar({ '0': 'https://img.nga.cn/x.png', l: 1 })).toBe('https://img.nga.cn/x.png');
    expect(parseNgaAvatar('0')).toBe('');
  });

  it('escapes supplementary-plane emoji for GBK submission', () => {
    expect(escapeForNgaSubmit('测试😀完成')).toBe('测试&#x1f600;完成');
  });

  it('decodes valid NGA anonymous names and handles invalid input safely', () => {
    const decoded = decodeAnonymousName('#anony_0102030405060708090a0b0c0d0e0f10');
    expect(decoded.length).toBe(6);
    expect(decoded).not.toContain('#anony_');
    expect(decodeAnonymousName('#anony_bad')).toBe('匿名用户');
    expect(decodeAnonymousName('正常用户名')).toBe('正常用户名');
  });

  it('parses both numeric unix timestamps and formatted NGA date strings', () => {
    expect(parseNgaTimestamp(1798623124)).toBe(1798623124);
    expect(parseNgaTimestamp('1798623124')).toBe(1798623124);
    const parsedStr = parseNgaTimestamp('2026-12-30 17:32');
    expect(parsedStr).toBeGreaterThan(1700000000);
    expect(parseNgaTimestamp('')).toBe(0);
    expect(parseNgaTimestamp(null)).toBe(0);
  });
});
