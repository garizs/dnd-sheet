import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import type { SpellDraft } from "../../rules/pendingSpell";
import { channel, divineOptions, supremeHealing, MAP_BOLT, TEMPEST } from "../../rules/divineSpells";
import { MechanicRow } from "../library/Mechanics";

interface Props {
  c: Character;
  sheet: Sheet;
  draft: SpellDraft;
  patch: (next: Partial<SpellDraft>) => void;
}

export function DivineChoices({ c, sheet, draft, patch }: Props) {
  const opts = divineOptions(c, sheet, draft);
  const supreme = supremeHealing(c, sheet, draft);
  if (!supreme && !opts.card && !opts.wrath && !opts.selfHealing && !opts.storm) return null;
  const left = (id: string) => sheet.resources.some(r => r.id === id && r.max > r.used);
  return <div className="game-group">
    {opts.card && <MechanicRow kind="choice" title="Звёздная карта" label="Карта" art="feature:stars-star-map" selected={draft.divine === "card"}
      disabled={!left(MAP_BOLT)} reason={!left(MAP_BOLT) ? "До продолжительного отдыха" : null} detail="Карта в руке · I уровень без ячейки"
      onTap={() => left(MAP_BOLT) && patch(draft.divine === "card" ? { divine: undefined } : { divine: "card", slot: 1 })}
      price={{kind:"resource",id:MAP_BOLT,c,sheet}} />}
    {opts.wrath && <MechanicRow kind="choice" title="Разрушительный гнев" label="Разрушительный гнев" art={"feature:" + TEMPEST}
      detail="Максимум урона вместо броска" reason={!left(channel) ? "Канал восстановится после короткого отдыха" : null} disabled={!left(channel)} selected={draft.divine === "wrath"}
      onTap={() => left(channel) && patch({ divine: draft.divine === "wrath" ? undefined : "wrath" })}
      price={{kind:"resource",id:channel,c,sheet}} />}
    {opts.storm && <MechanicRow kind="choice" title="Гроза" detail="Под открытым небом" effects={[{formula:"1к10",type:"lightning",label:"Дополнительно"}]}
      selected={!!draft.storm} art="spell:call-lightning" onTap={() => patch({ storm: !draft.storm })} />}
    {supreme && <MechanicRow kind="feature" title="Высшее исцеление" art="feature:supreme-healing" detail={supreme.text} effects={[{kind:"heal",formula:String(supreme.total)}]}/>}
    {!!opts.selfHealing && <MechanicRow kind="feature" title="Благословенный целитель" art="feature:blessed-healer"
      detail="При лечении другого существа" effects={[{kind:"heal",formula:String(opts.selfHealing),label:"Себе"}]} />}
  </div>;
}
