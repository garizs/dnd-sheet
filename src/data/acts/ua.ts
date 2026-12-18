import type { ActMap } from "../../rules/acts";

// Unearthed Arcana: Paladin (2016), pp. 2–3. Apply conditional effects at the table.
export const UA: ActMap = {
  "treachery-oath-spells": { economy: "passive", summary: "Заклинания клятвы всегда подготовлены сверх лимита." },
  "treachery-duplicate": {
    economy: "action", cost: { res: "channel-divinity-paladin" }, range: "30 фт", duration: "Концентрация до 1 минуты",
    summary: "Создайте иллюзию. Колдуйте с её позиции. Если цель видит двойника и вы оба в 5 фт от неё, атакуйте с преимуществом.",
  },
  "treachery-poison": {
    economy: "bonus", cost: { res: "channel-divinity-paladin" }, range: "Касание", duration: "1 минута",
    stats: [{ label: "Яд", value: "2к10 + {clevel}" }, { label: "С преимуществом", value: "{20 + clevel}" }],
    summary: "Покройте ядом оружие или боеприпас. Добавьте урон ядом вручную после следующего попадания.",
  },
  "treachery-aura": [
    { economy: "passive", summary: "Атакуйте врукопашную с преимуществом, если союзник цели в пределах 5 фт от неё." },
    { name: "Вероломный удар", economy: "reaction", cost: { res: "treachery-strike" }, range: "5 фт",
      when: "враг в 5 фт промахнулся по вам врукопашную",
      summary: "Перенаправьте атаку с перебросом на существо в 5 фт от врага. При иммунитете к очарованию попытка тратится впустую." },
  ],
  "treachery-escape": {
    economy: "reaction", cost: { res: "treachery-escape" }, when: "сразу после попадания по вам", range: "60 фт",
    summary: "Телепортируйтесь в видимое место. Невидимость до конца вашего следующего хода либо до вашей атаки, нанесения урона или принуждения к спасброску.",
  },
  "treachery-icon": {
    economy: "action", cost: { res: "treachery-icon" }, duration: "1 минута",
    stats: [{ label: "Сл МДР", value: "{8 + prof + mod.cha}" }, { label: "Урон с преимуществом", value: "+{clevel}" }],
    summary: "Станьте невидимым. Когда существо в свой ход наносит вам урон и проваливает спасбросок, управляйте его следующим действием, если дееспособны. Иммунитет к очарованию даёт успех.",
  },
};
