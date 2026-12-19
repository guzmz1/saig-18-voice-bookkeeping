import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";
const read = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const inline = (p) =>
  "data:image/webp;base64," +
  fs.readFileSync("public/" + p + ".webp").toString("base64");
const replacePhotos = (s) =>
  s.replace(
    /url\(\/(menu-ai|street|noodles)\.webp\)/g,
    (_, key) => "url(" + inline(key) + ")",
  );
// Only transform preview inputs in memory. Server pages, authorization and local data remain independent.
function cut(s, a, b, sub = "") {
  const start = s.indexOf(a),
    end = s.indexOf(b, start + a.length);
  if (start < 0 || end < 0)
    throw Error("Preview adapter must be updated: " + a);
  return s.slice(0, start) + sub + s.slice(end);
}
const adapter = {
  name: "public-preview",
  setup(b) {
    b.onLoad({ filter: /界面组件[\\/].*\.tsx$/ }, ({ path: p }) => {
      let s = read(p).replaceAll("<style jsx>", "<style>");
      const file = path.basename(p);
      if (file === "经营总览.tsx") {
        s = cut(
          s,
          "  const [show,",
          '  return (\n    <div className="overview">',
        );
        s = cut(s, '      <details className="card">', "    </div>\n  );\n}");
        s = s.replace("比赛演示", "海报图文");
      }
      if (file === "扫码点单.tsx") {
        s = cut(
          s,
          "  const [token, track]",
          "  const latest =",
          "  const progress=orders[0];\n",
        );
        s = cut(
          s,
          "                  const body = JSON.stringify",
          "                    B({});",
          '                  if(await act({action:"order",items,memberId,table,takeaway})){\n',
        );
        s = cut(
          s,
          '              <div className="card code">',
          "            )}",
          '<div className="card"><b>试试点单与后厨联动</b><p className="muted">选择一份面，填写示例会员号 M101 并提交。切换到上方后厨看板，查看新订单并操作出餐。</p></div>\n',
        );
        s = s
          .replace('import { GuestMembership } from "./熟客会员";', "")
          .replace("{guest && <GuestMembership onBind={M} />}", "");
      }
      if (file === "熟客会员.tsx")
        s = s.slice(0, s.indexOf("type Card = Pick"));
      if (file === "记账备料.tsx") {
        s = cut(s, "  const mic =", "  let drafts:");
        s = cut(s, "            <button onClick={listen}>", "          </div>");
        s = cut(
          s,
          '          <label className="muted">\n            语音来源',
          "          {voice &&",
        );
        s = s
          .replace(
            "本机中文识别 · 扫码订单已入账，请勿重复补记。",
            "输入文字或选择示例。麦克风识别请使用本地完整版。",
          )
          .replace("账目数据仅存在店主本地账户", "模拟账本 · 刷新后清空");
      }
      return { contents: replacePhotos(s), loader: "tsx" };
    });
    b.onResolve({ filter: /^node:crypto$/ }, () => ({
      path: "server-only",
      namespace: "demo",
    }));
    b.onLoad({ filter: /.*/, namespace: "demo" }, () => ({
      contents:
        'export function createHash(){throw Error("设备凭证仅在本地完整版可用")}',
    }));
  },
};
const out = await build({
  entryPoints: ["互动演示/演示入口.tsx"],
  bundle: true,
  minify: true,
  write: false,
  platform: "browser",
  target: "es2022",
  jsx: "automatic",
  charset: "ascii",
  plugins: [adapter],
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "inline",
});
const cssDir = ".next/static/css";
const css =
  replacePhotos(
    fs
      .readdirSync(cssDir)
      .filter((n) => n.endsWith(".css"))
      .map((n) => read(cssDir + "/" + n))
      .join("\n"),
  ) + read("互动演示/演示样式.css");
const js = out.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
if (js.includes("/api/") || js.includes("localhost:3017"))
  throw Error("Server dependency in static build");
const images="[]";
const html =
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="陶仙居智慧小店互动演示，体验点单、出餐、记账备料、会员和评价回复。"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data:; connect-src \'none\'; base-uri \'none\'; form-action \'none\'"><link rel="icon" href="data:,"><script>(function(){var d=document.documentElement,m="system";try{m=localStorage.getItem("saig-18-appearance")||m}catch(e){}d.dataset.mode=m;d.dataset.theme=m==="dark"||m==="system"&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"})()</script><title>陶仙居 · 互动演示 | SAIG T03</title><style>' +
  css +
  '</style></head><body><div id="root"><h1>陶仙居智慧小店</h1><p>请用浏览器打开并允许 JavaScript 运行。</p></div><script>window.brandImages=' +
  images +
  ";" +
  js +
  "</script></body></html>";
fs.writeFileSync("互动演示.html", html);
console.log("互动演示.html", Buffer.byteLength(html), "bytes");
