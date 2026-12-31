import { stockPrice, resourceArt } from "../rules/resourceView";
import { Button } from "@garizs/dnd-ui/Button";
import { useState } from "react";
import { acidSplash } from "@garizs/dnd-core/skills/spells/level0";
import { catalogFor } from "../data/personal";
import type { Character } from "../rules/character";
import type { Feature } from "../rules/types";
import type { Sheet } from "../rules/derive";
import { growthMagic, growthNumbers, growthResources, type GrowthRow } from "../rules/levelUpPreview";
import { RulesText } from "./common";
import { itemArt } from "@garizs/dnd-ui/drawings";
import { Facts, MechanicCard, MechanicRow, type Fact, type FactList } from "@garizs/dnd-ui/Mechanics";
import { SlotPrice } from "@garizs/dnd-ui/Cost";
import { catalogChoiceName } from "./FeatureChoices";

interface Props {
  original: Character;
  c: Character;
  before: Sheet;
  sheet: Sheet;
}

function changedValue(r:GrowthRow,which:"before"|"after",context:Props):Fact {
  const value = which === "before" ? r.from : r.to;
  if (r.die) return {kind:"die",die:r.die[which]};
  if (r.stock) {
    const resource = r.stock[which];
    const c = which === "before" ? context.original : context.c;
    const sheet = which === "before" ? context.before : context.sheet;
    return resource ? {kind:"price",price:stockPrice({compact:true,id:resource.id,c,sheet,
      left:resource.max-resource.used,max:resource.max,unlimited:resource.unlimited})} : value;
  }
  const bonus = r.attack?.[which];
  if (bonus!=null) return {kind:"attack",bonus};
  if (r.damage) return {kind:"effects",parts:[{formula:value,type:r.damage[which],kind:"damage"}]};
  return value;
}

export function growthFacts(r:GrowthRow,context:Props):FactList {
  return [changedValue(r,"before",context)," → ",changedValue(r,"after",context)];
}

export function GrowthRows(context: Props & {
  group: "numbers" | "resources" | "preview"; onEdit?: () => void;
}) {
  const { c, before, sheet, group, onEdit } = context;
  const [detail, setDetail] = useState<GrowthRow>();
  const values = growthNumbers(c, before, sheet);
  const magic = growthMagic(c, before, sheet);
  const rows = group === "preview"
    ? [...magic, ...growthResources(before, sheet), ...values.filter(v => v.label === "Лимит подготовки" || v.label === "Атак за действие")]
    : group === "numbers" ? [...values, ...magic] : growthResources(before, sheet);
  if (!rows.length) return null;
  const art = (r:GrowthRow) => {
    if (r.feature) return "feature:"+r.feature;
    if (r.caster && catalogFor(c).classes[r.caster]) return "badge:"+r.caster;
    if (r.resource) return resourceArt(r.resource,c,sheet);
    if (r.slot) return resourceArt(r.slot.after.source==="pact" ? "pact" : "slot:"+r.slot.after.level);
    const uid = r.attack?.uid ?? r.damage?.uid;
    const item = uid && c.inventory.find(i=>i.uid===uid);
    return item ? itemArt(item) : uid==="unarmed" ? "feature:unarmed-strike" : "";
  };
  const kind = (r:GrowthRow) => r.resource || r.slot ? "resource" : r.caster ? "class"
    : r.feature ? "feature" : r.attack || r.damage ? "weapon" : "stat";
  return <div className="growth-numbers">
    {rows.map((r,i)=><MechanicRow key={i} kind={kind(r)} title={r.label} className="growth-change"
      onTap={()=>setDetail(r)} label={[r.label,r.from+" → "+r.to,r.caster && r.detail].filter(Boolean).join(" · ")} art={art(r)} size={r.slot ? 24 : 36}
      detail={growthFacts(r,context)} meta={(group!=="preview" || !!r.caster) && r.detail}/>)}
    {detail && <MechanicCard kind={kind(detail)} mode="read" open title={detail.label} art={art(detail)} onClose={() => setDetail(undefined)}
      footer={onEdit && <Button variant="secondary" onClick={onEdit}>Изменить выбор</Button>}>
      {(["before","after"] as const).map(which=><div key={which} className="growth-amount">
        <span>{which==="before" ? "Сейчас" : "После повышения"}</span>
        {detail.slot?.[which] ? <SlotPrice slot={detail.slot[which]} mode="stock"/>
          : <Facts items={changedValue(detail,which,context)}/>}
      </div>)}
      {detail.detail && <p>{detail.detail}</p>}
      {!!detail.slot?.created && <p>Временный запас отдельно · <SlotPrice mode="stock"
        slot={{source:"spell",level:detail.slot.after.level,created:true,max:detail.slot.created,left:detail.slot.created}}/></p>}
      {detail.resource === "bardic-inspiration" && <p>Кость вдохновения меняется и для приёмов вашей коллегии. Передача кости и использование приёмов расходуют общий запас.</p>}
      {detail.slot?.after.source==="pact" && <p>Круг ячеек договора зависит только от уровня колдуна. Обычные ячейки учитываются отдельно.</p>}
      {detail.slot?.after.source==="spell" && <p>Круг для изучения определяется уровнем отдельного класса. Старшей ячейкой можно усилить доступное заклинание.</p>}
    </MechanicCard>}
  </div>;
}

function PotentExample({level,c}:{level:number;c:Character}) {
  const part = catalogFor(c).spells[acidSplash.id]?.dmg?.[0];
  const formula = Object.entries(part?.char ?? {}).filter(([at]) => +at <= level).at(-1)?.[1];
  if (!formula || !part?.type) return null;
  const roll = 9;
  return <p>Пример для {level}-го уровня. «Брызги кислоты» нанесли {roll} на <Facts items={{kind:"effects",parts:[{type:part.type,formula}]}}/>.
    При успешном спасброске Ловкости цель получает {Math.floor(roll/2)}. Промах «Огненного снаряда» даёт 0.</p>;
}

export function GrowthFeature({ c, f, onEdit, lost, embedded }: { c: Character; f: Feature; embedded?: boolean; onEdit?: () => void; lost?: boolean }) {
  const [open, setOpen] = useState(false);
  const catalog = catalogFor(c);
  const art = "feature:" + f.id;
  const picks = c.choices[f.id]?.map(id => catalogChoiceName(catalog, id));
  const summary = f.id === "potent-cantrip"
    ? "Цель прошла спасбросок от заговора → половина урона без дополнительных эффектов."
    : picks?.length ? picks.join(", ") : undefined;
  const missing = f.id === "potent-cantrip" && !c.spells.some(s => {
    const spell = catalog.spells[s.id];
    return spell?.level === 0 && spell.dmg && spell.save;
  });
  return <div data-feature={embedded ? undefined : f.id}>
    <MechanicRow kind="feature" art={art} title={f.name} detail={lost ? "Заменено выбранным вариантом. При отмене вернётся." : summary}
      meta={missing ? "Среди ваших заговоров пока нет подходящего." : undefined}
      onTap={() => setOpen(true)} onInfo={() => setOpen(true)}
      control={onEdit && <Button variant="ghost" className="small" onClick={onEdit}>Изменить</Button>} />
    {open && <MechanicCard kind="feature" mode="read" open onClose={() => setOpen(false)} art={art} title={f.name}
      source={catalog.classes[f.class]?.name + " · " + f.level + " ур."}>
      {f.id === "potent-cantrip" && <PotentExample c={c} level={f.level}/>}
      <RulesText paras={f.desc} />
    </MechanicCard>}
  </div>;
}
