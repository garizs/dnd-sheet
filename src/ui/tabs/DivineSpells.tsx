import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import type { SpellDraft } from "../../rules/pendingSpell";
import { channel, divineOptions, supremeHealing, MAP_BOLT, TEMPEST } from "../../rules/divineSpells";
import { GameRow } from "../GameRow";
import { ResourcePrice } from "../Resources";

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
    {opts.card && <GameRow title="Звёздная карта" label="Карта" art="feature:stars-star-map" selected={draft.divine === "card"}
      muted={!left(MAP_BOLT)} detail={left(MAP_BOLT) ? "Карта в руке · I уровень без ячейки" : "До продолжительного отдыха"}
      onTap={() => left(MAP_BOLT) && patch(draft.divine === "card" ? { divine: undefined } : { divine: "card", slot: 1 })}
      price={<ResourcePrice id={MAP_BOLT} c={c} sheet={sheet} />} />}
    {opts.wrath && <GameRow title="Разрушительный гнев" label="Разрушительный гнев" art={"feature:" + TEMPEST}
      detail="Максимум урона вместо броска" muted={!left(channel)} selected={draft.divine === "wrath"}
      onTap={() => left(channel) && patch({ divine: draft.divine === "wrath" ? undefined : "wrath" })}
      price={<ResourcePrice id={channel} c={c} sheet={sheet} />} />}
    {opts.storm && <GameRow title="Гроза" detail="Под открытым небом · ещё 1к10 электричеством"
      selected={!!draft.storm} art="spell:call-lightning" onTap={() => patch({ storm: !draft.storm })} />}
    {supreme && <GameRow title="Высшее исцеление" art="feature:supreme-healing" detail={supreme.text} price={supreme.total}/>}
    {!!opts.selfHealing && <GameRow title="Благословенный целитель" art="feature:blessed-healer"
      detail="При лечении другого существа" price={"Себе +" + opts.selfHealing} />}
  </div>;
}
