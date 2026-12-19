import { dateKey } from "./格式转换";
import type { DB, Entry } from "./类型定义";

export const samples: [string, Entry["kind"], number][] = [
  ["今天卖面收了八百六十元", "income", 86000],
  ["进货鱼籽花了120块5", "expense", 12050],
  ["外卖到账 236.80 元", "income", 23680],
  ["买鸡蛋三十二块五毛", "expense", 3250],
  ["昨天营业额一千零八十元", "income", 108000],
  ["支付水费九十六元八角六分", "expense", 9686],
  ["卖了十二碗鱼籽炸酱面，每碗十八元", "income", 21600],
  ["采购黄瓜五斤，每斤三块六", "expense", 1800],
  ["堂食卖出20份热干面，共收180元", "income", 18000],
  ["面粉支出四十五点六元", "expense", 4560],
];
const digits = "零一二三四五六七八九";
function chinese(s: string): number {
  if (!s) return 0;
  if (/^\d+$/.test(s)) return Number(s);
  if (!/^[零一二三四五六七八九十百千万]+$/.test(s))
    throw Error("请统一金额数字格式");
  if (s.includes("万")) {
    const [a, b, ...extra] = s.split("万");
    if (extra.length || !a) throw Error("请核对万元金额");
    return chinese(a) * 10000 + chinese(b) * (b.length === 1 ? 1000 : 1);
  }
  if (!/[十百千]/.test(s))
    return Number([...s].map((c) => digits.indexOf(c)).join(""));
  let sum = 0,
    unit = 10000,
    pending = -1,
    zero = false;
  for (const c of s) {
    const n = digits.indexOf(c);
    if (n === 0) {
      zero = true;
      continue;
    }
    if (n > 0) {
      if (pending !== -1) throw Error("请核对金额");
      pending = n;
      continue;
    }
    const u = 10 ** " 十百千".indexOf(c);
    if (u >= unit || (pending === -1 && (sum > 0 || u !== 10)))
      throw Error("请核对金额");
    sum += (pending < 0 ? 1 : pending) * u;
    unit = u;
    pending = -1;
    zero = false;
  }
  return sum + Math.max(0, pending) * (zero ? 1 : unit / 10);
}
type Draft = Omit<Entry, "id"> & {
  quantity?: number;
  unit?: string;
  unitCents?: number;
};
export function parseLedger(text: string): Draft {
  if (typeof text !== "string" || text.length > 90)
    throw Error("请输入简短的收支记录");
  const clean = text
    .normalize("NFKC")
    .replace(/[\s。！!]/g, "")
    .replace(/两/g, "二")
    .replace(/〇/g, "零")
    .replace(/昨[日儿]|昨个儿?/g, "昨天")
    .replace(/今儿个?|今个儿?/g, "今天")
    .replace(/过早/g, "早餐")
    .replace(/搞了|搞哒|买哒/g, "买了")
    .replace(/卖哒/g, "卖了")
    .replace(/花哒|用了/g, "花了")
    .replace(/收哒/g, "收了")
    .replace(/块把|百把|几十|差不多|多块|来块|多元|来元|[几余]/g, "估计")
    .replace(/块钱整|块整|元整/g, "元")
    .replace(/到帐/g, "到账")
    .replace(/块半$/, "块五")
    .replace(/(每|一)(碗|份|斤|杯|个|公斤)半块$/, "每$2零块五");
  if (
    /\[unk\]|不卖|不买|没收|没付|没花|还没|未到账|不是|别算|取消|别记|不记|没有|没卖|没买|未收|未付|负|退款|退货|退回|明天|前天|上周|[?？]|估计|大约|左右|可能|大概|(?:今天.*昨天|昨天.*今天)/.test(
      clean,
    )
  )
    throw Error("金额、日期或收支状态不确定，请补充实际发生的准确数额");
  if (/\d,\d/.test(clean)) throw Error("金额请去掉分隔符，保留小数点");
  const sentence = clean.replace(/,/g, "").replace(/一共/g, "共");

  const income =
    /收入|收款|卖了|卖出|售出|营业额|到账|收到|收了|营收|入账|进账|卖面|共收|收钱/.test(
      sentence,
    );
  const expense =
    /支出|进货|进了|采购|花了|购买|买|支付|付了|开销|交了|共花|共付/.test(
      sentence,
    );
  if (income === expense) throw Error("请明确收入或支出，多笔之间说「另外」");
  // Parse quantity separately from money. Per-unit prices require explicit units.
  const normalized = sentence.replace(/三鲜/g, "叁鲜");
  const parts = normalized.match(
    /^([^\d零一二三四五六七八九十百千万+\-\.]*?)([\d零一二三四五六七八九十百千万]+)(公斤|千克|斤|碗|份|杯|个|袋|箱|瓶|包|盒|枚)(.*)$/,
  );
  let quantity: number | undefined, unit: string | undefined;
  let rest = normalized;
  if (parts) {
    quantity = chinese(parts[2]);
    unit = parts[3];
    if (!Number.isSafeInteger(quantity) || quantity <= 0 || quantity > 9999)
      throw Error("数量需在 1 到 9999 之间");
    rest = parts[1] + parts[4];
    // Spoken “一碗十八元” following a count is also a unit price.
    rest = rest.replace(
      new RegExp("一" + unit + "(?=[\\d零一二三四五六七八九十百千万])"),
      "每" + unit,
    );
  }
  const m = rest.match(
    /^([^\d零一二三四五六七八九十百千万+\-\.]*?)([\d零一二三四五六七八九十百千万]+)(?:[点.]([\d零一二三四五六七八九]{1,2})(?:元|块)?|(?:元|块钱?)(?:([\d零一二三四五六七八九])(?:毛|角|(?!分)))?(?:([\d零一二三四五六七八九])分)?)?(?:钱)?$/,
  );
  if (!m) throw Error("请核对数量及金额，例如「卖了三碗热干面，每碗九元」");
  const [, prefix, whole, frac, jiao, fen] = m;
  const rate = prefix.match(
    /(?:每(公斤|千克|斤|碗|份|杯|个|袋|箱|瓶|包|盒|枚)|单价)(?:是|为)?$/,
  );
  if (
    /每|单价/.test(prefix) &&
    (!rate ||
      !quantity ||
      (rate[1] && rate[1] !== unit) ||
      /共|合计|总计/.test(prefix))
  )
    throw Error("请核对数量与单价单位，或仅报总额");
  const cents =
    chinese(whole) * 100 +
    chinese(frac?.[0] || jiao || "") * 10 +
    chinese(frac?.[1] || fen || "");
  const amountCents = cents * (rate && quantity ? quantity : 1);
  const label =
    prefix
      .replace("叁鲜", "三鲜")
      .replace(/(?:一?共计?|合计|总计)?(?:收了?|花了?|付了?)?$/, "")
      .replace(/(?:每.+|单价.*)$/, "") +
    (quantity ? " · " + quantity + unit : "") +
    (rate ? " × ¥" + (cents / 100).toFixed(2) : "");
  const portions =
    income &&
    quantity &&
    (unit === "碗" || unit === "份") &&
    /面(?!粉)/.test(label)
      ? quantity
      : 0;
  if (
    !Number.isSafeInteger(amountCents) ||
    amountCents < 1 ||
    amountCents > 99999999
  )
    throw Error("金额需在 0.01 至 999999.99 元之间");
  return {
    label,
    kind: income ? "income" : "expense",
    date: dateKey(clean.includes("昨天") ? -1 : 0),
    amountCents,
    portions,
    ...(quantity ? { quantity, unit } : {}),
    ...(rate ? { unitCents: cents } : {}),
  };
}
export function parseBatch(text: string) {
  if (typeof text !== "string" || !text.trim() || text.length > 360)
    throw Error("请说出收支和金额");
  const parts = text
    .normalize("NFKC")
    .replace(/\s+/g, "")
    .split(
      /(?:[;。]|另外|还有|然后|接着|再加|,?(?:又|再)?(?=(?:今天|昨天)?(?:进货|买了|卖了|采购|支付|进了|收入|支出|交了|收款))(?<=元|块|角|毛|分|钱)|,?(?:又|再)(?=买|卖|收|进|付|花|采购|交)|,(?=(?:今天|昨天)?(?:买|卖|进货|采购|支付|支出|收入|交)))/,
    )
    .filter(Boolean);
  if (!parts.length || parts.length > 6) throw Error("一次可核对一至六笔");
  let yesterday = false;
  return parts.map((v, i) => {
    if (/昨[天日儿个]/.test(v)) yesterday = true;
    if (/今[天儿个]/.test(v)) yesterday = false;
    try {
      return parseLedger(yesterday && !v.includes("昨") ? "昨天" + v : v);
    } catch (e) {
      throw Error(
        (parts.length > 1 ? "第 " + (i + 1) + " 笔 · " : "") +
          (e as Error).message,
      );
    }
  });
}
export function duplicates(entries: Entry[], drafts: Draft[]) {
  return drafts.some((d, i) =>
    [...entries, ...drafts.slice(0, i)].some(
      (e) =>
        !e.cancelled &&
        d.date === e.date &&
        d.kind === e.kind &&
        d.amountCents === e.amountCents,
    ),
  );
}
export function manual(id: string) {
  return /^L-|^[a-f0-9]{8}-[a-f0-9]{4}-/i.test(id);
}
export function ledger(
  db: DB,
  b: { action: string; text?: string; id?: string; allowDuplicate?: boolean },
) {
  if (b.action === "undo") {
    const row = db.entries.find((e) => e.id === b.id);
    if (!row || !manual(row.id) || row.cancelled)
      throw Error("仅可撤销有效的手工流水");
    row.cancelled = true;
    return "已撤销，原流水保留供核对";
  }
  if (b.action !== "add") throw Error("无法识别该账务操作");
  const drafts = parseBatch(b.text || "");
  if (b.allowDuplicate !== true && duplicates(db.entries, drafts))
    throw Error("已有同日同方向同金额流水，请核对是否重复");
  db.entries.unshift(
    ...drafts.map((d) => ({ ...d, id: "L-" + crypto.randomUUID() })),
  );
  return "已记入本地账本 · " + drafts.length + " 笔";
}
export function report(entries: Entry[], days: number, offset = 0) {
  const start = dateKey(offset - days + 1),
    end = dateKey(offset);
  let income = 0,
    expense = 0,
    portions = 0;
  for (const e of entries)
    if (!e.cancelled && e.date >= start && e.date <= end) {
      if (e.kind === "income") {
        income += e.amountCents;
        portions += e.portions;
      } else expense += e.amountCents;
    }
  return { income, expense, net: income - expense, portions };
}
export const scenarios = ["晴天", "降温", "大雨", "周末"] as const;
const materials: [string, number, number[], string][] = [
  ["鲜面", 150, [103, 112, 87, 120], "按每份 150 克估算"],
  ["鱼籽", 12, [100, 108, 92, 118], "每两份配 24 克"],
  ["黄瓜", 30, [115, 82, 85, 110], "每五份配 150 克"],
  ["乌梅", 5, [120, 75, 80, 115], "每两份配 10 克"],
];
export function prep(entries: Entry[], weather: (typeof scenarios)[number]) {
  const total = report(entries, 30).portions,
    i = scenarios.indexOf(weather);
  return materials.map(([name, g, factors, reason], k) => {
    const factor = factors[i];
    const condition = [
      "晴天，清凉小菜与饮品更受欢迎",
      "降温，热面需求上升、冷食减少",
      "大雨，到店客流减少",
      "周末，预计家庭客流增加",
    ][i];
    return {
      name,
      baseKg: ((total * g) / 30000).toFixed(2),
      factor,
      kg: (Math.ceil((total * g * factor) / 300000) / 10).toFixed(1),
      reason:
        reason +
        "，" +
        (i === 0 && k < 2 ? "晴天，主食需求平稳" : condition) +
        "（基准量 × " +
        factor +
        "%）",
    };
  });
}
