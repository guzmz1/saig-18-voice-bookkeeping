"use client";
import React,{useEffect,useRef,useState} from "react";
import {Sun,Moon,Monitor,Check,X} from "lucide-react";
const options=[
 {id:"light",title:"浅色模式",icon:Sun},
 {id:"dark",title:"深色模式",icon:Moon},
 {id:"system",title:"跟随系统",icon:Monitor}
];
const key="saig-18-appearance";
export default function Appearance(){
 const [mode,setMode]=useState("system");
 const pane=useRef<HTMLDialogElement>(null);
 const Icon=options.find(o=>o.id===mode)?.icon||Monitor;
 useEffect(()=>{
   const media=matchMedia("(prefers-color-scheme: dark)");
   function sync(){
     let value=document.documentElement.dataset.mode||"system";
     try{value=localStorage.getItem(key)||"system"}catch{}
     if(!options.some(x=>x.id===value))value="system";
     document.documentElement.dataset.mode=value;
     document.documentElement.dataset.theme=value==="system"?(media.matches?"dark":"light"):value;
     setMode(value);
   }
   sync();
   media.addEventListener("change",sync);
   window.addEventListener("storage",sync);
   return ()=>{media.removeEventListener("change",sync);window.removeEventListener("storage",sync)};
 },[]);
 return <><button type="button" className="look" aria-label="切换外观" title="切换外观" aria-haspopup="dialog" onClick={()=>pane.current?.showModal()}><Icon size={17}/><span>外观</span></button>
 <dialog className="looks" ref={pane} aria-label="外观设置" onClick={e=>{if(e.target===pane.current)pane.current.close()}}>
 <div><div className="lookhead">外观设置<button onClick={()=>pane.current?.close()} aria-label="关闭外观设置"><X size={18}/></button></div>
 {options.map(({id,title,icon:Glyph})=><button type="button" className="lookitem" key={id} aria-pressed={mode===id} onClick={()=>{
   const root=document.documentElement;
   root.dataset.mode=id;
   root.dataset.theme=id==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):id;
   try{localStorage.setItem(key,id)}catch{}
   setMode(id);pane.current?.close()
 }}><Glyph size={19}/>{title}{mode===id&&<Check size={18}/>}</button>)}</div></dialog></>
}
