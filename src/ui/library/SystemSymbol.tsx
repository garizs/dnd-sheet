import {
  IconAlertTriangle, IconArrowRight, IconArrowUpRight, IconArrowsHorizontal, IconBackpack,
  IconBook, IconCheck, IconChevronDown, IconChevronRight, IconChevronUp, IconClock,
  IconCloudCheck, IconCloudDownload, IconCoffee, IconDeviceDesktop, IconDice5,
  IconDotsVertical, IconDownload, IconFileCheck, IconFocus2, IconHandStop, IconHeart, IconHistory, IconHourglass,
  IconInfoCircle, IconMedal, IconMoon, IconNotes, IconPalette, IconPlus, IconScale,
  IconSearch, IconShield, IconShieldCheck, IconSparkles, IconSun, IconSword, IconSwords,
  IconUser, IconUserCircle, IconWind, IconX,
} from "@tabler/icons-react";
import {
  Languages, Scale, ScrollText, Search, Shield, Swords, Wrench, X,
} from "lucide-react";
import type { systemSymbols, SystemSymbolId } from "./symbolRegistry";
import { resolveSystemSymbol } from "./assets";

export { symbolText, type SystemSymbolId, type SystemGlyphId } from "./symbolRegistry";

// Named imports keep both icon packages tree-shakeable. The registry is exhaustive.
const components = {
  IconAlertTriangle, IconArrowRight, IconArrowUpRight, IconArrowsHorizontal, IconBackpack,
  IconBook, IconCheck, IconChevronDown, IconChevronRight, IconChevronUp, IconClock,
  IconCloudCheck, IconCloudDownload, IconCoffee, IconDeviceDesktop, IconDice5,
  IconDotsVertical, IconDownload, IconFileCheck, IconFocus2, IconHandStop, IconHeart, IconHistory, IconHourglass,
  IconInfoCircle, IconMedal, IconMoon, IconNotes, IconPalette, IconPlus, IconScale,
  IconSearch, IconShield, IconShieldCheck, IconSparkles, IconSun, IconSword, IconSwords,
  IconUser, IconUserCircle, IconWind, IconX, Languages, Scale, ScrollText, Search,
  Shield, Swords, Wrench, X,
} satisfies Record<(typeof systemSymbols)[keyof typeof systemSymbols]["component"], unknown>;

type SymbolProps = { id: SystemSymbolId; size?: number; stroke?: number };

/** Decorative. The containing control supplies its own accessible name, pressed
 * state and inherited colour. A textual marker inherits font size as well. */
export function SystemSymbol({ id, size, stroke }: SymbolProps) {
  const entry = resolveSystemSymbol(id);
  if (!entry) return null;
  if (entry.kind === "glyph") {
    return <span aria-hidden="true" data-system-symbol={id} style={size ? {fontSize:size} : undefined}>
      {entry.source.symbol}
    </span>;
  }
  const source = entry.source;
  if (source.source === "lucide-react") {
    const Icon = components[source.component];
    return <Icon data-system-symbol={id} aria-hidden="true" focusable="false" size={size} strokeWidth={stroke}/>;
  }
  const Icon = components[source.component];
  return <Icon data-system-symbol={id} aria-hidden="true" focusable="false" size={size} stroke={stroke}/>;
}
