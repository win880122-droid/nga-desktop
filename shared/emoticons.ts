export interface EmoticonItem {
  group: string;
  name: string;
  code: string;
  file: string;
  url: string;
}

export interface EmoticonGroup {
  id: string;
  label: string;
  items: EmoticonItem[];
}

export const NGA_EMOTICON_BASE_URL = 'https://img4.nga.cn/ngabbs/post/smile';

const AC_ENTRIES: Array<[string, string]> = [
  ['blink', 'ac0'],
  ['goodjob', 'ac1'],
  ['笑', 'ac1'],
  ['上', 'ac2'],
  ['中枪', 'ac3'],
  ['狂', 'ac4'],
  ['冷', 'ac5'],
  ['凌乱', 'ac6'],
  ['反对', 'ac7'],
  ['吓', 'ac8'],
  ['吻', 'ac9'],
  ['呆', 'ac10'],
  ['咦', 'ac11'],
  ['汗', 'ac12'],
  ['酷', 'ac13'],
  ['哭1', 'ac14'],
  ['哭笑', 'ac15'],
  ['哼', 'ac16'],
  ['喘', 'ac17'],
  ['喷', 'ac18'],
  ['嘲笑', 'ac19'],
  ['嘲笑1', 'ac20'],
  ['囧', 'ac21'],
  ['委屈', 'ac22'],
  ['心', 'ac23'],
  ['忧伤', 'ac24'],
  ['怒', 'ac25'],
  ['怕', 'ac26'],
  ['嘘', 'ac27'],
  ['愁', 'ac28'],
  ['抓狂', 'ac29'],
  ['抠鼻', 'ac30'],
  ['擦汗', 'ac31'],
  ['无语', 'ac32'],
  ['晕', 'ac33'],
  ['OK', 'ac34'],
  ['瞎', 'ac35'],
  ['羞', 'ac36'],
  ['羡慕', 'ac37'],
  ['花痴', 'ac38'],
  ['茶', 'ac39'],
  ['风扇', 'ac40'],
  ['雨', 'ac41'],
  ['赞同', 'ac42'],
  ['闪光', 'ac43'],
  ['黑枪', 'ac44'],
  ['礼物', 'ac45'],
  ['蛋糕', 'ac46'],
  ['熊猫', 'ac47'],
];

const A2_ENTRIES: Array<[string, string]> = [
  ['goodjob', 'a2_02'],
  ['偷笑', 'a2_03'],
  ['怒', 'a2_04'],
  ['诶嘿', 'a2_05'],
  ['笑', 'a2_07'],
  ['那个…', 'a2_08'],
  ['哦嗬嗬嗬', 'a2_09'],
  ['舔', 'a2_10'],
  ['有何贵干', 'a2_11'],
  ['病娇', 'a2_12'],
  ['lucky', 'a2_13'],
  ['鬼脸', 'a2_14'],
  ['大哭', 'a2_15'],
  ['哭', 'a2_17'],
  ['惊', 'a2_19'],
  ['poi', 'a2_20'],
  ['恨', 'a2_21'],
  ['囧2', 'a2_22'],
  ['你看看你', 'a2_25'],
  ['yes', 'a2_26'],
  ['doge', 'a2_27'],
  ['自戳双目', 'a2_28'],
  ['偷吃', 'a2_30'],
  ['冷笑', 'a2_31'],
  ['壁咚', 'a2_32'],
  ['不活了', 'a2_33'],
  ['不明觉厉', 'a2_36'],
  ['jojo立3', 'a2_39'],
  ['jojo立5', 'a2_40'],
  ['jojo立4', 'a2_41'],
  ['威吓', 'a2_42'],
  ['你已经死了', 'a2_45'],
  ['认真', 'a2_48'],
  ['你这种人…', 'a2_49'],
  ['抢镜头', 'a2_52'],
  ['干杯', 'a2_54'],
  ['干杯2', 'a2_55'],
];

const NG_ENTRIES: Array<[string, string]> = [
  ['呲牙笑', 'ng_1'],
  ['奸笑', 'ng_2'],
  ['鄙视', 'ng_3'],
  ['大哭', 'ng_4'],
  ['惊', 'ng_5'],
  ['委屈', 'ng_6'],
  ['吐血', 'ng_7'],
  ['扇笑', 'ng_8'],
  ['吃瓜', 'ng_17'],
];

