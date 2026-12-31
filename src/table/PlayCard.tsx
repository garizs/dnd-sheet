import type { ReactNode } from "react";
import { sheetBook } from "../rules/sheetBook";
import { RulesText } from "../ui/common";
import { Button } from "@garizs/dnd-ui/Button";
import { CalcParts } from "@garizs/dnd-ui/Dice";
import { Facts, MechanicCard } from "@garizs/dnd-ui/Mechanics";
import type { Fact } from "@garizs/dnd-ui/model";
import { conditionById } from "../data/catalog";
import { catalogFor } from "../data/personal";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import { concentrationName } from "../rules/vitals";
import { ItemInfo } from "../ui/tabs/ItemInfo";
import { SpellRead } from "../ui/tabs/SpellCard";
export type PlayInfo = { spell: string; classId: string } | { act: string } | { use: string } |
  { weapon: string } | { item: string } | { hero: true };

interface Props {
  c: Character; sheet: Sheet; info: PlayInfo; onClose(): void;
  /** Present when the action can stand in the corner. */
  onMain?(): void;
  children?: ReactNode;
  /** Why the spell cannot be cast, when the host knows it. The card says it once, over the rules. */
  reason?: string | null;
}

/** What a held action or the portrait opens. The cards are those of the sheet and only read. */
export function PlayCard({ c, sheet, info, onClose, onMain, children, reason }: Props) {
  const footer = <>
    <Button variant="secondary" onClick={onClose}>Закрыть</Button>
    {onMain && <Button variant="primary" data-part="make-main" onClick={onMain}>Сделать главным</Button>}
  </>;
  // These two cards have no place of their own for the additions of the host.
  const added = children ? <>{children}{footer}</> : footer;
  if ("spell" in info) return <SpellRead c={c} id={info.spell} classId={info.classId} unavailableReason={reason} onClose={onClose} footer={added}/>;
  if ("item" in info) return <ItemInfo c={c} sheet={sheet} uid={info.item} battle onClose={onClose} footer={added}/>;
  if ("hero" in info) return <HeroCard {...{ c, sheet, onClose, footer }}>{children}</HeroCard>;
  if ("weapon" in info && c.inventory.some(item => item.uid === info.weapon))
    return <ItemInfo c={c} sheet={sheet} uid={info.weapon} battle onClose={onClose} footer={added}/>;
  const catalog = catalogFor(c), book = sheetBook();
  const code = "weapon" in info ? info.weapon : "act" in info ? info.act : info.use;
  const id = code.replace(/^(?:skill|feature|weapon):/, "").replace(/^(?:trait|feat):/, "").split("#")[0];
  const record = book.action("skill:" + id) ?? book.action(code);
  const text = catalog.features[id] ?? catalog.feats[id] ?? catalog.traits[id];
  const arm = "weapon" in info ? catalog.equipment[id] : undefined;
  const title = text?.name ?? arm?.name ?? record?.name ?? book.get("weapon:" + id)?.name;
  const part = record && "parts" in record ? record.parts ?? [] : [];
  const source = record && "source" in record ? record.source : undefined;
  const prefix = catalog.feats[id] ? "feat:" : catalog.traits[id] ? "trait:" : "";
  return <MechanicCard open kind={"weapon" in info ? "weapon" : "feature"} mode="read"
    title={title ?? ("weapon" in info ? "Атака" : "Умение")} footer={added}
    art={"weapon" in info ? "item:" + id : "feature:" + prefix + id}
    subtitle={source && source.book.id.toUpperCase() + " · с. " + source.page} onClose={onClose}>
    {text ? <RulesText paras={text.desc}/> : part.map((p, i) =>
      <p key={i}>{[p.name, p.how.kind === "how" && p.how.name].filter(Boolean).join(" · ")}</p>)}
  </MechanicCard>;
}

type Shell = Pick<Props, "c" | "sheet" | "onClose" | "children"> & { footer: ReactNode };

function HeroCard({ c, sheet, onClose, footer, children }: Shell) {
  const { classes } = catalogFor(c), first = c.classes[0], { current, temp } = c.hp;
  const states: Fact[] = c.conditions.map(id => ({ kind: "condition", id, text: conditionById[id]?.name ?? id }));
  if (c.exhaustion) states.push({ kind: "condition", id: "exhaustion", text: `${conditionById.exhaustion?.name ?? "Истощение"} ${c.exhaustion}` });
  if (c.concentration) states.push({ kind: "concentration", text: concentrationName(c) });
  return <MechanicCard open kind="character" mode="read" title={c.name.trim() || "Без имени"} art={first && "badge:" + (first.subclassId || first.classId)}
    subtitle={c.classes.map(e => `${classes[e.classId]?.name ?? e.classId} ${e.level}`).join(" / ")} onClose={onClose} footer={footer}
    detail={[`Хиты ${Math.min(current, sheet.hpMax.value)}/${sheet.hpMax.value}`, temp > 0 && `Временные ${temp}`,
      { kind: "armor", text: `КД ${sheet.ac.value}` }, { kind: "speed", text: `${sheet.speed.value} фт` }]}>
    <Facts items={states}/>
    <h3 style={states.length ? { marginTop: 12 } : undefined}>Класс доспеха</h3>
    <CalcParts calc={sheet.ac} layout="paragraphs"/>
    {sheet.acNote && <p>{sheet.acNote}</p>}
    {children}
  </MechanicCard>;
}
