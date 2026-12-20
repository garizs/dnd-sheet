import { useState } from "react";
import { catalogFor } from "../data/personal";
import type { Character } from "../rules/character";
import type { Feature } from "../rules/types";
import type { Sheet } from "../rules/derive";
import { growthMagic, growthNumbers, growthResources, type GrowthRow } from "../rules/levelUpPreview";
import { Sheet as Modal, RulesText } from "./common";
import { Art } from "./Art";
import { GameRow } from "./GameRow";
import { resourceArt } from "./Resources";
import { catalogChoiceName } from "./FeatureChoices";

interface Props {
  c: Character;
  before: Sheet;
  sheet: Sheet;
}

export function GrowthRows({ c, before, sheet, group, onEdit }: Props & {
  group: "numbers" | "resources" | "preview"; onEdit?: () => void;
}) {
  const [detail, setDetail] = useState<GrowthRow>();
  const values = growthNumbers(c, before, sheet);
  const magic = growthMagic(c, before, sheet);
  const rows = group === "preview"
    ? [...magic, ...growthResources(before, sheet), ...values.filter(v => v.label === "Лимит подготовки" || v.label === "Атак за действие")]
    : group === "numbers" ? [...values, ...magic] : growthResources(before, sheet);
  if (!rows.length) return null;
  const art = (r: GrowthRow) => r.resource ? resourceArt(r.resource, c, sheet)
    : r.label.startsWith("Ячейки ") ? resourceArt("slot:1")
      : r.label === "Договор" ? resourceArt("pact") : undefined;
  return <div className="growth-numbers">
    {rows.map((r, i) => <button key={i} type="button" className="growth-change" onClick={() => setDetail(r)}>
      {art(r) && <Art size={r.resource ? 36 : 18} art={art(r)!} />}
      <span>
        <span className="growth-amount"><span>{r.label}</span><b>{r.from} → {r.to}</b></span>
        {r.detail && group !== "preview" && <small>{r.detail}</small>}
      </span>
    </button>)}
    {detail && <Modal open title={detail.label} art={art(detail)} onClose={() => setDetail(undefined)}
      footer={onEdit && <button className="secondary" onClick={onEdit}>Изменить выбор</button>}>
      <div className="growth-amount"><span>Сейчас</span><b>{detail.from}</b></div>
      <div className="growth-amount"><span>После повышения</span><b>{detail.to}</b></div>
      {detail.detail && <p>{detail.detail}</p>}
      {detail.resource === "bardic-inspiration" && <p>Кость вдохновения меняется и для приёмов вашей коллегии. Передача кости и использование приёмов расходуют общий запас.</p>}
      {detail.label === "Договор" && <p>Круг ячеек договора зависит только от уровня колдуна. Обычные ячейки учитываются отдельно.</p>}
      {detail.label.startsWith("Ячейки ") && <p>Круг для изучения определяется уровнем отдельного класса. Старшей ячейкой можно усилить доступное заклинание.</p>}
    </Modal>}
  </div>;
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
    <GameRow art={art} title={f.name} detail={lost ? "Заменено выбранным вариантом. При отмене вернётся." : summary}
      meta={missing ? "Среди ваших заговоров пока нет подходящего." : undefined}
      onTap={() => setOpen(true)} onInfo={() => setOpen(true)}
      control={onEdit && <button className="ghost small" onClick={onEdit}>Изменить</button>} />
    {open && <Modal open onClose={() => setOpen(false)} art={art} title={f.name}
      subtitle={catalog.classes[f.class]?.name + " · " + f.level + " ур."}>
      {f.id === "potent-cantrip" && <p>«Брызги кислоты» нанесли 9 на 2к6. При успешном спасброске Ловкости цель получает 4. Промах «Огненного снаряда» даёт 0.</p>}
      <RulesText paras={f.desc} />
    </Modal>}
  </div>;
}
