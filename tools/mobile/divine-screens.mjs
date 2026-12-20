// Derive the ledger from every captured frame, including in-flow phone changes.
import { phone, phones } from "./viewports.mjs";

export function observedScreens(logs) {
  const widths=new Set();
  for(const log of logs) {
    const sizes=new Set();
    for(const observation of log.observations) {
      const {width,height}=observation.viewport??{};
      if(phone(width).height!==height)throw Error(log.id+" · "+observation.name+" · неверная высота");
      widths.add(width);
      sizes.add(width);
    }
    if(log.id==="small" && sizes.size!==phones.length)throw Error("Не все портретные размеры проверены");
  }
  return phones.filter(v=>widths.has(v.width)).map(v=>v.width+"×"+v.height).join(", ");
}
