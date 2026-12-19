import { syncSqliteStore } from "./sqlite持久化";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { seed } from "./初始数据";
import type { DB, Role } from "./类型定义";
const file = path.resolve("data/taoxianju-db.json");
const previous = file + ".previous";
const snapshot = file + ".checkpoint";
export function roleOf(r: Request): Role {
  const staff = r.headers.get("x-team");
  if (staff) {
    const keys = team();
    return staff === keys.kitchen
      ? "kitchen"
      : staff === keys.cashier
        ? "cashier"
        : "guest";
  }
  return local(r) && !new URL(r.url).searchParams.has("guest")
    ? "owner"
    : "guest";
}
export function team(rotate = false): { cashier: string; kitchen: string } {
  const f = path.resolve("data/team.json");
  if (!rotate && fs.existsSync(f))
    return JSON.parse(fs.readFileSync(f, "utf8"));
  const keys = { cashier: crypto.randomUUID(), kitchen: crypto.randomUUID() };
  fs.mkdirSync(path.dirname(f), { recursive: true });
  atomic(f, keys);
  return keys;
}
function atomic(dest: string, value: unknown) {
  const temp = dest + "." + crypto.randomUUID();
  try {
    fs.writeFileSync(temp, JSON.stringify(value, null, 2), {
      flush: true,
      mode: 0o600,
      flag: "wx",
    });
    fs.renameSync(temp, dest);
    syncSqliteStore(dest, value);
  } catch {
    fs.rmSync(temp, { force: true });
    throw Error("写入失败，请检查本机可用空间及文件权限");
  }
}
export function checkpoint(db: DB) {
  validate(db);
  atomic(snapshot, db);
}
export function checkpointTime() {
  return fs.existsSync(snapshot)
    ? fs.statSync(snapshot).mtime.toISOString()
    : "";
}
export function restore(db: DB) {
  if (!fs.existsSync(snapshot)) throw Error("还没有手动备份");
  const copy = load(snapshot);
  for (const k of Object.keys(db)) Reflect.deleteProperty(db, k);
  Object.assign(db, copy);
}
function load(f: string): DB {
  const db = JSON.parse(fs.readFileSync(f, "utf8"));
  validate(db);
  return db;
}

export function version() {
  try {
    return fs.statSync(file, { bigint: true }).mtimeNs.toString();
  } catch {
    return "";
  }
}
export function validate(db: DB) {
  const cents = (n: number) => Number.isSafeInteger(n) && n > 0;
  for (const rows of [db.menu, db.entries, db.orders, db.members, db.reviews]) {
    if (
      !Array.isArray(rows) ||
      new Set(rows.map((r) => r.id)).size !== rows.length
    )
      throw Error("记录编号异常，已停止写入");
  }
  if (
    db.menu.some((d) => !cents(d.priceCents)) ||
    db.entries.some((e) => !cents(e.amountCents))
  )
    throw Error("金额异常，已停止写入");
  const ledger = new Map(db.entries.map((e) => [e.id, e]));
  for (const order of db.orders) {
    const entry = ledger.get(order.id);
    if (order.status === "已取消") {
      if (entry) throw Error("撤单流水未冲销");
      continue;
    }
    if (
      entry?.kind !== "income" ||
      entry.amountCents !== order.amountCents ||
      order.items.reduce((n, d) => n + d.priceCents * d.qty, 0) !==
        order.amountCents
    )
      throw Error("订单和流水不一致，已停止写入");
  }
  if (
    db.members.some(
      (m) =>
        !Number.isSafeInteger(m.points) ||
        m.points < 0 ||
        (m.unsubscribed && m.consent),
    )
  )
    throw Error("会员记录异常，已停止写入");
}
export function mutate<T>(fn: (db: DB) => T): T {
  // No await inside the single-process read / validate / replace transaction.
  const db = read();
  const value = fn(db);
  if (value instanceof Promise) throw Error("事务必须同步完成");
  save(db);
  return value;
}
function save(db: DB) {
  validate(db);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) atomic(previous, load(file));
  atomic(file, db);
  return db;
}
export function read(): DB {
  if (!fs.existsSync(file) && !fs.existsSync(previous)) return save(seed());
  try {
    return load(file);
  } catch {
    if (!fs.existsSync(previous))
      throw Error("账本异常，请保留原件并检查本地备份");
    const db = load(previous);
    if (fs.existsSync(file))
      fs.copyFileSync(file, file + "." + Date.now() + ".damaged");
    db.audit ??= [];
    db.audit.unshift({
      actor: "owner",
      action: "recover",
      time: new Date().toISOString(),
      target: "",
      detail: "已恢复至上次写入前，需核对近期流水",
    });
    atomic(file, db);
    return db;
  }
}
export const local = (r: Request) =>
  r.headers.get("x-tao-local") === "yes" &&
  ["localhost", "127.0.0.1", "[::1]"].includes(
    (r.headers.get("host") || "").replace(/:\d+$/, ""),
  );
