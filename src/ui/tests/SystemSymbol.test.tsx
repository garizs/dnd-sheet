import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { symbolText, systemGlyphs, systemIcons, type SystemGlyphId } from "@garizs/dnd-ui/symbols";
import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { Avatar } from "../Avatar";

describe("SystemSymbol", () => {
  it("keeps the no-class portrait fallback separate from the user's image and class badge", () => {
    const draft = { name: "Герой", classes: [], raceId: "human" };
    expect(html(<Avatar c={draft}/>)).toContain('data-system-symbol="system:user-circle"');
    const withPortrait = html(<Avatar c={{...draft, portrait:"data:image/jpeg;base64,AA=="}}/>);
    expect(withPortrait).toContain('alt="Герой"');
    expect(withPortrait).not.toContain("system:user-circle");
    const withClass = html(<Avatar c={{...draft, classes:[{classId:"fighter", level:1, hpRolls:[], subclassId:null}]}}/>);
    expect(withClass).toContain('data-art="badge:fighter"');
    expect(withClass).not.toContain("system:user-circle");
  });

  it("preserves the native SVG library and normalizes size, line and accessibility", () => {
    for (const id of Object.keys(systemIcons) as (keyof typeof systemIcons)[]) {
      const expected = systemIcons[id];
      const markup = html(<SystemSymbol id={id} size={21} stroke={2.3}/>);
      expect(markup, id).toMatch(/^<svg /);
      expect(markup, id).toContain(expected.source === "lucide" ? "lucide-" : "tabler-icon-");
      expect(markup, id).toContain('data-system-symbol="' + id + '"');
      expect(markup, id).toContain('focusable="false"');
      expect(markup, id).toContain('aria-hidden="true"');
      expect(markup, id).toContain('width="21"');
      expect(markup, id).toContain('height="21"');
      expect(markup, id).toContain('stroke-width="2.3"');
      expect(markup, id).toContain('stroke="currentColor"');
      expect(markup, id).not.toMatch(/<img|<use |\shref=|\ssrc=/);
      expect(html(<SystemSymbol id={id}/>), id).toContain('stroke-width="2"');
    }
  });

  it("keeps letters for prose and draws the sign in a button, whatever font the device has", () => {
    for (const id of Object.keys(systemGlyphs) as SystemGlyphId[]) {
      expect(symbolText(id)).toBe(systemGlyphs[id]);
      const markup = html(<SystemSymbol id={id}/>);
      expect(markup).toContain('data-system-symbol="' + id + '"');
      expect(markup).toContain('aria-hidden="true"');
      expect(markup, id).toMatch(/<svg [^>]*class="[^"]*ui-shape/);
      expect(markup, id).not.toContain(">" + symbolText(id) + "<");
    }
  });
});
