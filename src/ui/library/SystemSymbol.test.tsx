import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SystemSymbol, symbolText, type SystemGlyphId } from "./SystemSymbol";
import { systemGlyphs, systemSymbols } from "./symbolRegistry";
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
    for (const id of Object.keys(systemSymbols) as (keyof typeof systemSymbols)[]) {
      const expected = systemSymbols[id];
      const markup = html(<SystemSymbol id={id} size={21} stroke={2.3}/>);
      expect(markup, id).toMatch(/^<svg /);
      expect(markup, id).toContain(expected.source === "lucide-react" ? "lucide-" : "tabler-icon-");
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

  it("uses the same mark in string-only names and in decorative button content", () => {
    for (const id of Object.keys(systemGlyphs) as SystemGlyphId[]) {
      expect(symbolText(id)).toBe(systemGlyphs[id].symbol);
      const markup = html(<SystemSymbol id={id}/>);
      expect(markup).toContain('data-system-symbol="' + id + '"');
      expect(markup).toContain('aria-hidden="true"');
      expect(markup).toContain(">" + symbolText(id) + "</span>");
    }
  });
});
