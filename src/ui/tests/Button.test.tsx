import { createRef } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { expect, it } from "vitest";
import { Button, IconButton, Segmented } from "@garizs/dnd-ui/Button";
import { ApplyButton, ConfirmButtons } from "@garizs/dnd-ui/Mechanics";
import { point } from "../../library/cases";

it("keeps a single focusable native button and preserves explicit form intent", () => {
  const ref = createRef<HTMLButtonElement>();
  const text = html(<Button ref={ref} className="plain-row" aria-controls="book" expanded={false}>Книга</Button>);
  expect(text).toMatch(/^<button .*type="button".*>Книга<\/button>$/);
  expect(text).toContain('class="plain-row"');
  expect(text).toContain('aria-controls="book"');
  expect(text).toContain('aria-expanded="false"');
  expect(text).not.toContain("disabled");
  const submit = html(<Button type="submit" form="gear" name="intent" value="add" variant="primary">Добавить</Button>);
  expect(submit).toContain('type="submit"');
  expect(submit).toContain('form="gear"');
  expect(submit).toContain('name="intent"');
  expect(submit).toContain('value="add"');
});

it("preserves the name, selected state and contextual help on icon-only buttons", () => {
  const text = html(<IconButton label="Очистить поиск" pressed={false} title="Поиск останется открытым">
    <svg aria-hidden="true"/>
  </IconButton>);
  expect(text).toContain('data-button="icon"');
  expect(text).toContain('aria-label="Очистить поиск"');
  expect(text).toContain('aria-description="Поиск останется открытым"');
  expect(text).toContain('aria-pressed="false"');
  expect(html(<IconButton aria-labelledby="remove" pending><svg/></IconButton>)).toContain('aria-labelledby="remove"');
});

it("preserves cost and a visible refusal as separate accessible descriptions", () => {
  const text=html(<ApplyButton aria-label="Отразить" aria-describedby="incoming"
    title="Снижение" reason="Нет реакции" price={point}>Отразить</ApplyButton>);
  expect(text).toContain('data-owner="Монах"');
  expect(text).toContain('data-mechanic="apply"');
  expect(text).toContain('data-button="button"');
  expect(text).toContain('disabled=""');
  const names=text.match(/aria-describedby="([^"]+)"/)?.[1].split(" ") ?? [];
  expect(names).toHaveLength(3);
  expect(names[0]).toBe("incoming");
  expect(names[1]).toMatch(/-price$/);
  expect(names[2]).toMatch(/-reason$/);
  for(const name of names.slice(1)) expect(text).toContain('id="'+name+'"');
  expect(text).toContain('data-fact="reason">Нет реакции</span>');
  expect(text).not.toContain("aria-description=");
});

it("prevents another payment while pending and retains the original label", () => {
  const text = html(<Button pending variant="secondary" onLongPress={()=>{}}>Потратить</Button>);
  expect(text).toContain('aria-busy="true"');
  expect(text).toContain('disabled=""');
  expect(text).toContain('data-pending="true"');
  expect(text).toContain('>Потратить</button>');
});

it("groups mutually exclusive actions as named native buttons with one selection", () => {
  const text=html(<Segmented label="Метод" value={1}
    options={[{value:1,label:"Среднее"},{value:2,label:"Бросок",disabled:true}]} onChange={()=>{}}/>);
  expect(text).toContain('role="group"');
  expect(text).toContain('aria-label="Метод"');
  expect(text.match(/<button /g)).toHaveLength(2);
  expect(text.match(/aria-pressed="true"/g)).toHaveLength(1);
  expect(text.match(/aria-pressed="false"/g)).toHaveLength(1);
  expect(text.match(/disabled=""/g)).toHaveLength(1);
  expect(text.match(/type="button"/g)).toHaveLength(2);
});

it("only submits the confirmation and keeps cancellation available during refusal", () => {
  const text=html(<ConfirmButtons type="submit" reason="Введите название" onCancel={()=>{}}>Добавить</ConfirmButtons>);
  const tags=text.match(/<button [^>]+>/g) ?? [];
  expect(tags).toHaveLength(2);
  expect(tags[0]).toContain('type="button"');
  expect(tags[0]).toContain('data-decision="cancel"');
  expect(tags[0]).not.toContain("disabled");
  expect(tags[1]).toContain('type="submit"');
  expect(tags[1]).toContain('disabled=""');
  const reverse=html(<ConfirmButtons confirmFirst onConfirm={()=>{}} onCancel={()=>{}}>Сохранить</ConfirmButtons>);
  expect(reverse.indexOf("Сохранить")).toBeLessThan(reverse.indexOf("Отмена"));
});
