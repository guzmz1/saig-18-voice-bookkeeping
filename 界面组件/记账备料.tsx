"use client";
import { useEffect, useRef, useState } from "react";
import {
  Mic,
  ShieldCheck,
  FlaskConical,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { dateKey, money } from "../核心业务/格式转换";
import {
  prep,
  report,
  scenarios,
  samples,
  parseLedger,
  parseBatch,
  duplicates,
  manual,
} from "../核心业务/记账与备料引擎";
import { recordLocal } from "../核心业务/语音记账";
import type { Props } from "../核心业务/类型定义";

export default function LedgerPrepWorkbench({ db: { entries }, act }: Props) {
  const [text, write] = useState(""),
    [days, period] = useState(1),
    [weather, choose] = useState<(typeof scenarios)[number]>("晴天"),
    [results, test] = useState<boolean[]>([]),
    [voice, tell] = useState(""),
    [busy, wait] = useState(false);
  const [day, selectDay] = useState(dateKey()),
    [recording, record] = useState(false),
    [web, useWeb] = useState(false);
  const end = day || dateKey();
  const delta = Math.round(
    (Date.parse(end) - Date.parse(dateKey())) / 86400000,
  );
  const mic = useRef<{ abort: () => void } | null>(null);
  useEffect(() => () => mic.current?.abort(), []);
  async function listen() {
    if (mic.current) {
      mic.current.abort();
      return;
    }
    if (!web) {
      const controller = new AbortController();
      mic.current = controller;
      record(true);
      try {
        const transcript = await recordLocal(controller.signal, tell);
        if (transcript) {
          write(transcript);
          tell("请核对品名、单价和金额，识别有误可直接修改");
        } else tell("未听清，请重新录入");
      } catch {
        tell("无法录音，请检查麦克风权限，或切换系统中文包");
      } finally {
        mic.current = null;
        record(false);
      }
      return;
    }
    const w = window as any,
      S = w.SpeechRecognition || w.webkitSpeechRecognition;
    const fallback = "未能使用本机中文语音包，请输入文字或从压测样本中选择。";
    if (!S || !("processLocally" in S.prototype || "processLocally" in new S()))
      return tell(fallback);
    try {
      const s = new S();
      s.lang = "zh-CN";
      s.processLocally = true;
      if (
        !s.processLocally ||
        !S.available ||
        (await S.available({ langs: [s.lang], processLocally: true })) !==
          "available"
      )
        return tell(fallback);
      s.onresult = (event: any) => {
        write(event.results[0][0].transcript);
        tell("请核对识别结果后入账");
      };
      s.onerror = () => tell(fallback);
      s.onend = () => {
        mic.current = null;
        tell((old) => (old === "正在听…" ? "录音已结束" : old));
      };
      s.start();
      mic.current = s;
      tell("正在听…");
    } catch {
      tell(fallback);
    }
  }
  let drafts: ReturnType<typeof parseBatch> = [],
    error = "";
  try {
    drafts = parseBatch(text);
  } catch (e) {
    error = (e as Error).message;
  }
  const summary = report(entries, days, delta),
    previous = report(entries, days, delta - days),
    recent = entries
      .filter((e) => e.date >= dateKey(delta + 1 - days) && e.date <= end)
      .sort((a, b) => b.date.localeCompare(a.date));
  const chart = Array.from({ length: days === 1 ? 7 : 4 }, (_, i) => {
    const offset = (i - (days === 1 ? 6 : 3)) * days;
    const { income, expense } = report(entries, days, offset + delta);
    return {
      date: dateKey(offset + delta).slice(5),
      收入: income / 100,
      支出: expense / 100,
    };
  });
  return (
    <section className="ledger">
      <div className="row justify-between">
        <h1>记账与备料</h1>
        <span className="badge">
          <ShieldCheck size={16} />
          账目数据仅存在店主本地账户
        </span>
      </div>
      <div className="row">
        <button
          className={days === 1 ? "active" : ""}
          onClick={() => period(1)}
        >
          日报
        </button>
        <button
          className={days === 7 ? "active" : ""}
          onClick={() => period(7)}
        >
          周报
        </button>
        <span className="muted">
          {days === 7 ? dateKey(delta - 6) + " 至 " : ""}
          {end} · 已合并扫码点单
        </span>
      </div>
      <div className="row">
        <label>
          结算截止日{" "}
          <input
            aria-label="日结日期"
            type="date"
            value={day}
            max={dateKey()}
            onChange={(e) =>
              selectDay(
                e.target.value && e.target.value <= dateKey()
                  ? e.target.value
                  : dateKey(),
              )
            }
          />
        </label>
        <button onClick={() => selectDay(dateKey())}>今天</button>
        <button
          onClick={() => {
            const csv = [
              ["日期", "摘要", "收入（元）", "支出（元）", "状态"],
              ...recent.map((e) => [
                e.date,
                e.label,
                e.kind === "income" ? (e.amountCents / 100).toFixed(2) : "",
                e.kind === "expense" ? (e.amountCents / 100).toFixed(2) : "",
                e.cancelled ? "已冲销，不计入合计" : "有效",
              ]),
              [
                "合计",
                "结余 " + money(summary.net),
                (summary.income / 100).toFixed(2),
                (summary.expense / 100).toFixed(2),
                "",
              ],
            ]
              .map((row) =>
                row
                  .map(
                    (cell) =>
                      '"' +
                      cell
                        .replace(/^([=+@\-\t\r])/, "'$1")
                        .replaceAll('"', '""') +
                      '"',
                  )
                  .join(","),
              )
              .join("\r\n");
            const url = URL.createObjectURL(
              new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
            );
            const link = document.createElement("a");
            link.href = url;
            link.download = "陶仙居-" + end + "-" + days + "天.csv";
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
          }}
        >
          导出本地 CSV
        </button>
      </div>
      <div className="grid3">
        {(["income", "expense", "net"] as const).map((field, i) => {
          const Icon = [ArrowDownLeft, ArrowUpRight, Wallet][i];
          return (
            <div
              key={field}
              className="card row justify-between"
              style={i === 2 ? { background: "#145744", color: "white" } : {}}
            >
              <div>
                {["营业收入", "采购与支出", "收支结余"][i]}
                <h2
                  style={{ fontSize: 28, fontVariantNumeric: "tabular-nums" }}
                >
                  {money(summary[field])}
                </h2>
                <small style={{ opacity: 0.8 }}>
                  较{days === 1 ? "前日" : "前 7 天"}{" "}
                  {summary[field] > previous[field]
                    ? "+"
                    : summary[field] < previous[field]
                      ? "−"
                      : ""}
                  {money(Math.abs(summary[field] - previous[field]))}
                </small>
              </div>
              <Icon
                size={35}
                color={i === 1 ? "var(--negative,#bf492b)" : i === 2 ? "#ffd89b" : "var(--positive,#145744)"}
              />
            </div>
          );
        })}
      </div>
      <div className="grid2">
        <div className="card">
          <div className="row justify-between">
            <h2>说一句记账</h2>
            <button
              onClick={() =>
                test(
                  samples.map(([t, k, c]) => {
                    try {
                      const a = parseLedger(t);
                      return a.kind === k && a.amountCents === c;
                    } catch {
                      return false;
                    }
                  }),
                )
              }
            >
              <FlaskConical size={16} />
              10 句压测
            </button>
          </div>
          <p className="muted my-2">
            本机中文识别 · 扫码订单已入账，请勿重复补记。
          </p>
          <div className="row">
            <input
              className="flex-1"
              aria-label="口语记账"
              placeholder="卖了三碗热干面，每碗九元"
              maxLength={360}
              value={text}
              onChange={(e) => write(e.target.value)}
            />
            <button onClick={listen}>
              <Mic size={17} />
              {recording || voice === "正在听…" ? "停止" : "语音记账"}
            </button>
          </div>
          <div className="row mt-3">
            {[
              ["售面示例", samples[6][0]],
              ["进货示例", samples[7][0]],
              [
                "多笔示例",
                "今天买了二十斤面粉，一斤三块五，又买了五十个鸡蛋，一共四十块",
              ],
            ].map(([name, t]) => (
              <button
                key={name}
                style={{ fontSize: 13, padding: "4px 10px", borderRadius: 16 }}
                onClick={() => write(t)}
              >
                {name}
              </button>
            ))}
          </div>
          <label className="muted">
            语音来源{" "}
            <select
              value={web ? "web" : "model"}
              disabled={recording || voice === "正在听…"}
              onChange={(e) => useWeb(e.target.value === "web")}
            >
              <option value="model">内置离线中文模型</option>
              <option value="web">系统中文包</option>
            </select>
          </label>
          {voice && (
            <p role="status" className="muted">
              {voice}
            </p>
          )}
          <div className="row justify-between my-4 rounded-xl bg-[#f5f5ed] p-4">
            <div>
              {drafts.length
                ? drafts.map((d, i) => (
                    <div key={i}>
                      <b>{d.label}</b> · {d.date.slice(5)}{" "}
                      {d.kind === "income" ? "收入" : "支出"}{" "}
                      {money(d.amountCents)}{" "}
                      {d.portions > 0
                        ? " · 备料销量 +" + d.portions + " 份"
                        : ""}
                    </div>
                  ))
                : text
                  ? error
                  : "等待识别金额与收支方向"}
              {drafts.length > 1 && (
                <b>
                  合计收入{" "}
                  {money(
                    drafts.reduce(
                      (a, d) => a + (d.kind === "income" ? d.amountCents : 0),
                      0,
                    ),
                  )}{" "}
                  · 支出{" "}
                  {money(
                    drafts.reduce(
                      (a, d) => a + (d.kind === "expense" ? d.amountCents : 0),
                      0,
                    ),
                  )}
                </b>
              )}
              {duplicates(entries, drafts) && (
                <p className="danger">
                  发现同日同方向同金额流水，请确认是否重复。
                </p>
              )}
            </div>
            <button
              className="primary"
              disabled={!drafts.length || busy || recording}
              onClick={async () => {
                const allowDuplicate = duplicates(entries, drafts);
                if (
                  allowDuplicate &&
                  !confirm("同日已有相同方向和金额的流水，仍要新增吗？")
                )
                  return;
                wait(true);
                if (await act({ action: "add", text, allowDuplicate })) {
                  selectDay(dateKey());
                  if (drafts.some((d) => d.date === dateKey(-1))) period(7);
                  write("");
                  tell("");
                }
                wait(false);
              }}
            >
              确认入账
            </button>
          </div>
          {results.length > 0 && (
            <div>
              <div className="row justify-between">
                <b>口语文本解析 {results.filter(Boolean).length}/10 · 未入账</b>
                <button onClick={() => test([])}>收起</button>
              </div>
              <div className="grid gap-1 my-2">
                {samples.map(([t, k, c], i) => (
                  <button
                    key={t}
                    className="justify-between"
                    onClick={() => write(t)}
                  >
                    {results[i] ? "✓" : "×"} {t}
                    <span>
                      {k === "income" ? "收入" : "支出"} {money(c)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="card">
          <div className="row justify-between">
            <h2>收支趋势</h2>
            <span className="muted">
              {days === 1 ? "近 7 天" : "近 4 周 · 按截止日标注"} / 元
            </span>
          </div>
          <div className="row text-sm my-2">
            <span style={{ color: "var(--positive,#145744)" }}>● 收入</span>
            <span style={{ color: "var(--negative,#bf492b)" }}>● 支出</span>
          </div>
          <div style={{ height: 190 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart}>
                <CartesianGrid vertical={false} stroke="#eee" />
                <XAxis dataKey="date" fontSize={12} tickLine={false} />
                <YAxis
                  width={47}
                  fontSize={12}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip />
                <Bar
                  dataKey="收入"
                  fill="var(--bars,#23735b)"
                  radius={[5, 5, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="支出"
                  fill="#df8555"
                  radius={[5, 5, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      <div className="grid2">
        <div className="card">
          <div className="row justify-between">
            <h2>明日备料</h2>
            <div className="row">
              {scenarios.map((s) => (
                <button
                  key={s}
                  className={weather === s ? "active" : ""}
                  onClick={() => choose(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <p className="muted my-2">
            近 30 天共 {report(entries, 30).portions} 份，日均{" "}
            {(report(entries, 30).portions / 30).toFixed(1)} 份 ·
            模拟场景，向上取整至 0.1 公斤
          </p>
          <table>
            <thead>
              <tr>
                <th>原料</th>
                <th>公斤</th>
                <th>估算依据</th>
              </tr>
            </thead>
            <tbody>
              {prep(entries, weather).map((p) => (
                <tr key={p.name}>
                  <td className="whitespace-nowrap">{p.name}</td>
                  <td>
                    <b>{p.kg}</b>
                  </td>
                  <td>
                    {p.reason}
                    <div className="muted">
                      约 {p.baseKg} 公斤 × {p.factor}%
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          <div className="row justify-between mb-3">
            <h2>本期流水</h2>
            <span className="badge">
              {recent.filter((e) => !e.cancelled).length} 笔 · 面食{" "}
              {summary.portions} 份
            </span>
          </div>
          <div className="max-h-80 overflow-auto">
            <table>
              <thead>
                <tr>
                  <th>日期</th>
                  <th>摘要</th>
                  <th>金额</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((e) => (
                  <tr key={e.id} style={{ opacity: e.cancelled ? 0.55 : 1 }}>
                    <td>{e.date.slice(5)}</td>
                    <td className="break-all">
                      {e.label}{" "}
                      {e.cancelled ? (
                        <small>已冲销</small>
                      ) : (
                        manual(e.id) && (
                          <button
                            style={{ padding: "2px 6px" }}
                            onClick={() => {
                              if (
                                confirm(
                                  "撤销这笔 " +
                                    money(e.amountCents) +
                                    " 流水？原始记录将保留。",
                                )
                              )
                                void act({ action: "undo", id: e.id });
                            }}
                          >
                            撤销
                          </button>
                        )
                      )}
                    </td>
                    <td
                      style={{
                        color: e.kind === "income" ? "var(--positive,#145744)" : "var(--negative,#bf492b)",
                      }}
                    >
                      {e.kind === "income" ? "+" : "−"}
                      {money(e.amountCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <style>
        {
          ".ledger{display:grid;gap:16px;grid-template-columns:minmax(0,1fr)}.ledger button{padding:8px 11px}@media(max-width:930px){.ledger .grid2{grid-template-columns:1fr}}"
        }
      </style>
    </section>
  );
}
