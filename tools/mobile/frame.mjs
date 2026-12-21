// Take the original Playwright screenshot first. Its controls and the actual
// library components in the front sheet can be inspected without changing any
// interaction, focus, scroll position or timing before the capture.
import {createHash} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {resolve,relative,sep} from "node:path";

const root=resolve(process.env.MOBILE_FRAME_ROOT||"test-results/mobile");
export async function phoneFrame(page,options) {
  const bytes=await page.screenshot(options);
  const name=relative(root,resolve(options.path)).split(sep).join("/");
  if(name.startsWith("..")||!name.endsWith(".png"))return bytes;
  const measured=await page.evaluate(()=>{
    const dialogs=[...document.querySelectorAll("dialog[open]")];
    const scope=dialogs.at(-1)??document;
    const selectors='button,[role="button"],[role="switch"],[role="checkbox"],summary,textarea,input:not([type="hidden"]),select,a[href]';
    const min={width:null,height:null,primary:null};
    const issues=[], wrappedWords=[], marks=new Set(), counters={controls:0,disabled:0,primary:0,labels:0,images:0};
    const title=scope.querySelector(".sheet-title");
    const info=title?.querySelector(".roll-info")?.getBoundingClientRect();
    const close=title?.querySelector(".sheet-close")?.getBoundingClientRect();
    if(info&&close&&Math.min(info.right,close.right)>Math.max(info.left,close.left)+0.1 &&
      Math.min(info.bottom,close.bottom)>Math.max(info.top,close.top)+0.1)
      issues.push({type:"overlap",name:"Назначение и закрытие карточки",tag:"button"});
    const shown=el=>el.checkVisibility({visibilityProperty:true}) && !el.closest("[inert]") && el.getClientRects().length;
    const describe=el=>({tag:el.tagName.toLowerCase(),cls:String(el.className).slice(0,100),parent:String(el.parentElement?.className).slice(0,80),
      name:(el.getAttribute("aria-label")||el.innerText||el.getAttribute("placeholder")||el.labels?.[0]?.innerText||el.title||"")
        .trim().replace(/\s+/g," ").slice(0,80)});
    for(const el of scope.querySelectorAll(".game-art > img")){
      if(!shown(el))continue;
      const parent=el.parentElement, box=parent.getBoundingClientRect(), rect=el.getBoundingClientRect();
      if(box.width<1||box.height<1)continue;
      counters.images++;
      const overflow=Math.max(box.left-rect.left,box.top-rect.top,rect.right-box.right,rect.bottom-box.bottom);
      if(overflow>.5 || rect.width<1 || rect.height<1)issues.push({type:"art",tag:"img",name:parent.dataset.art,
        w:rect.width,h:rect.height,expected:[box.width,box.height],overflow});
    }
    for(const el of scope.querySelectorAll(selectors)){
      if(!shown(el))continue;
      const b=el.getBoundingClientRect();
      const label=Array.from(el.labels??[]).find(l=>l.contains(el)&&shown(l));
      if(b.width<1||b.height<1)continue;
      // A small native checkbox is activated by the enclosing label.
      const target=label && label.offsetWidth>=el.offsetWidth && label.offsetHeight>=el.offsetHeight?label:el;
      const w=target.offsetWidth,h=target.offsetHeight;
      const primary=el.matches("button.primary");
      if(target===label)counters.labels++;
      counters.controls++;
      if(el.matches(":disabled,[aria-disabled=true]"))counters.disabled++;
      if(primary)counters.primary++;
      min.width=Math.min(min.width??w,w); min.height=Math.min(min.height??h,h);
      if(primary)min.primary=Math.min(min.primary??h,h);
      const width=w<44, height=h<(primary?46:44);
      if(width||height) issues.push({type:"target",...describe(el),w,h,primary});
      // A label can fit its bounding box and still strand a single letter.
      // Inspect direct captions without counting an icon or the price below it.
      if(el.matches("button[data-button]")&&h>44){
        const range=document.createRange();
        for(const node of el.childNodes){
          if(node.nodeType!==Node.TEXT_NODE)continue;
          for(const m of node.data.matchAll(/\p{L}{3,}/gu)){
            range.setStart(node,m.index);
            range.setEnd(node,m.index+m[0].length);
            const lines=new Set(Array.from(range.getClientRects(),r=>Math.round(r.top)));
            if(lines.size<2||getComputedStyle(el).hyphens==="auto")continue;
            const record={type:"word",...describe(el),word:m[0],w,h};
            wrappedWords.push(record);
            if(el.matches(".game-row-control > button[data-mechanic=apply]"))issues.push(record);
          }
        }
      }
      if((b.left< -1||b.right>innerWidth+1) && !el.closest("details:not([open]) :not(summary)")) {
        let ancestor=el.parentElement;
        while(ancestor && ancestor!==document.body && !/^(auto|scroll)$/.test(getComputedStyle(ancestor).overflowX))ancestor=ancestor.parentElement;
        if(!ancestor||ancestor===document.body||ancestor.scrollWidth<=ancestor.clientWidth+1)
          issues.push({type:"edge",...describe(el),left:Math.round(b.left),right:Math.round(b.right)});
      }
    }
    for(const el of [scope,...scope.querySelectorAll("[data-mechanic],[data-price],[data-effect],[data-source],[data-economy],[data-fact]")]){
      if(!el.dataset || !shown(el))continue;
      const d=el.dataset;
      if(d.mechanic)marks.add([d.mechanic,d.kind,d.mode].filter(Boolean).join("/"));
      for(const key of ["price","effect","source","economy","fact","damageType"]){
        if(d[key])marks.add(key+"/"+d[key]);
      }
    }
    for(const el of scope.querySelectorAll(".game-row,.mechanic-summary,.mechanic-part,.game-row-price,.sheet-body,.sheet-footer")){
      if(!shown(el)||!el.clientWidth)continue;
      if(el.scrollWidth>el.clientWidth+2)issues.push({type:"clip",...describe(el),w:el.clientWidth,needed:el.scrollWidth});
    }
    return {width:innerWidth,height:innerHeight,font:parseFloat(getComputedStyle(document.documentElement).fontSize),
      depth:dialogs.length,bundle:document.querySelector("script[src*='assets/index-']")?.getAttribute("src"),
      min,...counters,marks:[...marks].sort(),wrappedWords,issues};
  });
  const file=resolve(root,"geometry","samples",name+".json");
  await mkdir(file.slice(0,file.lastIndexOf(sep)),{recursive:true});
  await writeFile(file,JSON.stringify({file:name,sha256:createHash("sha256").update(bytes).digest("hex"),...measured})+"\n");
  return bytes;
}
