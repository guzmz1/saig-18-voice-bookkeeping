"use client";
import type { Props } from "@/核心业务/类型定义";
import Appearance from "./外观设置";
import { useEffect, useState, useRef, type ComponentType } from "react";
import {
  Soup,
  RotateCcw,
  ShieldCheck,
  BookOpen,
  Users,
  MessagesSquare,
  ScanLine,
} from "lucide-react";
import Work from "./记账备料";
export default function StoreShell(){
  const [s, update] = useState<Omit<Props, "act">>(),
    [msg, show] = useState(""),
    [online, live] = useState(false),
    [generation, reset] = useState(0);
  const retry = useRef({ data: "", key: "" });
  function access() {
    const key = new URLSearchParams(location.hash.slice(1)).get("team");
    return { "x-team": key || "" };
  }
  const tag = useRef(""),
    seq = useRef(0),
    timer = useRef(0);
  async function refresh() {
    const id = ++seq.current;
    try {
      const r = await fetch(
        "/api/state" + (location.search.includes("guest") ? "?guest=1" : ""),
        {
          headers: { ...access(), "If-None-Match": tag.current },
          cache: "no-store",
        },
      );
      if (r.status === 304) {
        live(true);
        return;
      }
      if (!r.ok) throw Error();
      const next = await r.json();
      if (id === seq.current) {
        tag.current = r.headers.get("etag") || "";
        update(next);
        live(true);
      }
    } catch {
      live(false);
    }
  }
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 750);
    return () => clearInterval(t);
  }, []);
  async function act(body: Record<string, unknown>) {
    clearTimeout(timer.current);
    const data = JSON.stringify(body);
    if (data !== retry.current.data)
      retry.current = {
        data,
        key: Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
          v.toString(16).padStart(2, "0"),
        ).join(""),
      };
    try {
      const r = await fetch(
        "/api/" +
          (["reset", "rotate", "backup", "restore"].includes(
            String(body.action),
          )
            ? "state"
            : "ledger"),
        {
          method: "POST",
          headers: {
            ...access(),
            "Content-Type": "application/json",
            "Idempotency-Key": retry.current.key,
          },
          body: JSON.stringify(body),
        },
      );
      show((await r.json()).message);
      retry.current.data = "";
      await refresh();
      return r.ok;
    } catch {
      show("连接中断，请核对后重试");
      return false;
    } finally {
      timer.current = window.setTimeout(() => show(""), 3500);
    }
  }
  if (!s)
    return (
      <main>正在连接本地小店…若持续未能连接，请检查本机服务和账本文件。</main>
    );
  const owner = s.role === "owner";
  if(!owner)return <main>请在本机打开店主页面。</main>;
  return (
    <>
      <header>
        <div className="brand">
          <Soup size={32} />
          陶仙居 <small>鱼籽炸酱面</small>
        </div>
<strong>语音记账与备料</strong>
        {!owner && !s.guest && (
          <b>{s.role === "kitchen" ? "后厨工作台" : "收银工作台"}</b>
        )}
        <small className="live">{online ? "● LIVE" : "连接中断"}</small>
        {owner && (
          <button
            onClick={async () => {
              if (
                confirm("清空当前记录并恢复演示数据？") &&
                (await act({ action: "reset" }))
              )
                reset((x) => x + 1);
            }}
          >
            <RotateCcw size={15} />
            重置沙盒
          </button>
        )}
        <Appearance/>
      </header>
      <main>
        {owner && (
          <div className="compliance">
            <ShieldCheck size={16} />
            账目仅存店主本地账户　·　虚构演示数据　·　消息仅本地模拟{" "}
          </div>
        )}
        {!online && (
          <p className="danger">
            暂时无法同步，请检查本地服务，提交前核对订单。
          </p>
        )}
        {owner && s.db.audit?.some((a) => a.action === "recover") && (
          <p className="danger">检测到恢复记录，请核对近期流水。</p>
        )}
<Work key={generation} {...s} act={act} />
      </main>
      {msg && (
        <div role="status" className="toast">
          {msg}
        </div>
      )}
    </>
  );
}
