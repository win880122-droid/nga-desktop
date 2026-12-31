import { describe, expect, it } from 'vitest';
import { collectPlainText, parseBBCode, plainDisplayText } from '../shared/bbcode';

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

describe('NGA inline videos', () => {
  const src = 'https://img.nga.cn/attachments/mon_202612/27/demo.gif.mp4';
  const html = '<span class="video"><video onplaying="videoPlay(event)" onplay="stopAudio()" ' +
    `src="${src}" class="videoSize" poster="${src}.thumb.jpg" webkit-playsinline controls autobuffer>` +
    '浏览器不支持</video></span>';

  it('keeps the video and poster without exposing HTML or event handlers', () => {
    const nodes = parseBBCode(`前文${html}后文`);
    expect(nodes).toEqual([
      { type: 'text', text: '前文' },
      { type: 'video', src, poster: `${src}.thumb.jpg` },
      { type: 'text', text: '后文' },
    ]);
    expect(collectPlainText(nodes)).toBe(`前文${src}后文`);
  });

  it('recognizes escaped markup and preserves literal code samples', () => {
    expect(parseBBCode(html.replaceAll('<', '&lt;').replaceAll('>', '&gt;'))).toEqual(parseBBCode(html));
    expect(parseBBCode(`[code]${html}[/code]`)).toEqual([{ type: 'code', code: html }]);
  });

  it('rejects unsafe sources and ignores invalid posters', () => {
    expect(parseBBCode('<video src="javascript:alert(1)"></video>')).toEqual([
      { type: 'text', text: '[视频不可用]' },
    ]);
    expect(parseBBCode("<video poster='file:///test' src='./mon_202612/27/demo.gif.mp4'></video>"))
      .toEqual([{ type: 'video', src }]);
  });
});

describe('post markup and navigation', () => {
  const separator = "<h4 class='subtitle' style='line-height:0;font-size:0;padding:0;margin:0 0 3px 0;height:0'></h4>";

  it('turns empty NGA subtitles into line breaks without losing adjacent emoticons', () => {
    const nodes = parseBBCode('前[s:ac:哭笑]' + separator + '后[s:a2:doge]');
    expect(nodes.map((n) => n.type)).toEqual(['text', 'emoticon', 'newline', 'text', 'emoticon']);
    expect(collectPlainText(nodes)).toBe('前[s:ac:哭笑]\n后[s:a2:doge]');
  });

  it('keeps text and formatting in escaped headings and layout wrappers', () => {
    const nodes = parseBBCode('&lt;h4 class="subtitle"&gt;小标题&lt;/h4&gt;<div><span style="color:red"><strong>内容</strong></span></div>');
    expect(nodes.map((n) => n.type)).toEqual(['heading', 'bold', 'newline']);
    expect(collectPlainText(nodes)).toBe('小标题内容\n');
  });

  it('leaves literal markup in code blocks and handles invalid numeric entities', () => {
    const sample = separator + '<b>示例</b><br>';
    expect(parseBBCode('[code=html]' + sample + '[/code]')[0]).toMatchObject({ code: sample });
    expect(collectPlainText(parseBBCode('&#99999999;'))).toBe('&#99999999;');
  });

  it('renders linked images and block quotes without importing HTML attributes', () => {
    const input = '<blockquote><a href="/read.php?tid=45"><img src="./mon_202612/01/a.jpg" onload="ignore()"></a></blockquote>';
    expect(parseBBCode(input)).toMatchObject([{ type: 'quote', children: [
      { type: 'url', internalTid: 45, children: [
        { type: 'img', src: 'https://img.nga.cn/attachments/mon_202612/01/a.jpg' },
      ] },
    ] }]);
    expect(collectPlainText(parseBBCode('<a href="javascript:alert(1)">标签</a>'))).toBe('标签');
  });

  it('carries page numbers through both quote references and internal links', () => {
    expect(parseBBCode('[pid=123,456,7]Reply[/pid]')[0]).toMatchObject({ tid: 456, pid: 123, page: 7 });
    expect(parseBBCode('[url=/read.php?tid=456&pid=123&page=7]查看[/url]')[0])
      .toMatchObject({ internalTid: 456, internalPage: 7 });
  });
});

