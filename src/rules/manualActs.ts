// A card's resolved id includes the variant index. Two cards belonging to
// one feature can spend different resources or belong to different actors.
// Only instructions live here. Keep the actual rule text in the book card.
export interface ActGuidance {
  mode: "manual" | "choice" | "check";
  hint: string;
  otherReaction?: true;
  extra?: string;
  slots?: true;
  showCost?: true;
}

const manual = (hint: string, extra?: string): ActGuidance => ({ mode: "manual", hint, extra });
const check = (hint: string): ActGuidance => ({ mode: "check", hint });
const choice = (hint: string): ActGuidance => ({ mode: "choice", hint });
const minimum = manual("Бросьте вручную и проверьте минимум результата по описанию.");
const hit = manual("Проверьте, чем и по кому попали, прежде чем применить эффект.");
const both = "Отметьте и применение умения, и расход Божественного канала. Верните выбранную ячейку.";
const sorcery = manual("Выберите обычное применение или повтор за единицы чародейства.", "sorcery-points");
const psi = (resource: string) => manual("Выберите обычное применение или повтор за кость псионической энергии.", resource);
const warrior = psi("psi-warrior-psionic-dice");
const conditional = manual("Сначала прибавьте кость к броску. Спишите её только при успехе.");
const enhanced = choice("Кнопка рассчитана на базовый вариант. Для усиления проведите весь расход и бросок вручную.");
const healing = choice("Кнопка тратит и бросает одну кость. Несколько костей спишите и бросьте вручную.");
const rest = check("После короткого отдыха проверьте и при необходимости верните применение вручную.");

export const actGuidance: Readonly<Record<string, ActGuidance | undefined>> = {
  "battle-smith-steel-defender#2": { ...manual("Отметьте реакцию стального защитника. Реакция героя остаётся у него."), otherReaction: true },
  "infusion-homunculus-servant#1": { ...manual("Отметьте реакцию гомункула. Реакция героя остаётся у него."), otherReaction: true },
  "peace-protective-bond#0": { ...manual("Отметьте реакцию у связанного существа, которое принимает урон."), otherReaction: true },
  "ki-fueled-attack#0": choice("Проверьте трату ци. Для атаки выберите безоружный удар или оружие монаха."),
  "focused-aim#0": { ...manual("Выберите число очков ци и спишите их после промаха."), showCost: true },
  "aberrant-mind-revelation-in-flesh#0": { ...manual("Спишите единицы чародейства за все выбранные эффекты."), showCost: true },
  "clockwork-soul-bastion-of-law#0": { ...manual("При создании щита спишите выбранное число единиц. Бросайте кости при получении урона."), showCost: true },
  "moon-combat-wild-shape#1": { ...manual("Выберите ячейку и бросьте кости лечения по её уровню."), slots: true },
  "cleric-harness-divine-power#0": { ...manual(both, "channel-divinity"), slots: true },
  "paladin-harness-divine-power#0": { ...manual(both, "channel-divinity-paladin"), slots: true },
  "mercy-hand-of-ultimate-mercy#0": manual("Проверьте лимит до отдыха отдельно от расхода ци."),
  "soulknife-psionic-power#1": conditional,
  "soulknife-soul-blades#0": conditional,
  "soulknife-psionic-power#2": manual("Первое применение после продолжительного отдыха оставьте без расхода кости."),
  "soulknife-psychic-veil#0": psi("soulknife-psionic-dice"),
  "soulknife-rend-mind#0": manual("Проверьте условие попадания. Выберите обычное применение или повтор за кости по описанию.", "soulknife-psionic-dice"),
  "psi-warrior-psionic-power#2": warrior,
  "psi-warrior-telekinetic-adept#0": warrior,
  "psi-warrior-bulwark-of-force#0": warrior,
  "psi-warrior-telekinetic-master#0": warrior,
  "aberrant-mind-warping-implosion#0": sorcery,
  "clockwork-soul-clockwork-cavalcade#0": sorcery,
  "clockwork-soul-trance-of-order#0": sorcery,
  "scribes-manifest-mind#0": { ...manual("Выберите обычное применение или повтор за ячейку."), slots: true },
  "armorer-armor-model#1": hit,
  "armorer-armor-model#3": hit,
  "astral-self-body-of-the-astral-self#2": hit,
  "feat:tavern-brawler#0": hit,
  "armorer-perfected-armor#1": manual("Дополнительный урон бросайте только при следующем попадании по этой цели."),
  "battle-smith-arcane-jolt#0": manual("Проверьте попадание героя или защитника и выберите урон либо лечение."),
  "path-of-the-beast-infectious-fury#0": manual("Проверьте оружие и спасбросок. При провале выберите атаку реакцией цели или урон."),
  "fey-wanderer-dreadful-strikes#0": manual("Проверьте, получала ли эта цель добавочный урон в текущем ходу."),
  "phantom-wails-from-the-grave#0": manual("Проверьте урон Скрытой атаки. Выберите вторую цель отдельно."),
  "wildfire-cauterizing-flames#0": manual("Выберите лечение или урон огнём и примените результат к вошедшему существу."),
  "alchemist-restorative-reagents#0": minimum,
  "astral-self-body-of-the-astral-self#1": minimum,
  "deft-explorer-tireless#0": minimum,
  "peace-channel-divinity-balm-of-peace#0": minimum,
  "psi-warrior-psionic-power#0": minimum,

  "shadow-magic-strength-of-the-grave#0": manual("Отмечайте расход только после успешного спасброска."),
  "war-magic-power-surge#0": manual("Сверьте остаток всплесков с описанием после каждого отдыха и отмены заклинания."),
  "crown-turn-the-tide#0": check(minimum.hint),
  "undying-defy-death#0": check(minimum.hint),
  "celestial-healing-light#0": healing,
  "dreams-balm-of-the-summer-court#0": healing,
  "long-death-touch-of-the-long-death#0": enhanced,
  "kensei-sharpen-the-blade#0": enhanced,
  "sun-soul-searing-arc-strike#0": enhanced,
  "sun-soul-searing-sunburst#0": enhanced,
  "feat:healer#1": manual("К броску прибавьте максимум Костей Хитов того, кого лечите."),
  "trait:surprise-attack#0": manual("Проверьте попадание и лимит на бой. Сверьте счётчик перед новым боем."),
  "feat:martial-adept#0": check("Проверьте Сл приёма по выбранной характеристике."),
  "feat:second-chance#0": manual("Проверьте возврат применения при броске инициативы и после отдыха."),
  "trait:firbolg-magic#0": rest,
  "feat:fey-teleportation#0": rest,
  "trait:poison-immunity#0": check("Иммунитет к состоянию «отравленный» проверьте с мастером."),
};

export const requiresManual = (id: string) => actGuidance[id]?.mode === "manual";
