import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { FeatureTile } from "@garizs/dnd-ui/FeatureTile";

function render(title:string) {
  return renderToStaticMarkup(<FeatureTile title={title} art="" id="expertise" onInfo={()=>{}}/>);
}

it("preserves the complete label and ordinal when a long word can wrap",()=>{
  const name="Компетентность (2-й уровень)";
  const tile=render(name);
  expect(tile).toContain('data-ability="expertise"');
  expect(tile).toContain('class="compact-break"');
  expect(tile).toContain('<span class="level-ordinal">2-й</span>');
  const label=tile.match(/<b>(.*?)<\/b>/)?.[1];
  expect(label?.replace(/<[^>]*>/g,"")).toBe(name);
});

it("keeps the normal spelling and escapes any markup in user-supplied titles",()=>{
  const tile=render("Чутьё <следы> & слух");
  expect(tile).not.toContain("compact-break");
  expect(tile).toContain("<b>Чутьё &lt;следы&gt; &amp; слух</b>");
});
