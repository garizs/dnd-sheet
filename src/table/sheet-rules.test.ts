import { describe, expect, it, vi } from "vitest";
import { rollCommand, heroProfile, profileMovement, sameBuild, effectiveSpeed, colors } from "@garizs/dnd-vtt-client/protocol";
import { blankCharacter, type Character } from "../rules/character";
import { heroProfile as deriveProfile } from "./profile";

describe("sheet → table", () => {
  const send = (c: Character) => heroProfile.parse(deriveProfile(c, undefined, true));
  const role = (classId: string, level: number) => ({ classId, level, hpRolls: [], subclassId: null });

  it('Отделяет свойства вещи от её зачарования, PHB RU с. 85, DMG с. 170', () => {
    const c = blankCharacter();
    c.classes = [role('paladin', 11)];
    const extraDamage = Array.from({ length: 5 }, () => ({ dice: '1d4', type: 'cold' as const }));
    c.inventory.push({ uid: 'blade', baseId: 'longsword', magicId: 'flame-tongue', custom: null, qty: 1,
      equipped: true, attuned: true, stats: { extraDamage } });
    c.used['gear:fire:blade'] = 1;
    const p = send(c);
    const weapon = p.attacks.find(a => a.id === 'blade')!;
    expect(weapon.extraDamage).toEqual([...extraDamage, { dice: '2d6', type: 'fire' }]);
    for (const i of [0, 5]) {
      const changed = structuredClone(p);
      changed.attacks.find(a => a.id === 'blade')!.extraDamage![i]!.dice = '2d10';
      expect(heroProfile.safeParse(changed).success).toBe(false);
    }
    p.inventory!.find(i => i.uid === 'blade')!.attuned = false;
    expect(heroProfile.safeParse(p).success).toBe(false);
  });

  it('accepts mechanical overrides and own names but no notes from an actual sheet (PHB 2014 pp. 78, 149)', () => {
    const c = blankCharacter();
    c.classes = [role('monk', 5)];
    c.inventory.push({ uid: 'knife', baseId: 'dagger', magicId: null, custom: null, qty: 1,
      equipped: true, attuned: false, notes: 'private note', stats: { name: 'Психический кинжал', effect: 'Шепчет по ночам',
        magical: true, extraDamage: [{ dice: '3d6', type: 'psychic' }] } });
    const p = send(c);
    const dagger = p.attacks.find(a => a.id === 'knife')!;
    expect(dagger).toMatchObject({ name: 'Психический кинжал', damageType: 'piercing', magical: true, extraDamage: [{ dice: '3d6', type: 'psychic' }] });
    expect(dagger.damage).toMatch(/^1к6/);
    expect(JSON.stringify(p)).not.toContain('private');
    // The owner's words lie apart from what the rules read.
    expect(p.inventory?.find(i => i.uid === 'knife')).toMatchObject({ own: { name: 'Психический кинжал', effect: 'Шепчет по ночам' },
      stats: { magical: true, extraDamage: [{ dice: '3d6', type: 'psychic' }] } });
    const modified = structuredClone(p);
    delete modified.attacks.find(a => a.id === 'knife')!.extraDamage;
    expect(sameBuild(p, modified)).toBe(false);
    for (const extraDamage of [[{ dice: '100d100', type: 'fire' }], [{ dice: '2d6', type: 'unknown' }],
      Array(6).fill({ dice: '1d4', type: 'cold' })]) {
      expect(heroProfile.safeParse({ ...p, attacks: [{ ...dagger, extraDamage }] }).success).toBe(false);
    }
  });

  it('preserves wizard checks, saves, AC, initiative, HP and spell math (PHB 2014 pp. 14–15, 31, 113–114, 174, 189, 205)', () => {
    const c = blankCharacter();
    c.classes = [role('wizard', 5)];
    // Standard human adds 1. DEX 14, CON 14, INT 16 and proficiency +3.
    Object.assign(c.base, { dex: 13, con: 13, int: 15 });
    c.skills = ['arcana'];
    c.spells = ['fire-bolt', 'fireball'].map(id => ({ id, classId: 'wizard', prepared: true }));
    const profile = send(c);
    expect(profile).toMatchObject({
      level: 5, ac: 12, initiative: 2, hp: { max: 32 },
      checks: { int: 3 }, saves: { int: 6, dex: 2 }, skills: { arcana: 6, history: 3 },
    });
    expect(Object.keys(profile.checks)).toHaveLength(6);
    expect(Object.keys(profile.saves)).toHaveLength(6);
    expect(Object.keys(profile.skills)).toHaveLength(18);
    expect(profile.spells.map(({ id, level, attack, save }) => ({ id, level, attack, dc: save?.dc ?? null }))).toEqual([
      { id: 'fire-bolt', level: 0, attack: 6, dc: null }, { id: 'fireball', level: 3, attack: 6, dc: 14 }]);
  });

  it('uses total level for proficiency (PHB 2014 pp. 15, 163, 205) and class level for pact slots (pp. 106–107)', () => {
    const c = blankCharacter();
    c.base.cha = 15; // Standard human, PHB p. 31. CHA 16 gives +3.
    c.spells = [{ id: 'eldritch-blast', classId: 'warlock', prepared: true }];
    for (const [level, pb, count, slot] of [
      [1, 2, 1, 1], [2, 2, 2, 1], [3, 2, 2, 2], [5, 3, 2, 3], [7, 3, 2, 4],
      [9, 4, 2, 5], [11, 4, 3, 5], [13, 5, 3, 5], [17, 6, 4, 5], [20, 6, 4, 5],
    ]) {
      c.classes = [role('warlock', level)];
      const p = send(c);
      expect(p.spells.find(s => s.id === 'eldritch-blast')?.attack).toBe(3 + pb);
      expect(p.pact).toEqual({ level: slot, max: count, used: 0 });
      expect(p.slots.max).toEqual(Array(9).fill(0));
    }
    c.base.str = 13;
    c.classes = [role('warlock', 1), role('fighter', 4)];
    const mixed = send(c);
    expect(mixed.spells.find(s => s.id === 'eldritch-blast')?.attack).toBe(6);
    expect(mixed.pact).toEqual({ level: 1, max: 1, used: 0 });
  });

  it('retains the level and cost of tiefling spells while ignoring the offline turn (PHB 2014 p. 43)', () => {
    const c = blankCharacter();
    c.raceId = 'tiefling';
    c.turn = { action: 'Атака', reaction: 'Щит' };
    c.classes = [role('fighter', 2)];
    expect(send(c).spells.map(s => s.id)).toEqual(['thaumaturgy']);
    c.classes = [role('fighter', 3)];
    const p = send(c);
    expect(p.spells.find(s => s.id === 'hellish-rebuke')).toMatchObject({
      level: 1, fixedSlot: 2, resourceId: 'infernal-hellish-rebuke', economy: 'reaction',
    });
    expect(p.resources.find(r => r.id === 'infernal-hellish-rebuke')).toMatchObject({ max: 1, reset: 'long' });
    expect(p.spells.some(s => s.id === 'darkness')).toBe(false);
    c.classes = [role('fighter', 5)];
    expect(send(c).spells.find(s => s.id === 'darkness')).toMatchObject({
      level: 2, fixedSlot: 2, resourceId: 'infernal-darkness',
    });
  });

  it('combines 3 wizard and 5 paladin levels as caster 5, keeping Pact Magic separate (PHB 2014 pp. 106–107, 164–165)', () => {
    const c = blankCharacter();
    c.classes = [role('wizard', 3), role('paladin', 5), role('warlock', 3)];
    Object.assign(c.base, { str: 13, int: 15, cha: 13 });
    c.slotsUsed = [1, 0, 2];
    c.pactUsed = 1;
    c.spells = ['wizard', 'warlock'].map(classId => ({ id: 'darkness', classId, prepared: true }));
    const profile = send(c);
    expect(profile.level).toBe(11);
    expect(profile.slots).toEqual({ max: [4, 3, 2, 0, 0, 0, 0, 0, 0], used: [1, 0, 2, 0, 0, 0, 0, 0, 0] });
    expect(profile.pact).toEqual({ level: 2, max: 2, used: 1 });
    expect(profile.spells.filter(s => s.id === 'darkness').map(s => s.classId).sort()).toEqual(['warlock', 'wizard']);
  });

  it('uses wizard levels for Spell Mastery and Signature Spells (PHB 2014 p. 115, SRD 5.1 pp. 53–54)', () => {
    const c = blankCharacter();
    c.classes = [role('wizard', 17), role('fighter', 3)];
    Object.assign(c.base, { str: 13, int: 15 });
    c.spells = ['shield', 'web', 'fly', 'fireball'].map((id, i) => ({ id, classId: 'wizard', prepared: i < 2 }));
    c.choices['spell-mastery#1'] = ['shield'];
    c.choices['spell-mastery#2'] = ['web'];
    c.choices['signature-spell'] = ['fly', 'fireball'];
    const features = () => send(c).spells.filter(s => s.feature).map(s => [s.level, s.feature]);
    expect(features()).toEqual([]);
    c.classes = [role('wizard', 18), role('fighter', 2)];
    expect(features()).toEqual([[1, 'mastery'], [2, 'mastery']]);
    c.classes = [role('wizard', 20)];
    expect(features()).toEqual([[1, 'mastery'], [2, 'mastery'], [3, 'signature'], [3, 'signature']]);
    expect(send(c).resources.filter(r => r.id.startsWith('signature-spell:')).map(r => [r.max, r.reset]))
      .toEqual([[1, 'short'], [1, 'short']]);
  });

  it('keeps fighter attack and Action Surge thresholds independent (PHB 2014 pp. 71–72)', () => {
    const c = blankCharacter();
    for (const [level, attacks, surge] of [[1, 1, 0], [2, 1, 1], [5, 2, 1], [11, 3, 1]]) {
      c.classes = [role('fighter', level)];
      const p = send(c);
      expect(p.attacksPerAction).toBe(attacks);
      expect(p.resources.find(r => r.id === 'action-surge')?.max ?? 0).toBe(surge);
      expect(p.resources.find(r => r.id === 'second-wind')).toMatchObject({ max: 1, reset: 'short' });
    }
  });

  it('exports ki, and distinguishes unlimited Rage (PHB 2014 pp. 47–48, 77–78)', () => {
    const c = blankCharacter();
    c.classes = [role('monk', 5)];
    const monk = send(c);
    expect(monk.resources.find(r => r.id === 'ki')).toMatchObject({ max: 5, reset: 'short' });
    c.classes = [role('barbarian', 20)];
    const barbarian = send(c);
    expect(barbarian.resources.find(r => r.id === 'rage')?.unlimited).toBe(true);
    c.toggles.rage = true;
    expect(sameBuild(barbarian, send(c))).toBe(true);
  });

  it('applies exhaustion once and rounds down HP and speed (PHB 2014 pp. 7, 28, 291, SRD 5.1 p. 358)', () => {
    const c = blankCharacter();
    c.raceId = 'halfling';
    c.hp = { current: 21, maxOverride: 21, temp: 3 };
    for (const [exhaustion, speed, hp] of [[1, 25, 21], [2, 12, 21], [4, 12, 10], [5, 0, 10]]) {
      c.exhaustion = exhaustion;
      const p = send(c);
      expect(p.hp).toEqual({ max: hp, current: hp, temp: 3 });
      expect(p.speed).toBe(speed);
      const movement = profileMovement(p);
      expect(movement.speed).toBe(25);
      expect(effectiveSpeed({ kind: 'hero', id: p.characterId, name: p.name, x: 0, y: 0, color: colors[0], portrait: null, movement, effects: p.effects }))
        .toBe(speed);
    }
  });

  it('keeps the Champion critical face separate from attack bonuses (PHB 2014 pp. 72–73, 194–195)', () => {
    const c = blankCharacter();
    c.base.str = 15;
    for (const [level, toHit, critFrom] of [[1, 5, 20], [3, 5, 19], [12, 7, 19]]) {
      c.classes = [{ ...role('fighter', level), subclassId: level < 3 ? null : 'champion' }];
      const p = send(c);
      expect(p.attacks.find(a => a.unarmed)).toMatchObject({ toHit, damage: '4', critFrom });
    }
  });

  it('passes passive Perception, size and darkvision to the GM reference (PHB 2014 pp. 15, 23, 28, 175, 191)', () => {
    const c = blankCharacter();
    c.raceId = 'elf';
    c.base.wis = 16;
    c.skills = ['perception'];
    // Passive check 10 + WIS 3 + proficiency 2. Elven darkvision reaches 60 feet.
    const elf = send(c);
    expect(elf).toMatchObject({ size: 'medium', passivePerception: 15, darkvision: 60 });
    expect(elf).not.toHaveProperty('senses');
    c.raceId = 'halfling';
    c.skills = [];
    const halfling = send(c);
    expect(halfling).toMatchObject({ size: 'small', passivePerception: 13 });
    expect(halfling).not.toHaveProperty('darkvision');
    // Extending a v1 profile with reference-only fields preserves its binding.
    const { size, darkvision, passivePerception, ...legacy } = elf;
    expect(sameBuild(elf, heroProfile.parse(legacy))).toBe(true);
  });

  it('uses the retained physical d20 face locally and sends only the total (PHB 2014 pp. 7, 173, 194)', async () => {
    const { installTableRolls, rollCheck } = await import("../ui/roll");
    for (const [strength, natural, total, outcome] of [
      [10, 18, 20, 'ordinary'], [3, 20, 19, 'critical'], [3, 1, 0, 'fumble'],
      [10, undefined, 20, 'reject'], [10, 20, 20, 'reject'],
    ] as const) {
      const c = blankCharacter();
      c.base.str = strength;
      const { toHit, critFrom } = send(c).attacks.find(a => a.unarmed)!;
      const wire = { type: 'roll', visibility: 'gm', roll: { kind: 'physical', total } };
      const { roll } = rollCommand.parse(wire);
      if (roll.kind !== 'physical') throw Error('Missing physical result');
      expect(rollCommand.safeParse({ ...wire, roll: { ...roll, natural } }).success).toBe(false);
      const finish = vi.fn();
      const disconnect = installTableRolls({ request: (_formula, _mode, resolve) => resolve({ ...roll, natural }) });
      try {
        rollCheck('Атака', { value: toHit, parts: [] }, { critFrom, onResult: finish });
        if (outcome === 'reject') expect(finish).not.toHaveBeenCalled();
        else expect(finish).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          kept: natural, total, crit: outcome === 'critical', fumble: outcome === 'fumble',
        }));
      } finally { disconnect(); }
    }
  });
});
