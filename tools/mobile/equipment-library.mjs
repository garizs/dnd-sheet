import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { phones } from "./viewports.mjs";

// Probe the actual game sheet after rendering. Only the top open layer and
// controls within its viewport belong to this screenshot.
export async function captureLibrary(page) {
  return page.evaluate(() => {
    const dialog = [...document.querySelectorAll("dialog[open]")].at(-1);
    const scope = dialog ?? document;
    const elements = selector => [...scope.querySelectorAll(selector)].filter(el => {
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height || !el.checkVisibility()) return false;
      const x = Math.min(innerWidth - 1, Math.max(0, (box.left + box.right) / 2));
      const y = Math.min(innerHeight - 1, Math.max(0, (box.top + box.bottom) / 2));
      return el.contains(document.elementFromPoint(x, y));
    });
    const values = (selector, key) => [...new Set(elements(selector).map(el => el.dataset[key]).filter(Boolean))];
    const rows = elements("[data-mechanic=row]");
    const apply = elements("[data-mechanic=apply]");
    const visibleEffects = elements("[data-formula]");
    return {
      entry: document.querySelector("script[type=module][src]")?.getAttribute("src"),
      card: dialog?.dataset.mechanic === "card" ? {kind:dialog.dataset.kind,mode:dialog.dataset.mode} : null,
      rows: [...new Set(rows.map(el => el.dataset.kind))],
      facts: values("[data-fact]", "fact"),
      prices: values("[data-mechanic=price]", "price"),
      effects: visibleEffects.map(el => {
        const {formula,damageType,effect,times,conditional,total} = el.dataset;
        return {mode:el.closest("[data-mechanic=effects]")?.dataset.mode,formula,effect,damageType,times,conditional,total};
      }),
      states: [
        rows.some(el=>el.dataset.muted) && "muted",
        rows.some(el=>el.querySelector("[aria-pressed=true]")) && "selected",
        rows.some(el=>el.querySelector("button:disabled")) && "disabled",
        rows.some(el=>el.querySelector(".game-row-info")) && "info",
        rows.some(el=>el.querySelector(".game-row-control")) && "control",
        apply.length && "apply",
        apply.some(el=>el.disabled) && "apply-disabled",
        apply.some(el=>el.getAttribute("aria-busy")==="true") && "pending",
      ].filter(Boolean),
    };
  });
}

// Never mix development runs with production proof. Batch is supplied to each
// replay and the ledger after the shared preview is deployed.
export async function indexLibrary(dest, ledger, batch, engine="Chromium") {
  if (!batch) return;
  const rows = ledger.filter(row=>row.status!=="неприменимо");
  const files = [...new Set(rows.map(row=>row.evidence[0]))];
  const summary = {batch, engine, textScale:1, viewports:[], ids:[], entries:[], examples:{}, scenarios:[]};
  const measured = new Set();
  const seen = new Set();
  for (const file of files) {
    const record = JSON.parse(await readFile(resolve(dest,file.replace(/^equipment\//,"")),"utf8"));
    if (record.batch !== batch || record.status !== "passed" || (record.engine??"Chromium")!==engine) continue;
    const shots = record.shots.filter(s=>s.library);
    if (!shots.length || shots.length !== record.shots.length) continue;
    const scenario = {ids:record.ids,title:record.title,log:file,shots:[]};
    summary.ids.push(...record.ids);
    for (const {file:name,size,library} of shots) {
      const path=file.slice(0,file.lastIndexOf("/")+1)+name;
      const {entry,card,rows,facts,prices,effects,states} = library;
      seen.add(entry);
      const markers = [
        ...(card ? ["card:"+card.kind+":"+card.mode] : []),
        ...rows.map(k=>"row:"+k), ...facts.map(k=>"fact:"+k), ...prices.map(k=>"price:"+k),
        ...effects.map(e=>"effect:"+e.mode+":"+e.effect),
        ...states.map(k=>"state:"+k),
      ];
      for(const key of markers) summary.examples[key] ??= path;
      if(!phones.some(p=>p.width===size.width&&p.height===size.height)||size.font!=="16px"||size.visual?.scale!==1)
        throw new Error("Размер или масштаб экрана вне профиля телефона · "+path);
      measured.add(size.width);
      scenario.shots.push({path, viewport:[size.width,size.height], visual:size.visual, markers:[...new Set(markers)]});
    }
    summary.scenarios.push(scenario);
  }
  summary.entries = [...seen];
  summary.missing = rows.filter(row=>!summary.ids.includes(row.id)).map(row=>row.id);
  summary.viewports=phones.filter(p=>measured.has(p.width));
  summary.complete = !summary.missing.length && rows.length>0 && rows.every(row=>row.status==="подтверждено")
    &&seen.size===1 && !!summary.entries[0]&&summary.viewports.length===phones.length;
  await writeFile(resolve(dest,"library.json"),JSON.stringify(summary,null,2));
  console.log("Библиотека",summary.ids.length,"из",rows.length,summary.entries);
  if (!summary.complete) process.exitCode = 1;
}
