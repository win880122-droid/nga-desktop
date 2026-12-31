import { describe, expect, it } from 'vitest';
import {
  isNavigableUid,
  mergeUserProfile,
  parseLocatePostLocation,
  parseUserProfilePayload,
  parseUserReplyEntries,
} from '../shared/userProfile';

describe('isNavigableUid', () => {
  it('accepts only positive integer UIDs for non-anonymous users', () => {
    expect(isNavigableUid('12345')).toBe(true);
    expect(isNavigableUid(58)).toBe(true);
    expect(isNavigableUid(' 60000000 ')).toBe(true);

    expect(isNavigableUid('0')).toBe(false);
    expect(isNavigableUid('-123')).toBe(false);
    expect(isNavigableUid('guest06b3517c')).toBe(false);
    expect(isNavigableUid('')).toBe(false);
    expect(isNavigableUid(null)).toBe(false);
    expect(isNavigableUid('12345', true)).toBe(false);
  });
});

describe('parseUserProfilePayload', () => {
  it('parses app_api user detail payloads accurately', () => {
    const profile = parseUserProfilePayload(
      {
        uid: 58,
        username: 'UID58',
        group: 'Titan',
        title: 'test3',
        honor: 'test3',
        regdate: 1034682132,
        lastvisit: 1798600000,
        posts: 123,
        money: 15000,
        rvrc: '2.5',
        fame: 0,
        ipLoc: '北京',
        signature: '[b]签名[/b]',
        avatar: 'http://img.nga.178.com/a.jpg',
        medal: [
          {
            id: 350,
            name: '十五周年(豪华版)',
            dscp: '十五周年',
            icon: 'http://img4.nga.cn/ngabbs/medal/350.gif',
          },
        ],
        buffs: [
          { '1': 105, '9': '禁言中' },
          { '1': 129, '9': '获得工作人员权限' },
        ],
        follow_by_num: 795,
        count_like: 4646,
      },
      '58',
      'app_api'
    );

    expect(profile.uid).toBe('58');
    expect(profile.username).toBe('UID58');
    expect(profile.groupName).toBe('Titan');
    expect(profile.title).toBe('test3');
    expect(profile.honor).toBeUndefined();
    expect(profile.regDate).toBe(1034682132);
    expect(profile.lastVisit).toBe(1798600000);
    expect(profile.postNum).toBe(123);
    expect(profile.money).toBe(15000);
    expect(profile.rvrc).toBe(25);
    expect(profile.ipLocation).toBe('北京');
    expect(profile.signature).toBe('[b]签名[/b]');
    expect(profile.avatar).toBe('https://img.nga.cn/a.jpg');
    expect(profile.isMuted).toBe(true);
    expect(profile.followByNum).toBe(795);
    expect(profile.likeCount).toBe(4646);
    expect(profile.medals).toEqual([
      {
        id: 350,
        name: '十五周年(豪华版)',
        description: '十五周年',
        iconUrl: 'https://img4.nga.cn/ngabbs/medal/350.gif',
      },
    ]);
    expect(profile.buffDescriptions).toEqual(['禁言中', '获得工作人员权限']);
  });

  it('parses ucp payloads with comma-separated medal IDs and numeric rvrc/fame', () => {
    const profile = parseUserProfilePayload(
      {
        uid: 999,
        username: '测试用户',
        group: '学徒',
        regdate: 1700000000,
        posts: 88,
        money: 2050,
        rvrc: 10,
        fame: -20,
        medal: '350,0,396',
        sign: '个人签名',
      },
      '999',
      'ucp'
    );

    expect(profile.username).toBe('测试用户');
    expect(profile.rvrc).toBe(-20);
    expect(profile.signature).toBe('个人签名');
    expect(profile.isMuted).toBeUndefined();
    expect(profile.medals).toEqual([
      {
        id: 350,
        name: '勋章 #350',
        iconUrl: 'https://img4.nga.cn/ngabbs/medal/350.gif',
      },
      {
        id: 396,
        name: '勋章 #396',
        iconUrl: 'https://img4.nga.cn/ngabbs/medal/396.gif',
      },
    ]);
  });
});

