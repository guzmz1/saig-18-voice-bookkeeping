type Result = { result: { text?: string; partial?: string } };
type Recognizer = {
  on: (name: string, fn: (msg: Result) => void) => void;
  acceptWaveform: (b: AudioBuffer) => void;
  retrieveFinalResult: () => void;
  remove: () => void;
};
type Model = {
  KaldiRecognizer: new (rate: number, words: string) => Recognizer;
};
let model: Promise<{ model: Model; grammar: string }> | undefined;
async function load() {
  const w = window as typeof window & {
    Vosk?: { createModel: (url: string, level: number) => Promise<Model> };
  };
  if (!w.Vosk)
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/speech/vosk.js";
      script.onload = () => resolve();
      script.onerror = reject;
      document.head.append(script);
    });
  const words = await (await fetch("/speech/words.txt")).text();
  const grammar = JSON.stringify(
    words
      .trim()
      .split(/\s+/)
      .map((w) => w.replaceAll("$", " ")),
  );
  return { model: await w.Vosk!.createModel("/speech/cn.tar.gz", -1), grammar };
}
export async function recordLocal(
  signal: AbortSignal,
  info: (s: string) => void,
): Promise<string> {
  info("加载本地中文模型，请稍候…");
  model ??= load().catch((e) => {
    model = undefined;
    throw e;
  });
  const loaded = await model;
  if (signal.aborted) return "";
  info("请允许使用麦克风");
  const audio = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, noiseSuppression: true },
  });
  let context: AudioContext | undefined, rec: Recognizer | undefined;
  try {
    if (signal.aborted) return "";
    context = new AudioContext({ sampleRate: 16000 });
    await context.resume();
    const source = context.createMediaStreamSource(audio);
    const processor = context.createScriptProcessor(4096, 1, 1);
    rec = new loaded.model.KaldiRecognizer(context.sampleRate, loaded.grammar);
    return await new Promise<string>((resolve, reject) => {
      let text = "",
        stopped = false;
      let timeout: number;
      const done = () => {
        if (stopped) return;
        stopped = true;
        source.disconnect();
        processor.disconnect();
        audio.getTracks().forEach((t) => t.stop());
        rec?.retrieveFinalResult();
        window.clearTimeout(timeout);
        timeout = window.setTimeout(() => reject(Error("识别超时")), 8000);
      };
      timeout = window.setTimeout(done, 18000);
      signal.addEventListener("abort", done, { once: true });
      rec!.on("result", (v) => {
        text += (v.result.text || "").replace(/\s/g, "");
        if (stopped) {
          clearTimeout(timeout);
          resolve(text);
        } else info("正在听 · " + text);
      });
      rec!.on("partialresult", (v) =>
        info("正在听 · " + text + (v.result.partial || "").replace(/\s/g, "")),
      );
      processor.onaudioprocess = (e) => {
        if (!stopped) rec?.acceptWaveform(e.inputBuffer);
      };
      source.connect(processor);
      processor.connect(context!.destination);
      info("正在听 · 说完点停止，限 18 秒");
      if (signal.aborted) done();
    });
  } finally {
    audio.getTracks().forEach((t) => t.stop());
    rec?.remove();
    await context?.close();
  }
}