export function endpoint(
  fn: (db: DB, b: any) => string | void,
  publicActions: string[] = [],
) {
  return async (r: Request) => {
    try {
      if (
        !r.headers.get("content-type")?.startsWith("application/json") ||
        (r.headers.get("origin") &&
          new URL(r.headers.get("origin")!).host !== r.headers.get("host"))
      )
        throw Error("请求来源不符");
      const raw = await r.text();
      if (raw.length > 8192) throw Error("内容过长");
      const b = JSON.parse(raw);
      if (!b || typeof b.action !== "string") throw Error("缺少操作类型");
      const role = roleOf(r);
      const kitchen =
        role === "kitchen" &&
        publicActions.includes("order") &&
        ["start", "done", "finish"].includes(b.action);
      if (
        role !== "owner" &&
        !kitchen &&
        !(role !== "kitchen" && publicActions.includes(b.action))
      )
        return Response.json({ message: "请在店主本机操作" }, { status: 403 });
      const key = r.headers.get("Idempotency-Key");
      if (key && !/^[a-f0-9]{32}$/.test(key)) throw Error("请求编号无效");
      const payload = createHash("sha256")
        .update(new URL(r.url).pathname + raw)
        .digest("hex");
      const message = mutate((db) => {
        const cached = key && db.requests?.[key];
        if (cached) {
          if (cached.payload !== payload)
            throw Error("请求内容已变化，请重新核对");
          return cached.message;
        }
        const before = db.menu.find((d) => d.id === b.id);
        const old = before
          ? [before.name, before.priceCents, before.soldOut].join(" ")
          : "";
        const message = fn(db, b) || "已保存";
        if (b.action !== "reset") {
          const actions: Record<string, string> = {
            order: "下单",
            start: "开始制作",
            finish: "完成",
            cancel: "取消",
            done: "出餐",
            update: "调整菜单",
            undo: "撤销记账",
            add: "记账",
            confirm: "确认回复",
            draft: "草稿",
            import: "导入摘要",
            join: "入会",
            unsubscribe: "退订",
            points: "积分兑换",
            coupon: "生日券",
            remind: "提醒",
            backup: "手动备份",
            restore: "还原备份",
            rotate: "更换岗位码",
          };
          const detail = before
            ? old +
              " → " +
              [before.name, before.priceCents, before.soldOut].join(" ")
            : message;
          db.audit = [
            {
              actor: role,
              time: new Date().toISOString(),
              action: actions[b.action] || "操作",
              target:
                b.action === "order"
                  ? db.orders[0].id
                  : String(b.id || "").slice(0, 16),
              detail,
            },
            ...(db.audit || []),
          ].slice(0, 500);
        }
        if (key && b.action !== "reset") {
          const recent = Object.entries(db.requests || {}).slice(-255);
          db.requests = Object.fromEntries([
            ...recent,
            [key, { message, payload }],
          ]);
        }
        return message;
      });
      return Response.json({ message });
    } catch (e) {
      return Response.json(
        { message: e instanceof Error ? e.message : "操作失败" },
        { status: 400 },
      );
    }
  };
}