describe('mergeUserProfile', () => {
  it('preserves post snapshot fields when remote values are masked or zeroed', () => {
    const remote = parseUserProfilePayload(
      {
        uid: 123,
        username: 'UID123',
        group: '用户',
        regdate: 0,
        posts: 0,
        money: 0,
        rvrc: '0',
        avatar: '',
        ipLoc: '上海',
        count_like: 42,
      },
      '123',
      'app_api'
    );

    const merged = mergeUserProfile(remote, {
      uid: '123',
      username: '泰坦坦',
      avatar: 'https://img.nga.cn/avatar.jpg',
      groupName: '学徒',
      regDate: 1761123441,
      postNum: 7449,
      money: 5400,
      rvrc: 10,
      signature: '原签名',
    });

    expect(merged.username).toBe('泰坦坦');
    expect(merged.avatar).toBe('https://img.nga.cn/avatar.jpg');
    expect(merged.groupName).toBe('学徒');
    expect(merged.regDate).toBe(1761123441);
    expect(merged.postNum).toBe(7449);
    expect(merged.money).toBe(5400);
    expect(merged.rvrc).toBe(10);
    expect(merged.signature).toBe('原签名');
    expect(merged.ipLocation).toBe('上海');
    expect(merged.likeCount).toBe(42);
  });

  it('prefers richer remote fields over fallback values', () => {
    const remote = parseUserProfilePayload(
      {
        uid: 123,
        username: '新昵称',
        group: '大漩涡',
        regdate: 1700000000,
        posts: 900,
        money: 8000,
        rvrc: '5',
        avatar: 'https://img.nga.cn/new.jpg',
      },
      '123',
      'app_api'
    );

    const merged = mergeUserProfile(remote, {
      uid: '123',
      username: '旧昵称',
      avatar: 'https://img.nga.cn/old.jpg',
      groupName: '学徒',
      regDate: 1600000000,
      postNum: 100,
      money: 100,
      rvrc: 10,
    });

    expect(merged.username).toBe('新昵称');
    expect(merged.avatar).toBe('https://img.nga.cn/new.jpg');
    expect(merged.groupName).toBe('大漩涡');
    expect(merged.postNum).toBe(900);
    expect(merged.rvrc).toBe(50);
  });
});

describe('parseUserReplyEntries', () => {
  it('parses ordered topic replies with nested __P and handles quote_from', () => {
    const res = parseUserReplyEntries(
      {
        __ROWS: 45,
        __T__ROWS_PAGE: 20,
        __PAGE: 1,
        __T: {
          '1': {
            tid: 999,
            quote_from: 888,
            tpcurl: '/read.php?tid=888',
            fid: -7,
            subject: '第二个回复主题',
            parent: { '2': '网事杂谈' },
            replies: 12,
            __P: {
              pid: 555,
              tid: 888,
              authorid: 123,
              postdate: 1700000200,
              content: '引用内容',
            },
          },
          '0': {
            tid: 777,
            fid: 650,
            subject: '第一个回复主题',
            replies: 3,
            __P: {
              pid: 444,
              tid: 777,
              authorid: 123,
              postdate: 1700000100,
              content: '正文内容',
            },
          },
        },
      },
      '123',
      1
    );

    expect(res.page).toBe(1);
    expect(res.totalRows).toBe(45);
    expect(res.totalPages).toBe(3);
    expect(res.hasMore).toBe(true);
    expect(res.items).toHaveLength(2);
    expect(res.items[0].tid).toBe(777);
    expect(res.items[0].pid).toBe(444);
    expect(res.items[1].tid).toBe(888);
    expect(res.items[1].parentForumName).toBe('网事杂谈');
  });

  it('infers hasMore when __ROWS is missing', () => {
    const single = parseUserReplyEntries(
      {
        __T: [{ tid: 1, subject: 't', __P: { pid: 10, content: 'c' } }],
      },
      '123',
      2
    );
    expect(single.page).toBe(2);
    expect(single.totalPages).toBe(2);
    expect(single.hasMore).toBe(true);
  });
});

describe('parseLocatePostLocation', () => {
  it('extracts tid and page from redirect locations and ignores intermediate redirects', () => {
    expect(
      parseLocatePostLocation('/read.php?tid=47288722&page=17#pid877008079Anchor', 'https://bbs.nga.cn')
    ).toEqual({ tid: 47288722, page: 17 });

    expect(
      parseLocatePostLocation('/read.php?tid=47288722', 'https://bbs.nga.cn')
    ).toEqual({ tid: 47288722, page: 1 });

    expect(
      parseLocatePostLocation('https://bbs.nga.cn/read.php?pid=877008079&to=1', 'https://bbs.nga.cn')
    ).toBeNull();
  });
});
