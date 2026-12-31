import { Button, IconButton } from "@garizs/dnd-ui/Button";
import { SlotChoice } from "@garizs/dnd-ui/Cost";
import { ApplyButton, MechanicCard } from "@garizs/dnd-ui/Mechanics";
import type { SlotView } from "@garizs/dnd-ui/model";
import { RollOutcome } from "@garizs/dnd-ui/Outcomes";
import { Screen } from "@garizs/dnd-ui/Screen";
import { slotPaymentPrice } from "@garizs/dnd-ui/SlotPayment";
import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { useState } from "react";
import { rollView } from "../../../ui/rollView";
import { rolls } from "../../cases";
import { Stage, type PlayExample } from "../stage";

export const group = { order: 0, title: "Бросок и карточка" };

const outcome = (id: string, title: string, about: string): PlayExample => ({ id, title, about, view: () => <Stage>
  <div className="stand-panel" data-scroll="">
    <RollOutcome roll={rollView(rolls[id])} animate={false} landed land={() => {}}/>
  </div>
</Stage> });

// Пять кругов одного запаса и три разных запаса одного круга.
const circles: SlotView[] = [4, 3, 3, 3, 1].map((max, i) => ({ source: "spell", level: i + 1, max, left: i === 3 ? 0 : max - i % 2 }));
const pools: SlotView[] = [{ source: "spell", level: 3, max: 3, left: 2 }, { source: "pact", level: 3, max: 2, left: 1 },
  { source: "spell", level: 3, max: 1, left: 1, created: true }];

function LongCard({ start = false, slots = circles }: { start?: boolean; slots?: readonly SlotView[] }) {
  const [open, show] = useState(start);
  const [index, choose] = useState(slots === circles ? 2 : 1);
  const slot: SlotView | undefined = slots[index], level = slot?.level ?? 3;
  const close = () => show(false);
  return <>
    <Button data-open="card" onClick={() => show(true)}>Открыть карточку</Button>
    <MechanicCard open={open} onClose={close} kind="spell" mode="choose" art="spell:fireball"
      title="Кинжал хранителя подземных библиотек Серебряной крепости" subtitle="Воплощение · III"
      effects={[{ formula: level + 5 + "к6", type: "fire" }]}
      detail={[{ kind: "save", ability: "ЛОВ", dc: 15, full: true }, { kind: "area", text: "Сфера, радиус 20 фт" }, { kind: "range", text: "150 фт" }]}
      footer={<>
        {slots.length > 0 && <div className="slot-options" role="group" aria-label="Ячейка">
          {slots.map((s, i) => <SlotChoice key={i} slot={s} compact={slots === circles} announce="capacity" selected={i === index}
            onSelect={() => choose(i)}/>)}
        </div>}
        <ApplyButton price={slot && slotPaymentPrice(slot)} onClick={close}>Применить</ApplyButton>
      </>}>
      <p>Каждое существо в области совершает спасбросок. При успехе оно получает половину урона.</p>
      <p>Огонь огибает углы и поджигает предметы, которые никто не несёт и не носит.</p>
      <p>Ячейка выше третьего круга добавляет по одной кости за круг. Пустой запас виден и не нажимается.</p>
    </MechanicCard>
  </>;
}

function Page() {
  const [open, show] = useState(true);
  return <Stage>
    <div className="stand-corner"><Button data-open="screen" onClick={() => show(true)}>Открыть окно</Button></div>
    <Screen open={open} label="Окно на весь экран" onClose={() => show(false)} data-testid="screen">
      <div className="stand-page">
        <h2>Окно на весь экран</h2>
        <IconButton label="Закрыть окно" onClick={() => show(false)}><SystemSymbol id="system:x"/></IconButton>
        <p>Карточка открывается поверх. Esc и «Назад» закрывают по одному окну сверху.</p>
        <LongCard/>
      </div>
    </Screen>
  </Stage>;
}

export const examples: PlayExample[] = [
  outcome("advantage", "Преимущество", "Две к20, меньшая зачёркнута."),
  outcome("mixed", "Урон двух типов", "Кости и сумма каждого типа видны отдельно."),
  outcome("doubled", "Критический урон", "Восемь костей в одной панели."),
  { id: "card", title: "Карточка с пятью ячейками", about: "Длинное имя, пять кругов, один пуст. Слева кто и чем платит, справа правило.",
    view: () => <Stage><div className="stand-corner"><LongCard start/></div></Stage> },
  { id: "pools", title: "Карточка с тремя запасами", about: "Обычная ячейка, Договор и созданная: названия запасов видны целиком.",
    view: () => <Stage><div className="stand-corner"><LongCard start slots={pools}/></div></Stage> },
  { id: "plain", title: "Карточка с одной кнопкой", about: "То же длинное имя без выбора ячейки.",
    view: () => <Stage><div className="stand-corner"><LongCard start slots={[]}/></div></Stage> },
  { id: "screen", title: "Окно на весь экран", about: "Окно поверх боя и карточка поверх окна.", view: Page },
];
