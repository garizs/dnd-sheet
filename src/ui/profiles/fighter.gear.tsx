import { CheckboxField } from "@garizs/dnd-ui/Fields";
import type { Character } from "../../rules/character";
import { useStore } from "../../state/store";
import { fighter, warrior } from "../../rules/profiles/warrior";
import { MechanicRow, MechanicSummary } from "@garizs/dnd-ui/Mechanics";
import type { GearProfile } from "../gearProfiles";
const runeOf = (c: Character, uid: string) => Object.keys(c.profiles?.warrior?.runes ?? {}).find(id => c.profiles?.warrior?.runes?.[id] === uid);

function change(c: Character, label: string, apply: (x: Character) => void) {
  const st = useStore.getState();
  if (st.currentId !== c.id || st.chars[c.id] !== c) return;
  return st.update(c.id, apply, label);
}

export default {
  classId: "fighter",
  Item({ c, sheet, item }) {
    const arch = fighter(c)?.subclassId;
    if (arch === "eldritch-knight" && sheet.items.some(i => i.base?.weapon && i.item.uid === item.uid)) {
      const held = c.profiles?.warrior?.bonds?.filter(uid => c.inventory.some(i => i.uid === uid)) ?? [];
      const selected = held.includes(item.uid);
      if (!selected && held.length >= 2) return <MechanicSummary reason="Связано два оружия. Сначала разорвите одну связь." />;
      return <CheckboxField labelClassName="row" label="Связь с оружием · ритуал 1 час" checked={selected} onCheckedChange={v => {
        change(c, "Связь с оружием", x => {
          warrior(x).bonds = v ? [...held, item.uid] : held.filter(uid => uid !== item.uid);
        });
      }}/>;
    }
    if (arch !== "rune-knight") return null;
    const base = sheet.items.find(i => i.item.uid === item.uid)?.base;
    if (!base?.weapon && !base?.armor && !item.magicId) return null;
    const known = sheet.features.filter(f => f.feature.id.startsWith("rune-") && !f.feature.id.startsWith("rune-knight-"));
    const current = runeOf(c, item.uid);
    return <div className="aa-form">
      <b>Резчик рун · после долгого отдыха</b>
      <p>Одна руна на предмет. Смена места не возвращает потраченные пробуждения.</p>
      <div className="game-group">{known.map(({ feature }) => {
        const prev = c.inventory.find(i => i.uid === c.profiles?.warrior?.runes?.[feature.id]);
        const selected = current === feature.id;
        return <MechanicRow kind="choice" key={feature.id} art={"feature:" + feature.id} title={feature.name}
          detail={selected ? (feature.id === "rune-fire" ? "С вами · двойное мастерство с инструментами" : "С вами") :
            prev ? "Перенести на этот предмет" : "Нанести"} selected={selected}
          onTap={() => change(c, "Резчик рун", x => {
            const runes = warrior(x).runes ??= {};
            if (current) delete runes[current];
            if (!selected) runes[feature.id] = item.uid;
          })} />;
      })}</div>
      {!known.length && <small>Выберите известные руны при развитии героя.</small>}
    </div>;
  },
} satisfies GearProfile;
