import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CheckboxField, ChoiceField, ColorField, Counter, FieldGroup, FileField, NumericField, RadioField, SearchField, SelectField, TextAreaField, TextField } from "@garizs/dnd-ui/Fields";

const noop = () => {};

describe("sheet field semantics", () => {
  it("links help, refusal and errors without changing the visible name or losing the caller's reference", () => {
    const markup = html(<NumericField id="roll" label="Итог" value="-" onValueChange={noop}
      aria-describedby="formula" error="Нужен итог" help="С модификатором" reason="Завершите атаку" />);
    const names = markup.match(/aria-describedby="([^"]+)"/)?.[1].split(" ") ?? [];
    expect(names[0]).toBe("formula");
    expect(new Set(names).size).toBe(4);
    for (const id of names.slice(1)) expect(markup).toContain('id="'+id+'"');
    expect(markup).toContain('aria-errormessage="'+names[3]+'"');
    expect(markup).toContain('aria-invalid="true"');
    expect(markup).toContain('role="alert"');
    expect(markup).toContain('disabled=""');
    expect(markup).toContain('value="-"');
    expect(markup.split("</label>")[0]).not.toContain("Завершите");
  });

  it("retains the original native element without a redundant label, status or container", () => {
    expect(html(<TextField aria-label="Цель" value="" maxLength={30} onValueChange={noop}/>)).toMatch(/^<input [^>]+\/>$/);
    const notes = html(<TextAreaField aria-label="Запись" defaultValue="Первая&#10;Вторая" onBlur={noop}/>);
    expect(notes).toMatch(/^<textarea [^>]+>/);
    expect(notes).toContain("Первая\nВторая");
  });

  it("keeps the editing mode, numeric bounds and search affordance", () => {
    expect(html(<NumericField type="text" inputMode="text" defaultValue="-1"/>)).toContain('inputMode="text"');
    const n = html(<NumericField type="number" min={0} max={120} defaultValue={0}/>);
    expect(n).toContain('type="number"');
    expect(n).toContain('max="120"');
    expect(n).toContain('value="0"');
    expect(html(<SearchField aria-label="Поиск"/>)).toContain('type="search"');
  });

  it("preserves option groups, disabled choices and selected native values", () => {
    const select = html(<SelectField label="Язык" value="giant" onValueChange={noop}>
      <optgroup label="Языки"><option disabled value="elf">Эльфийский</option>
        <option value="giant">Великаний</option></optgroup>
    </SelectField>);
    expect(select).toContain('<optgroup label="Языки">');
    expect(select).toMatch(/<option [^>]*disabled[^>]*>Эльфийский/);
    expect(select).toMatch(/<option [^>]*selected[^>]*>Великаний/);
  });

  it("distinguishes one and multiple answers, native group state and command descriptions", () => {
    const rendered = html(<FieldGroup legend="Варианты" disabled>
      <RadioField name="a" label="Кость" checked onCheckedChange={noop}/>
      <ChoiceField type="radio" name="a" label="Среднее" checked={false} onChange={noop}/>
      <CheckboxField label="В руках" title="Снять" checked onCheckedChange={noop}/>
      <ChoiceField type="checkbox" label="Вторая рука" checked={false} onCheckedChange={noop}/>
    </FieldGroup>);
    expect(rendered).toMatch(/^<fieldset [^>]*disabled[^>]*><legend>Варианты<\/legend>/);
    expect(rendered.match(/type="radio"/g)).toHaveLength(2);
    expect(rendered.match(/type="checkbox"/g)).toHaveLength(2);
    expect(rendered.match(/\schecked=""/g)).toHaveLength(2);
    expect(rendered).toContain('aria-description="Снять"');
  });

  it("keeps the portrait file input hidden and does not synthesize its value", () => {
    const file = html(<FileField aria-label="Портрет" hidden accept="image/*" onChange={noop}/>);
    expect(file).toContain('type="file"');
    expect(file).toContain('accept="image/*"');
    expect(file).toContain('hidden=""');
    expect(file).not.toContain("value=");
    expect(html(<ColorField value="#f0abcf" onValueChange={noop}/>)).toContain('type="color"');
  });

  it.each([[0,1], [1,0], [2,1]])("protects the counter boundaries at %i", (value, disabled) => {
    const counter = html(<Counter label="Кости" suffix="/2" value={value} max={2} onChange={noop}/>);
    expect(counter.match(/\sdisabled=""/g) ?? []).toHaveLength(disabled);
    expect(counter).toContain('aria-label="Меньше"');
    expect(counter).toContain('aria-label="Больше"');
    expect(counter).toContain('aria-live="polite"');
    expect(counter).toContain("/2");
  });
});
