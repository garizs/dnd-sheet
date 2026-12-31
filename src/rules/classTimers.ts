// The old sheet keeps personal feature clocks in seconds. The table advances them in rounds.
import type { Sheet } from "@garizs/dnd-core/derive";
import { featureTimer, incompatibleGear, intervention, timedFeature, timedSwitches, timerLeft } from "@garizs/dnd-core/featureTimers";
import type { ActiveEffect } from "@garizs/dnd-core/mechanic";
import type { Character } from "./character";
import { stamp } from "./stamp";
import type { FeatureEffect } from "./vitals";

export function classTimers(c: Character, sheet: Sheet): ActiveEffect[] {
  const clocks = new Map(c.vitals?.features?.map(f => [f.id, f.remaining] as const));
  const remaining = timerLeft(intervention, c.resourceEffects?.interventionUntil, c.vitals?.elapsed);
  if (remaining) clocks.set(intervention.key, remaining);
  const switched = timedSwitches.filter(({ key, toggle }) => c.toggles[toggle] && !clocks.has(key));
  if (!clocks.size && !switched.length) return [];
  const owner = { int: sheet.mods.int, features: new Set(sheet.features.map(r => r.feature.id)) };
  return [...clocks.keys(), ...switched.map(s => s.key)].flatMap(key => {
    const rule = featureTimer(key);
    if (!rule || rule.toggle && !c.toggles[rule.toggle] || incompatibleGear(key, sheet.items)) return [];
    const e = timedFeature(key, owner, clocks.get(key));
    return e ? [{ ...e, uid: "timed:" + key, rule: "feature:" + key, from: c.id, on: c.id, since: stamp(c), power: 0 }] : [];
  });
}

/** Remove the bonuses that the table counts itself before deriving any captions. */
export function withoutTimers(c: Character): Character {
  const { features } = c.vitals ?? {};
  if (!features?.some(f => featureTimer(f.id)) && !timedSwitches.some(s => c.toggles[s.toggle])) return c;
  const toggles = { ...c.toggles };
  for (const { toggle } of timedSwitches) delete toggles[toggle];
  return { ...c, toggles, vitals: { ...c.vitals, features: features?.filter(f => !featureTimer(f.id)) } };
}

/** Later snapshots replace earlier clocks, even when none are left. A received effect keeps its own source. */
export function returnedTimers(c: Character, effects: ActiveEffect[], left: (e: ActiveEffect) => number | undefined) {
  const own = new Map(effects.filter(e => e.from === c.id && featureTimer(e.key)).map(e => [e.key, e]));
  // В старом файле эта дата абсолютная. Считаем от часов героя, не от предыдущей даты.
  const clock = own.get(intervention.key), remaining = clock && left(clock);
  if (remaining) (c.resourceEffects ??= {}).interventionUntil = (c.vitals?.elapsed ?? 0) + remaining;
  else if (c.resourceEffects) delete c.resourceEffects.interventionUntil;
  own.delete(intervention.key);
  const features: FeatureEffect[] = [];
  const keep = (id: string, old?: FeatureEffect) => {
    const effect = own.get(id);
    if (!effect) return;
    own.delete(id);
    const remaining = left(effect);
    if (remaining) features.push({ ...old, id, name: old?.name ?? effect.name, remaining });
  };
  for (const f of c.vitals?.features ?? []) {
    if (featureTimer(f.id)) keep(f.id, f);
    else features.push(f);
  }
  for (const id of own.keys()) keep(id);
  for (const { key, toggle } of timedSwitches) {
    if (features.some(f => f.id === key)) c.toggles[toggle] = true;
    else if (c.toggles[toggle]) delete c.toggles[toggle];
  }
  return features;
}
