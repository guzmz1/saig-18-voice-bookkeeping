import {
  endpoint,
  read,
  roleOf,
  team,
  version,
  checkpoint,
  checkpointTime,
  restore,
} from "@/核心业务/数据存储";
import { seed } from "@/核心业务/初始数据";
import os from "node:os";
export function GET(r: Request) {
  const role = roleOf(r),
    guest = role === "guest";
  const tag = version();
  const etag = JSON.stringify(role + tag);
  if (tag && r.headers.get("if-none-match") === etag)
    return new Response(null, { status: 304, headers: { etag } });
  const db = read();
  delete db.requests;
  for (const o of db.orders) {
    delete o.trackingHash;
    if (role !== "owner") delete o.memberId;
  }
  if (role !== "owner") {
    db.entries = [];
    db.members = [];
    db.reviews = [];
    db.logs = [];
    delete db.audit;
  }
  for (const m of db.members) delete m.guestHash;
  // 受限环境可能不允许枚举网卡，此时保留本机工作台。
  let interfaces: ReturnType<typeof os.networkInterfaces> = {};
  try {
    interfaces = os.networkInterfaces();
  } catch {
    // 沿用下方未检测到局域网地址时的 localhost 链接。
  }
  const ip = Object.entries(interfaces)
    .filter(([name]) => !/virtual|vEthernet|vmware|wsl|docker/i.test(name))
    .flatMap(([, list]) => list || [])
    .find(
      (n) =>
        n?.family === "IPv4" &&
        !n.internal &&
        /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address),
    )?.address;
  return Response.json(
    {
      db: guest
        ? {
            menu: db.menu,
            entries: [],
            members: [],
            orders: [],
            reviews: [],
            logs: [],
          }
        : db,
      guest,
      role,
      ...(role === "owner"
        ? { team: team(), backupTime: checkpointTime() }
        : {}),
      url: "http://" + (ip || "localhost") + ":3118/?guest=1",
    },
    { headers: { "Cache-Control": "private,no-store", etag } },
  );
}
export const POST = endpoint((db, b) => {
  if (b.action === "backup") {
    checkpoint(db);
    return "已保存本机备份";
  }
  if (b.action === "restore") {
    restore(db);
    return "已还原本机备份";
  }
  if (b.action === "rotate") {
    team(true);
    return "岗位入口已更新";
  }
  if (b.action !== "reset") throw Error("无效操作");
  delete db.requests;
  delete db.audit;
  Object.assign(db, seed());
  return "演示数据已恢复";
});
