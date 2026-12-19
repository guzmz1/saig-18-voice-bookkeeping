import {createRoot} from "react-dom/client";
import {useState,useRef} from "react";
import {seed} from "../核心业务/初始数据";
import Appearance from "../界面组件/外观设置";
import Work from "../界面组件/记账备料";
import {ledger} from "../核心业务/记账与备料引擎";
function Demo() {
  const [db, update] = useState(seed),
    [version, reset] = useState(0),
    [msg, show] = useState("");
  const timer = useRef(0);
  function feedback(s: string) {
    clearTimeout(timer.current);
    show(s);
    timer.current = window.setTimeout(() => show(""), 2800);
  }
  async function act(body: any) {
    try {
      const next = structuredClone(db);
      const message = ledger(next, body);
      update(next);
      feedback(
        body.action === "order"
          ? "模拟下单成功 · 切换到后厨看板查看"
          : message || "演示记录已更新",
      );
      return true;
    } catch (e) {
      feedback(e.message);
      return false;
    }
  }
  const props = { db, role: "owner", guest: false, act, url: location.href };
return <><header><div className="brand">陶仙居 <small>语音记账与备料</small></div><button onClick={()=>{if(confirm("重置当前项目数据？"))location.reload()}}>重置体验</button><Appearance/></header><main><p className="demoNotice">第 18 题 · 本页仅使用模拟数据，刷新后重置。</p><Work {...props as any}/></main>{msg&&<div role="status" className="toast">{msg}</div>}</>}
createRoot(document.getElementById("root")!).render(<Demo/>)
