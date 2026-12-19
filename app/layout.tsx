import "./globals.css";
export const metadata = { title: "语音记账与备料" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{__html:"(function(){var d=document.documentElement,m=\"system\";try{m=localStorage.getItem(\"saig-18-appearance\")||m}catch(e){}d.dataset.mode=m;d.dataset.theme=m===\"dark\"||m===\"system\"&&matchMedia(\"(prefers-color-scheme: dark)\").matches?\"dark\":\"light\"})()"}}/></head>
      <body>{children}</body>
    </html>
  );
}
