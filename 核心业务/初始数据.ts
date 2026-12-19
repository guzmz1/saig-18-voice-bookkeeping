import type { DB, Review } from "./类型定义";
import { dateKey } from "./格式转换";
export function seed(): DB {
  const menu = [
    "鱼籽炸酱面|鱼籽颗粒搭配肉酱，咸鲜微辣|18",
    "三鲜鱼籽面|虾仁、香菇和鱼籽，清汤不辣|22",
    "炸酱拌面|黄豆酱慢炒肉末，酱香浓郁|15",
    "热干面|芝麻酱拌碱面，配萝卜丁|9",
    "牛肉汤面|牛腱切片，汤底微辣|24",
    "番茄鸡蛋面|番茄酸甜，鸡蛋软嫩|14",
    "卤蛋|酱卤鸡蛋一枚|3",
    "拍黄瓜|蒜香米醋，清脆爽口|8",
    "香干拌藕丁|莲藕配豆干，微辣|9",
    "卤牛肉|薄切牛腱配香菜|19",
    "老武汉酸梅汤|乌梅山楂熬制，冰镇酸甜|6",
    "桂花豆浆|黄豆现磨，桂花微甜|5",
  ].map((row, i) => {
    const [name, description, p] = row.split("|");
    return {
      id: "D" + i,
      name,
      description,
      priceCents: Number(p) * 100,
      category: i < 6 ? "面食" : i < 10 ? "小菜" : "饮品",
      soldOut: false,
    };
  });
  const good = [
    "包装严实，到手没洒",
    "送得快，封签完整",
    "分装很细心，口味合适",
    "提前送到，份量足",
    "准时送达，味道很赞",
    "餐盒干净，下次还点",
    "配送很快，家人喜欢",
  ];
  const fair = [
    "口味一般，配送准时",
    "等了会儿，包装还行",
    "分量普通，送达准时",
    "味道尚可，袋子有点皱",
  ];
  const bad = [
    "送晚半小时，体验很差",
    "袋子破了，有漏洒",
    "餐盒压扁，失望",
    "少送一份，没收到",
    "封签破损，不满意",
  ];
  const reviews = Array.from({ length: 50 }, (_, i): Review => {
    const pool = i < 28 ? good : i < 40 ? fair : bad;
    const dish = menu[(i * 5) % 12].name;
    return {
      id: "R" + i,
      dish,
      text: dish + "，" + pool[i % pool.length],
      expected: i < 28 ? "好评" : i < 40 ? "中评" : "差评",
      status: "NEW",
      reply: "",
    };
  });
  return {
    menu,
    reviews,
    orders: [],
    logs: [],
    members: Array.from({ length: 30 }, (_, i) => ({
      id: "M" + (101 + i),
      name: "食客 " + (101 + i),
      birthMonth: ((new Date().getMonth() + i) % 12) + 1,
      visits: i % 3 === 1 ? 1 : (i % 8) + 2,
      points: 120 + i * 7,
      channel: i % 2 ? "短信" : "站内信",
      consent: i % 3 !== 1,
      unsubscribed: false,
      couponUsed: false,
    })),
    entries: Array.from({ length: 30 }, (_, i) => {
      const portions = 68 + ((i * 17) % 43);
      return (["income", "expense"] as const).map((kind, j) => ({
        id: "E" + i + j,
        date: dateKey(-i),
        kind,
        label: j ? "食材采购" : "店内营业",
        amountCents: j ? portions * 680 : portions * 1820,
        portions: j ? 0 : portions,
      }));
    }).flat(),
  };
}