const PG_ENTRIES: Array<[string, string]> = [
  ['战斗力', 'pg01'],
  ['哈啤', 'pg02'],
  ['满分', 'pg03'],
  ['衰', 'pg04'],
  ['拒绝', 'pg05'],
  ['心', 'pg06'],
  ['严肃', 'pg07'],
  ['吃瓜', 'pg08'],
  ['嘣', 'pg09'],
  ['嘣2', 'pg10'],
  ['冻', 'pg11'],
  ['谢', 'pg12'],
  ['哭', 'pg13'],
  ['响指', 'pg14'],
  ['转身', 'pg15'],
];

const PST_ENTRIES: Array<[string, string]> = [
  ['举手', 'pt00'],
  ['亲', 'pt01'],
  ['偷笑', 'pt02'],
  ['偷笑2', 'pt03'],
  ['偷笑3', 'pt04'],
  ['傻眼', 'pt05'],
  ['傻眼2', 'pt06'],
  ['兔子', 'pt07'],
  ['发光', 'pt08'],
  ['呆', 'pt09'],
  ['呆2', 'pt10'],
  ['呆3', 'pt11'],
  ['满足', 'pt42'],
  ['醉', 'pt59'],
  ['音乐', 'pt62'],
];

const DT_ENTRIES: Array<[string, string]> = [
  ['ROLL', 'dt01'],
  ['上', 'dt02'],
  ['傲娇', 'dt03'],
  ['叉出去', 'dt04'],
  ['发光', 'dt05'],
  ['呵欠', 'dt06'],
  ['哭', 'dt07'],
  ['啃古头', 'dt08'],
  ['嘲笑', 'dt09'],
  ['心', 'dt10'],
  ['怒', 'dt11'],
  ['怒2', 'dt12'],
  ['怨', 'dt13'],
  ['惊', 'dt14'],
  ['惊2', 'dt15'],
  ['无语', 'dt16'],
  ['星星眼', 'dt17'],
  ['星星眼2', 'dt18'],
  ['晕', 'dt19'],
  ['注意', 'dt20'],
  ['注意2', 'dt21'],
  ['泪', 'dt22'],
  ['泪2', 'dt23'],
  ['烧', 'dt24'],
  ['笑', 'dt25'],
  ['笑2', 'dt26'],
  ['笑3', 'dt27'],
  ['脸红', 'dt28'],
  ['脸红2', 'dt29'],
  ['药', 'dt30'],
  ['衰', 'dt31'],
  ['鄙视', 'dt32'],
  ['闲', 'dt33'],
];

function toGroupItems(group: string, entries: Array<[string, string]>): EmoticonItem[] {
  const seen = new Set<string>();
  const items: EmoticonItem[] = [];
  for (const [name, file] of entries) {
    if (seen.has(file)) continue;
    seen.add(file);
    items.push({
      group,
      name,
      code: `[s:${group}:${name}]`,
      file,
      url: `${NGA_EMOTICON_BASE_URL}/${file}.png`,
    });
  }
  return items;
}

export const EMOTICON_GROUPS: EmoticonGroup[] = [
  { id: 'ac', label: 'AC娘', items: toGroupItems('ac', AC_ENTRIES) },
  { id: 'a2', label: 'AC娘2', items: toGroupItems('a2', A2_ENTRIES) },
  { id: 'ng', label: 'NG娘', items: toGroupItems('ng', NG_ENTRIES) },
  { id: 'pg', label: '企鹅', items: toGroupItems('pg', PG_ENTRIES) },
  { id: 'pst', label: '潘斯特', items: toGroupItems('pst', PST_ENTRIES) },
  { id: 'dt', label: '麻将脸', items: toGroupItems('dt', DT_ENTRIES) },
];

const GROUP_MAPS: Record<string, Map<string, string>> = {
  ac: new Map(AC_ENTRIES),
  a2: new Map(A2_ENTRIES),
  ng: new Map(NG_ENTRIES),
  pg: new Map(PG_ENTRIES),
  pst: new Map(PST_ENTRIES),
  dt: new Map(DT_ENTRIES),
};

export function resolveEmoticonUrl(group: string, name: string): string | null {
  const g = group.trim().toLowerCase();
  const n = name.trim();
  const groupMap = GROUP_MAPS[g];
  if (groupMap) {
    const file = groupMap.get(n);
    if (file) {
      return `${NGA_EMOTICON_BASE_URL}/${file}.png`;
    }
  }
  // Fallback lookup across all groups by exact name
  for (const map of Object.values(GROUP_MAPS)) {
    const file = map.get(n);
    if (file) {
      return `${NGA_EMOTICON_BASE_URL}/${file}.png`;
    }
  }
  return null;
}