describe('mixed HTML and BBCode', () => {
  it('shows NGA poll options and counts without web form controls', () => {
    const poll = `<div class="voteBlock" data-vote='{"max_select":1}'"><form>
      <div class="voteTotalTitle"><h2>选哪项？</h2></div><div class="percentBox">
        <div class="voteSubTitle"><label for="vote_item1">
          <input id="vote_item1" name="vote_vote" type="radio" />
          <h2>甲</h2>
        </label></div>
        <div class="percentItem"><div class="percentTxt"><span class="percentNum">3</span>票</div>
          <div class="percentLine"><div class="percentScroll" style="width:75%"></div></div></div>
        <div class="voteSubTitle"><label><input type="radio"/><h2>乙</h2></label></div>
        <div class="percentItem"><div class="percentTxt"><span>1</span>票</div></div>
      </div>
      <div class="voteSubmit">提交投票</div>
      <div class="voteDigest"><p>共4票</p></div></form>
    </div>`;
    expect(collectPlainText(parseBBCode('前' + poll + '后'))).toBe('前\n选哪项？\n• 甲 — 3票\n• 乙 — 1票\n共4票\n后');
    expect(plainDisplayText(poll.replaceAll('<', '&lt;'))).toBe('选哪项？ • 甲 — 3票 • 乙 — 1票 共4票');
    expect(parseBBCode('[code]' + poll + '[/code]')[0]).toMatchObject({ code: poll });
  });

  it('preserves nested lists and inline formatting in a quote', () => {
    const html = '[quote]<ul><li>甲<ol><li><b>乙</b></li></ol></li><li>丙</li></ul>[/quote]';
    expect(parseBBCode(html)).toMatchObject([{ type: 'quote', children: [{
      type: 'list', ordered: false, items: [
        [{ text: '甲' }, { type: 'list', ordered: true, items: [[{ type: 'bold' }]] }],
        [{ text: '丙' }],
      ],
    }] }]);
    expect(collectPlainText(parseBBCode('[list=1][*]甲[*]乙[/list]'))).toBe('• 甲\n• 乙');
  });

  it('keeps table headings, data cells, and scripts in formatted text', () => {
    const table = '<table class="x"><thead><tr><th>式子</th></tr></thead>' +
      '<tbody><tr><td>H<sub>2</sub>O + x<sup>2</sup></td></tr></tbody></table>';
    const nodes = parseBBCode(table);
    expect(nodes).toMatchObject([{ type: 'table', rows: [
      [[{ type: 'bold' }]],
      [[{ text: 'H' }, { type: 'sub' }, { text: 'O + x' }, { type: 'sup' }]],
    ] }]);
    expect(collectPlainText(nodes)).toBe('式子\nH2O + x2');
  });

  it.each(['[center]内容[/center]', '<center>内容</center>'])('centers %s', (input) => {
    expect(parseBBCode(input)).toEqual([{ type: 'align', align: 'center', children: [{ type: 'text', text: '内容' }] }]);
  });

  it('turns spoilers into initially collapsed sections', () => {
    expect(parseBBCode('[spoiler=答案][b]隐藏[/b][/spoiler]')).toMatchObject([
      { type: 'collapse', title: '答案', children: [{ type: 'bold' }] },
    ]);
  });

  it('handles twice-encoded layout while keeping literal examples intact', () => {
    const raw = '&amp;lt;h4 class=&amp;quot;subtitle&amp;quot;&amp;gt;&amp;lt;/h4&amp;gt;';
    expect(collectPlainText(parseBBCode('甲' + raw + '乙'))).toBe('甲\n乙');
    const code = raw + '<table><tr><td>[center]X[/center]</td></tr></table>';
    expect(parseBBCode('[code=html]' + code + '[/code]')).toEqual([{ type: 'code', lang: 'html', code }]);
  });

  it('accepts unquoted image sources without copying unrelated attributes', () => {
    expect(parseBBCode('<img alt="not src=wrong" src=./mon_202601/01/test.jpg onload="ignore()">'))
      .toEqual([{ type: 'img', src: 'https://img.nga.cn/attachments/mon_202601/01/test.jpg' }]);
  });

  it('extracts trusted media including nested sources and skips invalid candidates', () => {
    const html = '<audio controls src="https://img.nga.cn/test.mp3"></audio>' +
      '<video poster="./poster.jpg"><source src="file:///test"><source src=https://img.nga.cn/test.mp4 type="video/mp4"></video>';
    expect(parseBBCode(html)).toEqual([
      { type: 'audio', src: 'https://img.nga.cn/test.mp3' },
      { type: 'video', src: 'https://img.nga.cn/test.mp4', poster: 'https://img.nga.cn/attachments/poster.jpg' },
    ]);
    expect(collectPlainText(parseBBCode('<audio><source src="https://example.org/x"></audio>'))).toBe('[音频不可用]');
  });
});

describe('plainDisplayText', () => {
  it('keeps topic prefixes, comparisons and code samples while cleaning labels', () => {
    expect(plainDisplayText('[讨论] <b>甲</b><h4 class="subtitle"></h4>[color=red]乙[/color]')).toBe('[讨论] 甲 乙');
    expect(plainDisplayText('A < B && B > C [C++]')).toBe('A < B && B > C [C++]');
    expect(plainDisplayText('[List] [table] [B] 测试')).toBe('[List] [table] [B] 测试');
    expect(plainDisplayText('[code]<b>示例</b>[/code]')).toBe('<b>示例</b>');
  });

  it('cleans escaped labels and hides spoiler text in previews', () => {
    expect(plainDisplayText('&amp;lt;span&amp;gt;编辑记录&amp;lt;/span&amp;gt;<br/>[spoiler]答案[/spoiler]'))
      .toBe('编辑记录 [隐藏内容]');
    expect(plainDisplayText('<a href="/read.php?tid=3">链接</a> &amp; 介绍')).toBe('链接 & 介绍');
  });
});
