import { readFile } from "node:fs/promises";
const reader = await readFile("node_modules/@guidepup/virtual-screen-reader/lib/esm/index.browser.js","utf8");
// Read the active sheet from its first heading to its last control. Test name,
// modality and focus separately against the browser's native accessibility tree.
export async function narrate(page, activate, selector = "dialog[open] .sheet") {
  return page.evaluate(async ({reader,activate,selector})=>{
    const url=URL.createObjectURL(new Blob([reader],{type:"text/javascript"}));
    const {virtual:v}=await import(url);
    URL.revokeObjectURL(url);
    const surface=Array.from(document.querySelectorAll(selector)).at(-1);
    if (!surface) throw new Error("Нет области чтения "+selector);
    const speech=[];
    await v.start({container:surface});
    try {
      for(let i=0;i<160;i++) {
        const text=await v.lastSpokenPhrase();
        if(!activate && i > 0 && text===speech[0]) break;
        speech.push(text);
        if(activate && text===activate){ await v.act(); return speech; }
        if(text==="end of contentinfo" || text==="end of document")break;
        await v.next();
      }
      if(activate)throw new Error("Диктор не обнаружил "+activate);
      return speech;
    } finally { await v.stop(); }
  },{reader,activate,selector});
}
