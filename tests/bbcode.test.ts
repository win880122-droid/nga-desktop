import { describe, expect, it } from 'vitest';
import { collectPlainText, parseBBCode } from '../shared/bbcode';

describe('parseBBCode', () => {
  it('parses nested quotes with pid/tid/uid metadata', () => {
    const input =
      '[quote][pid=100,200,1]Reply[/pid] [b]Post by [uid=99]Alice[/uid][/b]\n回复正文[/quote]';
    const nodes = parseBBCode(input);
    expect(nodes).toHaveLength(1);
    const q = nodes[0];
    expect(q.type).toBe('quote');
    if (q.type === 'quote') {
      expect(q.pid).toBe(100);
      expect(q.tid).toBe(200);
      expect(q.uid).toBe('99');
      expect(collectPlainText(q.children)).toContain('Alice');
      expect(collectPlainText(q.children)).toContain('回复正文');
    }
  });

  it('parses collapse, images, internal links, emoticons, formatting, and tables', () => {
    const input = [
      '[collapse=展开详情][b]粗体[/b][del]删除[/del][color=red]红字[/color][/collapse]',
      '[img]./mon_202612/30/demo.jpg[/img]',
      '[url=https://bbs.nga.cn/read.php?tid=41651147&pid=789]查看主题[/url]',
      '[s:ac:哭笑] [s:a2:doge]',
      '[table][tr][td]A[/td][td]B[/td][/tr][/table]',
    ].join('\n');

    const nodes = parseBBCode(input);
    const collapse = nodes.find((n) => n.type === 'collapse');
    expect(collapse).toBeTruthy();
    if (collapse?.type === 'collapse') {
      expect(collapse.title).toBe('展开详情');
    }

    const img = nodes.find((n) => n.type === 'img');
    expect(img).toEqual({
      type: 'img',
      src: 'https://img.nga.cn/attachments/mon_202612/30/demo.jpg',
    });

    const url = nodes.find((n) => n.type === 'url');
    expect(url?.type).toBe('url');
    if (url?.type === 'url') {
      expect(url.internalTid).toBe(41651147);
      expect(url.internalPid).toBe(789);
    }

    const emoticons = nodes.filter((n) => n.type === 'emoticon');
    expect(emoticons).toHaveLength(2);
    if (emoticons[0].type === 'emoticon' && emoticons[1].type === 'emoticon') {
      expect(emoticons[0].url).toBe('https://img4.nga.cn/ngabbs/post/smile/ac15.png');
      expect(emoticons[1].url).toBe('https://img4.nga.cn/ngabbs/post/smile/a2_27.png');
    }

    const table = nodes.find((n) => n.type === 'table');
    expect(table?.type).toBe('table');
    if (table?.type === 'table') {
      expect(table.rows).toHaveLength(1);
      expect(table.rows[0]).toHaveLength(2);
    }
  });

  it('neutralizes unsafe HTML and javascript URLs', () => {
    const input = '<script>alert(1)</script>[url=javascript:alert(1)]点击[/url]';
    const nodes = parseBBCode(input);
    expect(nodes.some((n) => n.type === 'url')).toBe(false);
    expect(collectPlainText(nodes)).toContain('<script>alert(1)</script>');
  });

  it('converts app_api inline quote formatting HTML tags to BBCode safely', () => {
    const input =
      '[quote][tid=1]Topic[/tid] <b>Post by [uid=2]Alice[/uid]:</b><br/>hello<script>alert(1)</script>[/quote]';
    const nodes = parseBBCode(input);
    expect(nodes).toHaveLength(1);
    const q = nodes[0];
    expect(q.type).toBe('quote');
    if (q.type === 'quote') {
      const bold = q.children.find((n) => n.type === 'bold');
      expect(bold).toBeTruthy();
      const plain = collectPlainText(q.children);
      expect(plain).not.toContain('<b>');
      expect(plain).toContain('Post by Alice:');
      expect(plain).toContain('<script>alert(1)</script>');
    }
  });

  it('parses internal UCP user profile links', () => {
    const nodes = parseBBCode('[url=https://bbs.nga.cn/nuke.php?func=ucp&uid=12345]用户主页[/url]');
    expect(nodes).toHaveLength(1);
    const url = nodes[0];
    expect(url.type).toBe('url');
    if (url.type === 'url') {
      expect(url.internalUid).toBe('12345');
    }
  });
});
