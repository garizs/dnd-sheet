/* Generated from dnd-vtt with node tools/sheet/export.mjs. */
import { createContext, memo, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { contextualRollMode } from "@sheet/rules/rollcontext";
import { commitTableResources, installTableSession, sameTableResources, useCurrent, useStore } from "@sheet/state/store";
import { TableProvider, installTableActs } from "@sheet/table/bridge";
import { heroProfile as heroProfile$1 } from "@sheet/table/profile";
import { campaignHero, gameSave, installCampaignHero, installGameFile } from "@sheet/table/transfer";
import { projectResources } from "@sheet/table/resources";
import { z } from "zod";
import { ArrowLeft, Axe, Bell, BookOpen, BowArrow, Box, BrickWall, Brush, Check, ChevronDown, ChevronRight, Circle, CircleSlash2, Columns2, Cone, Cylinder, DoorClosed, Download, Eraser, Eye, EyeOff, Flame, Footprints, Hand, Hourglass, Leaf, List, LocateFixed, LockKeyhole, LogOut, MapPin, MapPinPlus, Maximize, Minimize, Mountain, MousePointer2, Move, MoveHorizontal, Music, Package, Pencil, RotateCw, Ruler, ScanLine, Send, Shapes, Shield, StickyNote, Sun, Swords, TriangleAlert, Undo2, VenetianMask, Waypoints, Wifi, WifiOff, Wrench, X } from "lucide-react";
import jsQR from "jsqr";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { exportFile } from "@sheet/state/download";
import { createPortal, flushSync } from "react-dom";
import { actsFor, catalogFor } from "@sheet/data/personal";
import { ECONOMY_RU, actCards, spellEconomy } from "@sheet/rules/acts";
import { spellListKey } from "@sheet/rules/listedSpells";
import { formatDice, formatMod, maximum, minimum, parseDice } from "@sheet/rules/dice";
import { installTableRolls } from "@sheet/table/rolls";
import { derive } from "@sheet/rules/derive";
import { attackOffer } from "@sheet/ui/tabs/attackOffer";
import { abilityAim as abilityAim$1 } from "@sheet/table/abilityAim";
// packages/web/src/table/i18n.ts
function translator(catalog) {
	return function msg(source, ...fields) {
		if (typeof source === "string") return Object.hasOwn(catalog, source) ? catalog[source] : source;
		const key = source.reduce((s, part, i) => s + "{" + (i - 1) + "}" + part);
		return (Object.hasOwn(catalog, key) ? catalog[key] : key).replace(/\{(\d+)\}/g, (placeholder, index) => Number(index) < fields.length ? String(fields[Number(index)]) : placeholder);
	};
}
var msg = translator({});
var physicalLimit = 9999;
var maxDice = 50;
var maxSides = 1e3;
var maxModifier = 9999;
var mode$2 = z.enum([
	"normal",
	"advantage",
	"disadvantage"
]);
function parseFormula(input, mode = "normal") {
	if (input.length > 64) return;
	const text = input.trim().toLowerCase().replaceAll("к", "d").replaceAll("−", "-");
	const term = /([+-]?) *(?:(\d*)d(\d+)|(\d+)) */y;
	const terms = [];
	let dice = 0;
	let d20s = 0;
	let formula = "";
	while (term.lastIndex < text.length) {
		const match = term.exec(text);
		if (!match || terms.length && !match[1]) return;
		const sign = match[1] === "-" ? -1 : 1;
		formula += sign < 0 ? "-" : terms.length ? "+" : "";
		if (match[3]) {
			const count = Number(match[2] || 1);
			const sides = Number(match[3]);
			dice += count;
			if (!count || dice > maxDice || sides < 2 || sides > maxSides) return;
			if (sides === 20) d20s += count;
			terms.push({
				sign,
				count,
				sides
			});
			formula += count + "d" + sides;
		} else {
			const count = Number(match[4]);
			if (count > maxModifier) return;
			terms.push({
				sign,
				count
			});
			formula += count;
		}
	}
	const singleD20 = d20s === 1 && terms.some((t) => t.sides === 20 && t.sign === 1);
	if (!dice || mode !== "normal" && !singleD20) return;
	return {
		formula,
		terms,
		singleD20
	};
}
var digital = z.strictObject({
	kind: z.literal("digital"),
	formula: z.string().max(64),
	mode: mode$2
}).refine((roll) => !!parseFormula(roll.formula, roll.mode));
var physical = z.strictObject({
	kind: z.literal("physical"),
	total: z.int().min(-9999).max(physicalLimit)
});
var rollCommand = z.object({
	type: z.literal("roll"),
	targetId: z.uuid().optional(),
	visibility: z.enum(["public", "gm"]),
	roll: z.discriminatedUnion("kind", [digital, physical])
});
// packages/shared/src/table/bestiary.ts
var sizeNames = {
	tiny: "Крошечный",
	small: "Маленький",
	medium: "Средний",
	large: "Большой",
	huge: "Огромный",
	gargantuan: "Громадный"
};
var distance$1 = z.int().min(0).max(999);
var modifier = z.int().min(-99).max(99);
var label = z.string().trim().regex(/^[^\p{Cc}\p{Zl}\p{Zp}]*$/u);
var monsterId = z.string().regex(/^[a-z0-9-]{1,80}$/);
var attack$1 = z.strictObject({
	name: label.min(1).max(80),
	hit: modifier,
	reach: distance$1.optional(),
	damage: z.string().trim().max(64).refine((value) => /^\d{0,4}$/.test(value) || !!parseFormula(value))
});
var creature = z.strictObject({
	srd: monsterId.optional(),
	size: z.enum([
		"tiny",
		"small",
		"medium",
		"large",
		"huge",
		"gargantuan"
	]),
	type: label.max(50),
	initiative: modifier,
	darkvision: distance$1,
	speeds: z.strictObject({
		fly: distance$1.optional(),
		swim: distance$1.optional(),
		climb: distance$1.optional(),
		burrow: distance$1.optional()
	}),
	attacks: z.array(attack$1).max(24)
});
// packages/shared/src/table/footprint.ts
var sizes = [
	"tiny",
	"small",
	"medium",
	"large",
	"huge",
	"gargantuan"
];
var classEmblem = z.enum([
	"barbarian",
	"bard",
	"cleric",
	"druid",
	"fighter",
	"monk",
	"paladin",
	"ranger",
	"rogue",
	"sorcerer",
	"warlock",
	"wizard",
	"artificer"
]);
var figure = z.strictObject({
	emblem: classEmblem.optional(),
	size: z.enum(sizes),
	side: z.enum([
		"party",
		"enemy",
		"neutral"
	]),
	facing: z.int().min(0).max(359),
	space: z.int().min(4).max(8).optional()
}).refine((f) => f.space === void 0 || f.size === "gargantuan");
var sideNames = {
	party: "Союзники",
	enemy: "Противники",
	neutral: "Нейтральные"
};
var sizeOf = (t) => t.figure?.size ?? "medium";
var sizeRank = (t) => sizes.indexOf(sizeOf(t));
var sideOf = (t) => t.figure?.side ?? (t.kind === "hero" ? "party" : "enemy");
function hostile(a, b) {
	const left = sideOf(a), right = sideOf(b);
	return left !== right && left !== "neutral" && right !== "neutral";
}
function span(t) {
	switch (sizeOf(t)) {
		case "large": return 2;
		case "huge": return 3;
		case "gargantuan": return t.figure?.space ?? 4;
		default: return 1;
	}
}
function footprint(t, at = t) {
	const n = span(t), cells = [];
	for (let y = at.y; y < at.y + n; y++) for (let x = at.x; x < at.x + n; x++) cells.push({
		x,
		y
	});
	return cells;
}
function contains(t, p) {
	const n = span(t);
	return t.x <= p.x && p.x < t.x + n && t.y <= p.y && p.y < t.y + n;
}
function fits(t, grid, at = t) {
	const n = span(t);
	return Number.isInteger(at.x) && Number.isInteger(at.y) && at.x >= 0 && at.y >= 0 && at.x + n <= grid.cols && at.y + n <= grid.rows;
}
function fullyVisible(t, grid, open) {
	if (!fits(t, grid)) return false;
	if (!open) return true;
	const n = span(t);
	for (let y = t.y; y < t.y + n; y++) for (let x = t.x; x < t.x + n; x++) if (!open.has(y * grid.cols + x)) return false;
	return true;
}
// packages/shared/src/table/movement-speed.ts
var movementMode = z.enum([
	"walk",
	"fly",
	"swim",
	"climb",
	"burrow"
]);
var movementSpeeds = creature.shape.speeds;
var flag$2 = z.boolean().optional();
var movementConditions = z.strictObject({
	grappled: flag$2,
	restrained: flag$2,
	paralyzed: flag$2,
	stunned: flag$2,
	unconscious: flag$2,
	petrified: flag$2,
	exhaustion: z.int().min(0).max(6).optional(),
	dragging: figure.shape.size.optional()
});
function incapacitated(effects) {
	return !!(effects?.paralyzed || effects?.petrified || effects?.stunned || effects?.unconscious);
}
var count = z.int().nonnegative();
var cost$1 = count.optional();
var breakdown = z.strictObject({
	walk: cost$1,
	fly: cost$1,
	swim: cost$1,
	climb: cost$1,
	burrow: cost$1
});
z.strictObject({
	speed: count.max(999),
	spent: count,
	odd: flag$2,
	mode: movementMode.optional(),
	speeds: movementSpeeds.optional(),
	conditions: movementConditions.optional(),
	byMode: breakdown.optional()
}).refine(({ spent, byMode }) => !byMode || movementMode.options.reduce((sum, k) => sum + (byMode[k] ?? 0), 0) === spent);
function speedsOf(token) {
	return token.stats?.creature?.speeds ?? token.movement?.speeds ?? {};
}
function canUseMode(token, mode) {
	return mode !== "fly" && mode !== "burrow" || !!speedsOf(token)[mode];
}
function modeOf(token) {
	const mode = token.movement?.mode;
	return mode && canUseMode(token, mode) ? mode : "walk";
}
function movementRate(token, mode = modeOf(token)) {
	const extra = (mode === "climb" || mode === "swim") && !speedsOf(token)[mode];
	return 1 + Number(extra) + Number(!!token.actions?.prone);
}
function effectiveSpeed(token, mode = modeOf(token)) {
	const { speed = 0, conditions: c } = token.movement ?? {};
	const exhaustion = c?.exhaustion ?? 0;
	if (c?.grappled || c?.restrained || c?.paralyzed || c?.stunned || c?.unconscious || c?.petrified || exhaustion >= 5) return 0;
	const fallback = mode === "fly" || mode === "burrow" ? 0 : speed;
	let result = mode === "walk" ? speed : speedsOf(token)[mode] || fallback;
	if (exhaustion >= 2) result = Math.floor(result / 2);
	if (c?.dragging && sizeRank(token) - figure.shape.size.options.indexOf(c.dragging) < 2) result = Math.floor(result / 2);
	return result;
}
function spentByMode(token) {
	const movement = token.movement;
	if (movement?.byMode) return { ...movement.byMode };
	return movement?.spent ? { walk: movement.spent } : {};
}
// packages/shared/src/table/health.ts
var healthLimit = 9999;
var points$1 = z.int().min(0).max(healthLimit);
var positive = points$1.min(1);
var healthChange = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("damage"),
		amount: positive,
		critical: z.literal(true).optional()
	}),
	z.strictObject({ kind: z.literal("deathSave") }),
	z.object({
		kind: z.literal("heal"),
		amount: positive
	}),
	z.object({
		kind: z.literal("temp"),
		amount: points$1
	}),
	z.object({ kind: z.literal("clear") }),
	z.object({
		kind: z.literal("set"),
		max: positive,
		current: points$1,
		temp: points$1
	}).refine((hp) => hp.current <= hp.max)
]);
var level = z.int().min(1).max(9);
var slotChange = z.discriminatedUnion("kind", [
	z.strictObject({
		kind: z.literal("set"),
		limits: z.array(z.int().min(0).max(99)).length(9)
	}),
	z.strictObject({
		kind: z.enum(["spend", "restore"]),
		level
	}),
	z.strictObject({ kind: z.literal("restoreAll") })
]);
// packages/shared/src/table/profile.ts
var maxProfileBytes = 196608;
var encoder = new TextEncoder();
function fitsProfile(value) {
	try {
		const json = JSON.stringify(value);
		return !!json && json.length <= maxProfileBytes && encoder.encode(json).length <= maxProfileBytes;
	} catch {
		return false;
	}
}
var list$1 = (item, limit) => z.custom((v) => Array.isArray(v) && v.length <= limit).pipe(z.array(item));
var id$1 = z.string().max(128, { abort: true }).regex(/^[a-zA-Z0-9_-]+(?:[.:#][a-zA-Z0-9_-]+)*$/).refine((key) => key.split(/[.:#]/).every((part) => part !== "prototype" && !Object.hasOwn(Object.prototype, part)));
var bonus = z.int().min(-999).max(999);
var stat = z.enum([
	"str",
	"dex",
	"con",
	"int",
	"wis",
	"cha"
]);
var skill = z.enum([
	"acrobatics",
	"animal-handling",
	"arcana",
	"athletics",
	"deception",
	"history",
	"insight",
	"intimidation",
	"investigation",
	"medicine",
	"nature",
	"perception",
	"performance",
	"persuasion",
	"religion",
	"sleight-of-hand",
	"stealth",
	"survival"
]);
var economy = z.enum([
	"action",
	"bonus",
	"reaction",
	"free",
	"none",
	"passive"
]);
var points = z.int().min(0).max(healthLimit);
var counter = z.int().min(0).max(9999);
var times = z.int().min(1).max(99);
var marks = z.int().min(0).max(3);
var deathSaves = z.strictObject({
	ok: marks,
	fail: marks,
	stable: z.boolean().optional()
}).refine((s) => !(s.fail === 3 && (s.stable || s.ok === 3)));
var resource = z.strictObject({
	id: id$1,
	max: counter,
	used: counter,
	reset: z.enum(["short", "long"]),
	unlimited: z.boolean()
}).refine((r) => r.unlimited || r.used <= r.max);
var spellLevel = z.int().min(0).max(9);
var slot = spellLevel.min(1);
var slotCount = z.int().min(0).max(99);
var counts = list$1(slotCount, 9).refine((rows) => rows.length === 9);
var slots = z.strictObject({
	max: counts,
	used: counts
}).refine((s) => s.used.every((used, index) => used <= s.max[index]));
var pact = z.strictObject({
	level: slot,
	max: slotCount.min(1),
	used: slotCount
}).refine((p) => p.used <= p.max);
var reach$1 = z.int().positive().max(9999);
var attack = z.strictObject({
	id: id$1,
	toHit: bonus,
	critFrom: z.int().min(1).max(20),
	offHand: z.boolean(),
	reach: reach$1.optional(),
	range: z.strictObject({
		normal: reach$1,
		long: reach$1.optional()
	}).refine((r) => r.long == null || r.long >= r.normal).optional(),
	damageType: id$1.optional(),
	magical: z.boolean().optional(),
	damage: z.string().max(64).regex(/^[0-9кКdD +−-]+$/).refine((value) => /^[-−]?\d{1,4}$/.test(value) || !!parseFormula(value))
});
var ability = z.strictObject({
	id: id$1,
	economy,
	perTurn: times.nullable(),
	addsAction: z.boolean(),
	key: id$1.optional(),
	grants: z.int().min(0).max(99).optional(),
	cost: z.union([z.strictObject({
		res: id$1,
		n: counter
	}), z.strictObject({ slot })]).nullable()
});
var spell = z.strictObject({
	id: id$1,
	classId: id$1,
	level: spellLevel,
	economy,
	concentration: z.boolean(),
	attack: bonus.nullable(),
	mod: bonus.optional(),
	manual: z.boolean().optional(),
	save: z.strictObject({
		ability: stat,
		dc: z.int().min(0).max(999)
	}).nullable(),
	resourceId: id$1.nullable(),
	fixedSlot: slot.nullable(),
	ritual: z.boolean(),
	ritualOnly: z.boolean(),
	feature: z.enum(["mastery", "signature"]).nullable()
}).refine((s) => !s.ritualOnly || s.ritual).refine((s) => s.fixedSlot === null ? s.resourceId === null : s.resourceId !== null && s.level > 0 && s.fixedSlot >= s.level);
var uniqueIds = (rows) => new Set(rows.map((row) => row.id)).size === rows.length;
var transferId = z.string().min(6).max(128).regex(/^[A-Za-z0-9_-]+$/);
var balance = z.int().min(0).max(1e9);
var money = z.strictObject({
	cp: balance,
	sp: balance,
	ep: balance,
	gp: balance,
	pp: balance
});
var inventory = list$1(z.strictObject({
	uid: z.string().min(1).max(128).regex(/^[A-Za-z0-9_:-]+$/),
	baseId: id$1.nullable(),
	magicId: id$1.nullable(),
	custom: z.strictObject({
		name: z.string().min(1).max(128),
		desc: z.string().max(2048).optional(),
		weight: z.number().min(0).max(1e6).optional()
	}).nullable(),
	qty: z.int().positive().max(1e6),
	equipped: z.boolean(),
	attuned: z.boolean(),
	twoHanded: z.boolean().optional(),
	offHand: z.boolean().optional()
}).refine((i) => !!i.custom !== !!(i.baseId || i.magicId)), 512).refine((items) => new Set(items.map((i) => i.uid)).size === items.length);
var possessions = {
	inventory: inventory.optional(),
	money: money.optional(),
	xp: balance.optional()
};
function completePossessions(value) {
	if (value.inventory === void 0) return !value.transferId && value.money === void 0 && value.xp === void 0;
	return value.money !== void 0 && value.xp !== void 0;
}
var profile = z.strictObject({
	version: z.literal(1),
	characterId: id$1,
	transferId: transferId.optional(),
	...possessions,
	name: z.string().min(1).max(32).regex(/^[^\x00-\x1f\x7f-\x9f\u2028\u2029]+$/).refine((name) => name === name.trim()),
	level: z.int().min(1).max(20),
	speed: z.int().min(0).max(999),
	ac: z.int().min(0).max(999),
	initiative: bonus,
	resistances: list$1(id$1, 64).optional(),
	size: z.enum(["small", "medium"]).optional(),
	passivePerception: bonus.optional(),
	darkvision: z.int().min(0).max(999).optional(),
	travel: z.strictObject({
		walk: z.int().min(0).max(999),
		speeds: movementSpeeds.optional(),
		conditions: movementConditions.omit({ dragging: true }).optional()
	}).optional(),
	hp: z.strictObject({
		current: points,
		max: points.min(1),
		temp: points
	}).refine((hp) => hp.current <= hp.max),
	deathSaves: deathSaves.optional(),
	inspiration: z.boolean().optional(),
	slots,
	pact: pact.nullable(),
	resources: list$1(resource, 128).refine(uniqueIds),
	checks: z.record(stat, bonus),
	saves: z.record(stat, bonus),
	skills: z.record(skill, bonus),
	attacksPerAction: times,
	attacks: list$1(attack, 64).refine(uniqueIds),
	abilities: list$1(ability, 256).refine(uniqueIds),
	spells: list$1(spell, 512),
	concentration: z.strictObject({
		id: id$1,
		slot: spellLevel
	}).nullable()
}).refine(completePossessions).refine((p) => {
	if (p.travel) {
		const level = p.travel.conditions?.exhaustion ?? 0;
		if ((level >= 5 ? 0 : level >= 2 ? Math.floor(p.travel.walk / 2) : p.travel.walk) !== p.speed) return false;
	}
	const resources = new Set(p.resources.map((r) => r.id));
	if (p.abilities.some(({ cost }) => cost && "res" in cost && !resources.has(cost.res))) return false;
	const sources = /* @__PURE__ */ new Set();
	for (const s of p.spells) {
		const key = [
			s.classId,
			s.id,
			s.resourceId
		].join(":");
		if (sources.has(key) || s.resourceId && !resources.has(s.resourceId)) return false;
		sources.add(key);
		if (p.concentration?.id === s.id && (!s.concentration || p.concentration.slot < s.level)) return false;
		if (s.feature && (s.classId !== "wizard" || s.resourceId)) return false;
		if (s.feature === "mastery" && (p.level < 18 || ![1, 2].includes(s.level))) return false;
		if (s.feature === "signature" && (p.level < 20 || s.level !== 3 || !resources.has("signature-spell:" + s.id))) return false;
	}
	return true;
});
var heroProfile = z.unknown().refine(fitsProfile).pipe(profile);
z.strictObject({
	kind: z.literal("dnd-result"),
	version: z.literal(1),
	characterId: id$1,
	transferId,
	name: profile.shape.name,
	inventory,
	money,
	xp: balance,
	hp: profile.shape.hp,
	deathSaves: deathSaves.optional(),
	inspiration: z.boolean(),
	exhaustion: movementConditions.shape.exhaustion,
	slotsUsed: counts,
	pactUsed: slotCount,
	resources: list$1(z.strictObject({
		id: id$1,
		used: counter
	}), 128).refine(uniqueIds),
	conditions: z.array(z.enum([
		"grappled",
		"restrained",
		"paralyzed",
		"stunned",
		"unconscious",
		"petrified",
		"prone"
	])).max(7).refine((flags) => new Set(flags).size === flags.length),
	concentration: profile.shape.concentration
}).refine((r) => r.hp.current ? !r.deathSaves : !r.concentration);
// packages/shared/src/table/reconcile.ts
function canonical(value) {
	return JSON.stringify(value, (_, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((key) => [key, v[key]])) : v);
}
var rows$1 = (items) => items.map(canonical).sort();
function build(profile) {
	const { characterId, transferId, inventory, money, xp, deathSaves, concentration, inspiration, hp, slots, pact, resources, attacks, abilities, spells, travel, size, passivePerception, darkvision, ...stats } = profile;
	const exhaustion = travel?.conditions?.exhaustion;
	const speeds = travel?.speeds && Object.keys(travel.speeds).length ? travel.speeds : void 0;
	return canonical({
		travel: travel && (speeds || exhaustion) ? {
			walk: travel.walk,
			speeds,
			conditions: exhaustion ? { exhaustion } : void 0
		} : void 0,
		...stats,
		hp: hp.max,
		slots: slots.max,
		pact: pact && {
			level: pact.level,
			max: pact.max
		},
		resources: rows$1(resources.map(({ used, ...definition }) => definition)),
		attacks: rows$1(attacks),
		spells: rows$1(spells),
		abilities: rows$1(abilities.map((card) => {
			const key = card.key ?? card.id.replace(/#\d+$/, "");
			const grants = card.grants ?? (key === "flurry-of-blows" ? 2 : 0);
			return {
				...card,
				key,
				grants,
				perTurn: card.addsAction ? 1 : card.perTurn
			};
		}))
	});
}
function buildTag(profile) {
	let hash = 0x811c9dc5;
	for (const byte of new TextEncoder().encode(build(profile))) hash = Math.imul(hash ^ byte, 16777619);
	return (hash >>> 0).toString(16).padStart(8, "0");
}
// packages/web/sheet/checkpoint.ts
function localBuild(hero) {
	try {
		const profile = heroProfile.parse(heroProfile$1(hero));
		return {
			profile,
			tag: buildTag(profile)
		};
	} catch {
		return;
	}
}
var memory = /* @__PURE__ */ new Map();
var pending$1 = /* @__PURE__ */ new WeakMap();
var key$1 = (id) => "sheet.confirmed.v1." + id;
function needsResourceChoice(local, current, receipt, submitted) {
	const sent = submitted?.id === local.id ? submitted : void 0;
	const unverified = receipt ? receipt.updatedAt !== local.updatedAt : !sent;
	const edited = sent && sent !== local && !sameTableResources(sent, local);
	return !!(unverified || edited) && !sameTableResources(local, current);
}
function lastReceipt(id, self, table, { transferId, previous } = {}) {
	let receipt = memory.get(id);
	if (!receipt) try {
		receipt = JSON.parse(localStorage.getItem(key$1(id)) ?? "null");
	} catch {
		return;
	}
	if (receipt?.self === self && receipt.transferId === transferId && typeof receipt.local === "string" && (receipt.table === table || receipt.local === previous) && Number.isSafeInteger(receipt.updatedAt)) return receipt;
}
function rememberReceipt(hero, self, table, local, durable) {
	const receipt = {
		self,
		table,
		local,
		updatedAt: hero.updatedAt,
		transferId: hero.transferId
	};
	memory.set(hero.id, receipt);
	pending$1.set(hero, receipt);
	if (durable) flushReceipt(hero);
}
function flushReceipt(hero) {
	const receipt = pending$1.get(hero);
	if (!receipt || memory.get(hero.id) !== receipt) return;
	try {
		localStorage.setItem(key$1(hero.id), JSON.stringify(receipt));
		pending$1.delete(hero);
	} catch {}
}
var actionChange = z.discriminatedUnion("kind", [
	z.object({ kind: z.enum([
		"action",
		"bonus",
		"reaction",
		"dash",
		"disengage",
		"prone",
		"stand",
		"interact",
		"restoreInteract",
		"ready",
		"release",
		"restoreAction",
		"restoreBonus",
		"restoreReaction",
		"upright"
	]) }),
	z.object({
		kind: z.literal("movement"),
		spent: z.int().min(0).max(9999)
	}),
	z.strictObject({
		kind: z.literal("mode"),
		mode: movementMode
	}),
	z.strictObject({
		kind: z.literal("conditions"),
		conditions: movementConditions,
		fearSource: z.uuid().nullable(),
		speeds: movementSpeeds.optional()
	})
]);
function actionsOf(token) {
	return token.actions ?? {
		action: null,
		bonus: false,
		reaction: false,
		prone: false,
		revision: 0
	};
}
var standCost = (speed) => Math.floor(speed / 2);
var dashCount = (state) => state.dashes ?? Number(state.action === "dash");
var movementBudget = (token, mode) => effectiveSpeed(token, mode) * (1 + dashCount(actionsOf(token)));
function canStandUp(token) {
	const speed = effectiveSpeed(token);
	return speed > 0 && token.movement.spent + standCost(speed) <= movementBudget(token);
}
// packages/shared/src/table/reveal.ts
var flag$1 = z.boolean().optional();
var reveal = z.strictObject({
	name: flag$1,
	portrait: flag$1,
	health: z.enum([
		"hidden",
		"status",
		"bar",
		"exact"
	]).optional(),
	ac: flag$1,
	speeds: flag$1,
	defenses: flag$1,
	attacks: flag$1,
	features: flag$1,
	conditions: flag$1
});
var line$1 = (limit) => z.string().trim().max(limit).regex(/^[^\p{Cc}\p{Zl}\p{Zp}]*$/u).optional();
var dossier = z.strictObject({
	defenses: line$1(400),
	features: line$1(800),
	conditions: line$1(160)
});
var immobilizingConditions = [
	["grappled", "Схвачен"],
	["restrained", "Опутан"],
	["paralyzed", "Парализован"],
	["stunned", "Ошеломлён"],
	["unconscious", "Без сознания"],
	["petrified", "Окаменел"]
];
function conditionText(token) {
	const effects = token.movement?.conditions;
	const names = [];
	if (token.actions?.prone) names.push("Лёжа");
	if (effects) {
		for (const [key, name] of immobilizingConditions) if (effects[key]) names.push(name);
		if (effects.exhaustion) names.push("Истощение");
		if (effects.dragging) names.push("Тащит существо");
	}
	if (token.fearSource) names.push("Испуг");
	if (token.kind === "mob" && token.dossier?.conditions) names.push(token.dossier.conditions);
	return names.join(" · ");
}
function exactHealth(hp) {
	if (!hp || !Number.isSafeInteger(hp.max) || hp.max <= 0 || !Number.isSafeInteger(hp.current)) return;
	return {
		mode: "exact",
		current: Math.max(0, Math.min(hp.current, hp.max)),
		max: hp.max
	};
}
var castRequest = z.strictObject({
	spellId: id$1,
	classId: id$1,
	resourceId: id$1.nullable(),
	source: z.union([
		z.enum(["pact", "mastery"]),
		z.string().regex(/^spellcasting:([1-9])$/),
		id$1.startsWith("signature-spell:")
	]).nullable(),
	ritual: z.boolean()
});
var spellRange = z.union([z.int().positive().max(1e7), z.enum([
	"self",
	"touch",
	"sight",
	"unlimited",
	"special"
])]);
// packages/shared/src/table/abilities.ts
var selection = z.strictObject({
	id: id$1,
	slot: z.union([z.int().min(1).max(9), z.literal("pact")]).optional()
});
var cards = z.custom((v) => Array.isArray(v) && v.length > 0 && v.length <= 256).pipe(z.array(selection));
var actRequest = z.discriminatedUnion("kind", [z.strictObject({
	kind: z.literal("attack"),
	attackId: id$1
}), z.strictObject({
	kind: z.literal("abilities"),
	cards
})]);
// packages/shared/src/table/fog.ts
var bit = (index) => 8 >> index % 4;
var revealed = (mask, index) => (Number.parseInt(mask[index >> 2], 16) & bit(index)) !== 0;
function validateFog(mask, grid) {
	const size = grid.cols * grid.rows;
	if (typeof mask !== "string" || mask.length !== Math.ceil(size / 4) || /[^0-9a-f]/i.test(mask)) return false;
	const padding = 4 * mask.length - size;
	return (Number.parseInt(mask.at(-1), 16) & (1 << padding) - 1) === 0;
}
function fillFog(grid, open) {
	const size = grid.cols * grid.rows;
	if (!open) return "0".repeat(Math.ceil(size / 4));
	return "f".repeat(Math.floor(size / 4)) + [
		"",
		"8",
		"c",
		"e"
	][size % 4];
}
function onBoard({ x, y }, grid, crossing = false) {
	const edge = crossing ? 1 : 0;
	return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < grid.cols + edge && y >= 0 && y < grid.rows + edge;
}
function visibleCell(mask, grid, at) {
	if (!onBoard(at, grid)) return false;
	return mask === void 0 || validateFog(mask, grid) && revealed(mask, at.y * grid.cols + at.x);
}
function visibleToken(mask, grid, token) {
	if (token.hidden || !fits(token, grid)) return false;
	if (mask === void 0) return true;
	if (!validateFog(mask, grid)) return false;
	const n = span(token);
	for (let y = token.y; y < token.y + n; y++) for (let x = token.x; x < token.x + n; x++) if (!revealed(mask, y * grid.cols + x)) return false;
	return true;
}
function revealedCells(mask, grid) {
	if (mask === void 0) return;
	const cells = /* @__PURE__ */ new Set();
	if (validateFog(mask, grid)) {
		for (let i = 0; i < grid.cols * grid.rows; i++) if (revealed(mask, i)) cells.add(i);
	}
	return cells;
}
function brush$1(points, radius, span) {
	function stamp(x, y) {
		for (let dy = -radius; dy <= radius; dy++) {
			const dx = Math.floor(Math.sqrt(radius * radius - dy * dy));
			span(y + dy, x - dx, x + dx);
		}
	}
	const first = points[0];
	stamp(first.x, first.y);
	for (let i = 1; i < points.length; i++) {
		const a = points[i - 1], b = points[i];
		const dx = b.x - a.x, dy = b.y - a.y;
		const steps = Math.max(Math.abs(dx), Math.abs(dy));
		for (let j = 1; j <= steps; j++) stamp(Math.round(a.x + dx * j / steps), Math.round(a.y + dy * j / steps));
	}
}
function polygon(points, rows, span) {
	if (points.length < 3) return;
	const a = points[0];
	const b = points.find((p) => p.x !== a.x || p.y !== a.y);
	if (!b || points.every((p) => (p.x - a.x) * (b.y - a.y) === (p.y - a.y) * (b.x - a.x))) return;
	for (let y = 0; y < rows; y++) {
		const crossings = [];
		let prev = points.at(-1);
		for (const next of points) {
			if (prev.y > y !== next.y > y) crossings.push(prev.x + (next.x - prev.x) * (y + .5 - prev.y) / (next.y - prev.y));
			prev = next;
		}
		crossings.sort((x, z) => x - z);
		for (let i = 0; i < crossings.length; i += 2) span(y, Math.ceil(crossings[i] - .5), Math.floor(crossings[i + 1] - .5));
	}
}
function paintFog(mask, grid, shape, open) {
	const { cols, rows } = grid;
	const { kind, points, radius } = shape;
	const base = mask !== void 0 && validateFog(mask, grid) ? mask : fillFog(grid, mask === void 0);
	if (!points.length || !points.every((p) => onBoard(p, grid, kind === "polygon"))) return base;
	if (kind === "brush" && (!Number.isInteger(radius) || radius < 0)) return base;
	const digits = Array.from(base, (digit) => Number.parseInt(digit, 16));
	function span(y, left, right) {
		if (y < 0 || y >= rows) return;
		for (let x = Math.max(0, left); x <= Math.min(cols - 1, right); x++) {
			const index = y * cols + x;
			const digit = index >> 2;
			digits[digit] = open ? digits[digit] | bit(index) : digits[digit] & ~bit(index);
		}
	}
	if (kind === "brush") {
		if (radius >= Math.hypot(cols - 1, rows - 1)) return fillFog(grid, open);
		brush$1(points, radius, span);
	}
	if (kind === "rect" && points.length === 2) {
		const a = points[0], b = points[1];
		for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) span(y, Math.min(a.x, b.x), Math.max(a.x, b.x));
	}
	if (kind === "polygon") polygon(points, rows, span);
	return digits.map((n) => n.toString(16)).join("");
}
function fogPath(mask, grid) {
	if (mask === void 0) return "";
	const { cols, rows } = grid;
	if (!validateFog(mask, grid) || /^0+$/.test(mask)) return `M0 0H${cols}V${rows}H0Z`;
	let path = "";
	for (let y = 0; y < rows; y++) {
		let start = 0;
		for (let x = 0; x <= cols; x++) {
			if (x < cols && !revealed(mask, y * cols + x)) continue;
			if (start < x) path += `M${start} ${y}H${x}v1H${start}Z`;
			start = x + 1;
		}
	}
	return path;
}
// packages/shared/src/table/marks.ts
var markKinds = [
	"trap",
	"cache",
	"door",
	"exit",
	"note"
];
var position$2 = z.strictObject({
	x: z.int().nonnegative(),
	y: z.int().nonnegative()
});
var mapMark = position$2.extend({
	kind: z.enum(markKinds),
	label: z.string().trim().max(32).regex(/^[^\r\n]*$/),
	note: z.string().trim().max(400),
	revealed: z.boolean()
}).refine((mark) => !mark.revealed || !!mark.label);
var markChange = z.strictObject({
	from: position$2.nullable(),
	mark: mapMark.nullable()
}).refine((change) => !!change.from || !!change.mark);
// packages/shared/src/table/groups.ts
var name = z.string().trim().min(1).max(48).regex(/^[^\p{Cc}\p{Zl}\p{Zp}]+$/u);
var ids = z.array(z.uuid()).max(4e4).refine((list) => new Set(list).size === list.length);
var groupCommand = z.object({
	type: z.literal("group"),
	previous: name.nullable(),
	expected: ids,
	name: name.nullable(),
	members: ids,
	hidden: z.boolean().optional()
}).refine((cmd) => cmd.previous === null === (cmd.expected.length === 0) && (cmd.name === null ? cmd.previous !== null && !cmd.members.length && cmd.hidden === void 0 : cmd.members.length > 0));
// packages/shared/src/table/collection.ts
var score = z.int().min(-999).max(999);
var die = z.int().min(1).max(20);
var mode$1 = z.enum([
	"normal",
	"advantage",
	"disadvantage"
]);
var initiativeInput = z.discriminatedUnion("kind", [z.strictObject({
	kind: z.literal("physical"),
	total: score
}), z.strictObject({
	kind: z.literal("digital"),
	bonus: score.optional(),
	mode: mode$1
})]);
z.strictObject({
	id: z.uuid(),
	total: score,
	kind: z.enum(["digital", "physical"]),
	bonus: score.optional(),
	faces: z.array(die).max(2).optional(),
	mode: mode$1.optional()
}).refine((row) => {
	if (row.kind === "physical") return row.bonus == null && !row.faces && !row.mode;
	if (!row.faces || !row.mode || row.bonus == null || row.faces.length !== (row.mode === "normal" ? 1 : 2)) return false;
	return row.total === row.bonus + (row.mode === "disadvantage" ? Math.min(...row.faces) : Math.max(...row.faces));
});
function distance(points, alternating = false) {
	let squares = 0, diagonals = 0;
	for (let i = 1; i < points.length; i++) {
		const a = points[i - 1], b = points[i];
		const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
		squares += Math.max(dx, dy);
		diagonals += Math.min(dx, dy);
	}
	return 5 * (squares + (alternating ? Math.floor(diagonals / 2) : 0));
}
function trace(points) {
	const result = [];
	if (!points.length) return result;
	let { x, y } = points[0];
	result.push({
		x,
		y
	});
	for (const target of points.slice(1)) {
		const sx = Math.sign(target.x - x), sy = Math.sign(target.y - y);
		const dx = Math.abs(target.x - x), dy = Math.abs(target.y - y);
		let vertical = dy, horizontal = dx;
		while (x !== target.x || y !== target.y) {
			const crossX = vertical <= horizontal, crossY = horizontal <= vertical;
			if (crossX) {
				x += sx;
				vertical += 2 * dy;
			}
			if (crossY) {
				y += sy;
				horizontal += 2 * dx;
			}
			result.push({
				x,
				y
			});
		}
	}
	return result;
}
function clearLine(points, grid, fog) {
	if (!points.length || points.length > 24 || points.some(({ x, y }) => !Number.isInteger(x) || x < 0 || x >= grid.cols || !Number.isInteger(y) || y < 0 || y >= grid.rows)) return false;
	const open = revealedCells(fog, grid);
	return !open || trace(points).every(({ x, y }) => open.has(y * grid.cols + x));
}
// packages/shared/src/table/uvtt.ts
var maxPoints = 5e4;
var coordinate$1 = z.number().min(-1e6).max(1e6);
var point$2 = z.object({
	x: coordinate$1,
	y: coordinate$1
});
var size = z.number().positive().max(65536);
var color = z.string().regex(/^#?(?:[\da-f]{2})?[\da-f]{6}$/i).transform((value) => value.replace(/^#/, "").toUpperCase().padStart(8, "F"));
z.object({
	bounds: z.tuple([point$2, point$2]),
	closed: z.boolean()
});
z.object({
	position: point$2,
	range: coordinate$1.nonnegative(),
	intensity: coordinate$1.nonnegative().default(1),
	color: color.default("FFFFFFFF"),
	shadows: z.boolean().optional()
});
var list = (limit) => z.custom((v) => Array.isArray(v) && v.length <= limit);
z.object({
	format: z.literal([.2, .3]),
	image: z.string(),
	resolution: z.object({
		pixels_per_grid: size.min(1),
		map_size: z.object({
			x: size,
			y: size
		}),
		map_origin: point$2.optional()
	}),
	line_of_sight: list(maxPoints).optional(),
	objects_line_of_sight: list(maxPoints).optional(),
	portals: list(2048).optional(),
	lights: list(4096).optional(),
	environment: z.object({
		ambient_light: color.optional(),
		baked_lighting: z.boolean().optional()
	}).optional()
});
// packages/shared/src/table/relief.ts
var cellPattern = /^(?:0|[1-9]\d{0,2}),(?:0|[1-9]\d{0,2})$/;
var edgePattern = /^(?:0|[1-9]\d{0,2}),(?:0|[1-9]\d{0,2}),[ES]$/;
var edgeKind = z.enum([
	"ledge",
	"cliff",
	"gentle",
	"steep",
	"stairs",
	"pass",
	"forward",
	"back",
	"ask"
]);
function entries(pattern, limit, valid) {
	return z.custom((o) => {
		if (!o || typeof o !== "object" || Array.isArray(o)) return false;
		const keys = Object.keys(o);
		return keys.length <= limit && keys.every((k) => pattern.test(k) && valid(o[k]));
	});
}
var reliefSchema = z.strictObject({
	heights: entries(cellPattern, 4e4, (v) => typeof v === "number" && Number.isInteger(v) && v !== 0 && Math.abs(v) <= 1e5),
	edges: entries(edgePattern, 79600, (v) => typeof v === "string" && Object.hasOwn(edgeKind.enum, v)),
	quick: entries(edgePattern, 79600, (v) => v === true).optional(),
	bounds: z.strictObject({
		x: z.int().min(0).lt(200),
		y: z.int().min(0).lt(200),
		width: z.int().min(1).max(200),
		height: z.int().min(1).max(200)
	}).optional(),
	excluded: entries(cellPattern, 4e4, (v) => v === true).optional(),
	show: z.boolean().optional()
}).refine((r) => !r.quick || Object.keys(r.quick).every((k) => Object.hasOwn(r.edges, k)));
var heightKey = ({ x, y }) => `${x},${y}`;
var edgeKey = (a, b) => a.x === b.x ? `${a.x},${Math.min(a.y, b.y)},S` : `${Math.min(a.x, b.x)},${a.y},E`;
function spansExcluded(layer, at, side = 1) {
	const bounds = layer?.bounds;
	if (bounds && (at.x < bounds.x || at.y < bounds.y || at.x + side > bounds.x + bounds.width || at.y + side > bounds.y + bounds.height)) return true;
	if (layer?.excluded) {
		for (let y = at.y; y < at.y + side; y++) for (let x = at.x; x < at.x + side; x++) if (layer.excluded[`${x},${y}`]) return true;
	}
	return false;
}
function closed(kind) {
	return kind === "ledge" || kind === "cliff" || kind === "ask";
}
function spansRelief(relief, at, side) {
	if (spansExcluded(relief, at, side)) return true;
	if (side === 1) return false;
	const { edges } = relief;
	const right = at.x + side - 1, bottom = at.y + side - 1;
	for (let y = at.y; y <= bottom; y++) for (let x = at.x; x <= right; x++) {
		if (x < right && closed(edges[`${x},${y},E`])) return true;
		if (y < bottom && closed(edges[`${x},${y},S`])) return true;
	}
	return false;
}
var east = 1;
var south = 2;
var west = 4;
var north = 8;
var outside = 256;
var straddles = 512;
var both = (directions) => directions | directions << 4;
function flag(kind, direction, reverse) {
	if (!kind) return 0;
	if (closed(kind) || kind === (reverse ? "forward" : "back")) return direction;
	return kind === "steep" ? direction << 4 : 0;
}
function anchor(edges, x, y, side) {
	let bits = 0;
	for (let j = y; j < y + side; j++) for (let i = x; i < x + side; i++) bits |= flag(edges[`${i},${j},E`], east, false) | flag(edges[`${i - 1},${j},E`], west, true) | flag(edges[`${i},${j},S`], south, false) | flag(edges[`${i},${j - 1},S`], north, true);
	return bits;
}
function step(mask, from, to) {
	const dx = to.x - from.x, dy = to.y - from.y;
	if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return "blocked";
	const h = dx > 0 ? east : dx < 0 ? west : 0;
	const v = dy > 0 ? south : dy < 0 ? north : 0;
	let bits = mask(from.x, from.y) & both(h | v);
	if (h && v) {
		const across = mask(to.x, from.y), along = mask(from.x, to.y);
		if ((across | along) & outside) return "blocked";
		bits |= across & both(v) | along & both(h);
	}
	return bits & 15 ? "blocked" : bits ? "difficult" : "open";
}
function reliefStep(relief, from, to, side = 1) {
	if (!relief) return "open";
	if (spansRelief(relief, to, side)) return "blocked";
	return step((x, y) => spansExcluded(relief, {
		x,
		y
	}, side) ? outside : anchor(relief.edges, x, y, side), from, to);
}
/** Apply each marked feature to the top-left positions of figures touching
* it. The search can then check the entire footprint in constant time even
* for an 8 × 8 mover on a 200 × 200 board. */
function compileRelief(relief, grid, side) {
	if (!relief) return;
	const { edges, bounds, excluded } = relief;
	const keys = Object.keys(edges);
	if (!keys.length && !bounds && !excluded) return;
	const { cols, rows } = grid;
	const flags = new Uint16Array(cols * rows);
	function cover(x, y, bits, dx = 0, dy = 0) {
		if (!bits) return;
		const left = Math.max(0, x + dx + 1 - side), right = Math.min(x, cols - side);
		const top = Math.max(0, y + dy + 1 - side), bottom = Math.min(y, rows - side);
		for (let j = top; j <= bottom; j++) for (let i = left; i <= right; i++) flags[j * cols + i] |= bits;
	}
	for (const key of keys) {
		const kind = edges[key];
		const [col, row, direction] = key.split(",");
		const x = Number(col), y = Number(row);
		const dx = direction === "E" ? 1 : 0, dy = 1 - dx;
		cover(x, y, flag(kind, dx ? east : south, false));
		cover(x + dx, y + dy, flag(kind, dx ? west : north, true));
		if (side > 1 && closed(kind)) cover(x, y, straddles, dx, dy);
	}
	if (bounds) {
		const right = bounds.x + bounds.width, bottom = bounds.y + bounds.height;
		for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (x < bounds.x || x + side > right || y < bounds.y || y + side > bottom) flags[y * cols + x] |= outside;
	}
	if (excluded) for (const key of Object.keys(excluded)) {
		const [x, y] = key.split(",");
		cover(Number(x), Number(y), outside);
	}
	const mask = (x, y) => flags[y * cols + x];
	return {
		blocked: (key) => !!(flags[key] & 768),
		step: (from, to) => step(mask, from, to)
	};
}
// packages/shared/src/table/terrain.ts
var material = z.enum([
	"wall",
	"door",
	"window"
]);
var strictness = z.enum([
	"block",
	"warn",
	"off"
]);
var coordinate = z.number().min(0).max(200);
var point$1 = z.strictObject({
	x: coordinate,
	y: coordinate
});
var index$2 = z.int().min(0);
var line = {
	material,
	closed: z.boolean().optional()
};
var brush = z.strictObject({
	x: index$2,
	y: index$2
});
z.strictObject({
	from: point$1,
	to: point$1,
	kind: material,
	closed: z.boolean().optional()
}).refine((w) => (w.from.x !== w.to.x || w.from.y !== w.to.y) && (w.kind === "wall" ? w.closed == null : w.closed != null));
function wallPaths(walls) {
	const lines = {
		wall: "",
		door: "",
		window: "",
		open: "",
		posts: "",
		count: walls.length
	};
	const xy = (x, y) => +x.toFixed(3) + " " + +y.toFixed(3);
	for (const { from, to, kind, closed } of walls) {
		const type = kind === "door" && !closed ? "open" : kind;
		lines[type] += "M" + xy(from.x, from.y) + "L" + xy(to.x, to.y);
		if (kind !== "door") continue;
		const dx = to.x - from.x, dy = to.y - from.y;
		const scale = Math.min(.12 / Math.hypot(dx, dy), .2);
		for (const { x, y } of [from, to]) lines.posts += "M" + xy(x - dy * scale, y + dx * scale) + "l" + xy(dy * 2 * scale, -dx * 2 * scale);
	}
	return lines;
}
var terrainChange = z.discriminatedUnion("kind", [
	z.strictObject({
		kind: z.literal("relief"),
		relief: reliefSchema
	}),
	z.strictObject({
		kind: z.literal("draw"),
		points: z.array(point$1).min(2).max(256),
		...line
	}),
	z.strictObject({
		kind: z.literal("edit"),
		index: index$2,
		...line
	}),
	z.strictObject({
		kind: z.literal("remove"),
		index: index$2
	}),
	z.strictObject({
		kind: z.literal("brush"),
		points: z.array(brush).min(1).max(2e3),
		radius: index$2.max(5),
		difficult: z.boolean()
	}),
	z.strictObject({
		kind: z.literal("rules"),
		alternating: z.boolean(),
		strictness
	}),
	z.strictObject({ kind: z.literal("reset") })
]);
// packages/shared/src/table/youtube.ts
var videoId = z.string().length(11).regex(/^[A-Za-z0-9_-]{11}$/);
var youtubeTrack = z.object({
	videoId,
	start: z.number().int().min(0).max(0x7fffffff)
});
var maxLightRange = 2e3;
var index$1 = z.int().nonnegative();
var feet = index$1.max(maxLightRange);
var light = z.strictObject({
	at: z.strictObject({
		x: index$1,
		y: index$1
	}),
	bright: feet,
	dim: feet
}).refine((source) => source.bright <= source.dim && source.dim > 0);
var lighting = z.strictObject({
	ambient: z.enum([
		"bright",
		"dim",
		"dark"
	]),
	sources: z.array(light).max(64),
	darkvision: z.record(z.uuid(), feet)
});
var maxCellPx = 32768;
var axis = z.int().min(1).max(200);
var grid = z.object({
	cols: axis,
	rows: axis,
	cellPx: z.number().min(1).max(maxCellPx),
	printedFeet: z.number().positive().optional(),
	offsetX: z.number().min(0).max(32768),
	offsetY: z.number().min(0).max(32768),
	color: z.string().regex(/^#[0-9a-f]{6}$/i),
	opacity: z.number().min(0).max(1),
	thickness: z.number().min(.5).max(5)
}).refine(({ cellPx, printedFeet }) => {
	if (printedFeet === void 0) return true;
	const pitch = cellPx * (printedFeet / 5);
	return pitch >= 1 - Number.EPSILON && pitch <= 32768 * (1 + Number.EPSILON);
});
var defaultGrid = {
	cols: 16,
	rows: 9,
	cellPx: 100,
	offsetX: 0,
	offsetY: 0,
	color: "#ffffff",
	opacity: .2,
	thickness: 1
};
var colors = [
	"#68dcca",
	"#84b7ff",
	"#c69aff",
	"#f694bc",
	"#ff8869",
	"#f4c565",
	"#b7d876",
	"#e0d5c0"
];
var cell = z.object({
	x: z.int().min(0).lt(200),
	y: z.int().min(0).lt(200)
});
var inBounds = ({ x, y }, grid) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < grid.cols && y < grid.rows;
var length = z.int().min(1).max(999);
var area = z.object({
	kind: z.enum([
		"cone",
		"cube",
		"sphere",
		"cylinder",
		"line"
	]),
	origin: z.object({
		x: z.int().min(0).max(200),
		y: z.int().min(0).max(200)
	}),
	size: length,
	width: length,
	angle: z.number().min(0).lt(360)
});
var reach = z.int().min(0).max(999).optional();
function coord({ x, y }) {
	let column = "";
	for (let n = x + 1; n > 0; n = Math.floor((n - 1) / 26)) column = String.fromCharCode(65 + (n - 1) % 26) + column;
	return column + (y + 1);
}
var sameCell = (a, b) => a.x === b.x && a.y === b.y;
var jpeg = z.string().regex(/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/);
var imageHash = z.string().regex(/^[0-9a-f]{64}$/);
var nickname = z.string().trim().min(1).max(32).regex(/^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+$/u);
var sheetSource = z.strictObject({
	nickname,
	exportedAt: z.int().nonnegative(),
	character: z.string().min(1).max(1048576)
});
var proof = z.strictObject({
	hero: z.uuid(),
	characterId: id$1,
	key: z.string().regex(/^[a-f0-9]{48}$/)
});
var look = z.object({
	speed: z.int().min(0).max(999),
	name: z.string().trim().min(1).max(32),
	color: z.enum(colors),
	portrait: jpeg.max(16e4).nullable().optional()
});
var stats = z.object({
	creature: creature.optional(),
	ac: z.int().min(0).max(999).nullable(),
	note: z.string().trim().max(400)
});
var id = z.uuid();
var resolution = z.strictObject({
	mode: mode$2,
	private: z.boolean().optional()
});
var abilityAim = z.strictObject({
	label: z.string().trim().min(1).max(120),
	range: spellRange.optional(),
	targets: z.array(id).max(128),
	area: area.optional()
});
var revision = z.int().nonnegative();
var fraction = z.number().min(0).max(1);
var camera = z.strictObject({
	x: fraction,
	y: fraction,
	zoom: z.number().min(1).max(8),
	follow: z.literal(true).optional()
}).refine((c) => !c.follow || c.x === .5 && c.y === .5 && c.zoom > 1);
var location$1 = z.object({
	name: z.string().trim().min(1).max(48),
	music: youtubeTrack.nullable()
});
var calibration = z.object({
	asset: imageHash,
	grid,
	revision
});
var sceneForm = location$1.extend({
	map: jpeg.max(35e5).optional(),
	calibration: calibration.optional()
});
var singleMap = (form) => !(form.map && form.calibration);
z.discriminatedUnion("type", [
	z.object({
		type: z.literal("checkRoute"),
		id,
		at: cell,
		waypoints: z.array(cell).max(12),
		revision,
		initiativeRevision: revision,
		preview: z.object({
			path: z.array(cell).max(200 ** 2),
			cost: z.int().nonnegative()
		})
	}),
	z.object({
		type: z.literal("terrain"),
		change: terrainChange,
		revision,
		mapRevision: revision
	}),
	z.object({
		type: z.literal("lighting"),
		revision,
		lighting
	}),
	z.object({
		type: z.literal("camera"),
		camera: camera.nullable(),
		revision
	}),
	z.object({
		type: z.literal("drag"),
		id: id.nullable()
	}),
	z.object({
		type: z.literal("signal"),
		points: z.array(cell).min(1).max(24)
	}),
	z.object({
		type: z.literal("collectInitiative"),
		revision
	}),
	z.object({
		type: z.literal("finishInitiative"),
		call: id,
		revision,
		start: z.boolean()
	}),
	z.object({
		type: z.literal("initiativeRoll"),
		call: id,
		id,
		previous: id.nullable(),
		roll: initiativeInput
	}),
	z.object({
		type: z.literal("delay"),
		id,
		after: id,
		revision
	}),
	groupCommand,
	z.object({
		type: z.literal("mark"),
		change: markChange,
		revision,
		mapRevision: revision
	}),
	rollCommand,
	sceneForm.extend({ type: z.literal("createScene") }).refine(singleMap),
	sceneForm.extend({
		type: z.literal("updateScene"),
		id
	}).refine(singleMap),
	z.object({
		type: z.literal("selectScene"),
		id
	}),
	z.object({
		type: z.literal("showScene"),
		id
	}),
	z.object({
		type: z.literal("deleteScene"),
		id
	}),
	z.object({
		type: z.literal("undo"),
		id
	}),
	z.object({
		type: z.literal("copyScene"),
		id
	}),
	z.object({
		type: z.literal("reorderScene"),
		before: id,
		after: id
	}),
	z.object({
		type: z.literal("login"),
		key: z.string().length(48)
	}),
	z.object({
		type: z.literal("recover"),
		profile: heroProfile.optional()
	}),
	z.object({ type: z.literal("cancelRecovery") }),
	z.object({
		type: z.literal("transfer"),
		id,
		pin: z.string().regex(/^\d{6}$/)
	}),
	z.object({
		type: z.literal("updateProfile"),
		id,
		revision,
		healthRevision: revision,
		slotRevision: revision,
		profile: heroProfile,
		character: sheetSource.shape.character.optional()
	}),
	z.object({
		type: z.literal("reward"),
		id,
		revision,
		xp: balance,
		gp: balance
	}),
	z.object({
		type: z.literal("inventory"),
		id,
		revision,
		inventory,
		money,
		profile: heroProfile.optional(),
		healthRevision: revision.optional(),
		slotRevision: revision.optional()
	}),
	z.object({
		type: z.literal("curtain"),
		closed: z.boolean()
	}),
	look.extend({
		type: z.literal("join"),
		code: z.string().regex(/^\d{4}$/),
		profile: heroProfile.optional(),
		source: sheetSource.optional(),
		emblem: classEmblem.optional()
	}),
	z.object({
		type: z.literal("returnHero"),
		code: z.string().regex(/^\d{4}$/),
		nickname,
		borrow: z.boolean().optional(),
		proof: proof.optional()
	}),
	look.extend({
		type: z.literal("addHero"),
		at: cell,
		reach
	}),
	look.extend({
		type: z.literal("add"),
		...stats.shape,
		reach,
		hp: z.int().min(1).max(healthLimit).nullable(),
		at: cell,
		hidden: z.boolean(),
		count: z.int().min(1).max(12).optional(),
		start: z.boolean().optional(),
		reveal: reveal.optional(),
		dossier: dossier.optional(),
		figure: figure.optional()
	}),
	look.extend({
		type: z.literal("edit"),
		id,
		stats: stats.optional(),
		reach,
		figureRevision: revision.optional()
	}),
	z.object({
		type: z.literal("health"),
		id,
		revision,
		change: healthChange,
		deathSaves: deathSaves.optional(),
		showDamage: z.literal(true).optional()
	}),
	z.object({
		type: z.literal("inspiration"),
		id,
		revision,
		active: z.boolean()
	}),
	z.object({
		type: z.literal("slots"),
		id,
		revision,
		change: slotChange
	}),
	z.object({
		...resolution.shape,
		type: z.literal("creatureAttack"),
		id,
		revision,
		initiativeRevision: revision,
		attack: z.int().min(0).max(23),
		target: id,
		healthRevision: revision
	}),
	z.object({
		type: z.literal("act"),
		id,
		operation: id,
		revision,
		initiativeRevision: revision.nullable(),
		actionRevision: revision,
		slotRevision: revision,
		request: actRequest,
		aim: resolution.extend({ target: id }).optional(),
		abilityAim: abilityAim.optional()
	}),
	z.object({
		type: z.literal("adjust"),
		id,
		revision,
		change: z.discriminatedUnion("kind", [
			z.strictObject({
				kind: z.literal("counter"),
				resource: id$1,
				delta: z.union([z.literal(1), z.literal(-1)])
			}),
			z.strictObject({
				kind: z.literal("pact"),
				delta: z.union([z.literal(1), z.literal(-1)])
			}),
			z.strictObject({ kind: z.literal("endConcentration") }),
			z.strictObject({ kind: z.literal("endRage") })
		])
	}),
	z.object({
		type: z.literal("cast"),
		id,
		operation: id,
		revision,
		initiativeRevision: revision.nullable(),
		actionRevision: revision,
		slotRevision: revision,
		request: castRequest,
		range: spellRange.optional(),
		targets: z.array(id).max(128),
		area: area.optional(),
		label: z.string().trim().min(1).max(120),
		resolve: resolution.optional()
	}),
	z.object({
		type: z.literal("resolveCast"),
		operation: id,
		show: z.boolean(),
		revision
	}),
	z.object({
		type: z.literal("defeat"),
		id,
		defeated: z.boolean()
	}),
	z.object({
		type: z.literal("action"),
		id,
		revision,
		initiativeRevision: revision,
		change: actionChange
	}),
	z.object({
		type: z.literal("move"),
		id,
		at: cell,
		from: cell,
		turn: id.nullable(),
		override: z.boolean().optional(),
		waypoints: z.array(cell).max(12).optional(),
		confirmRange: z.boolean().optional(),
		revision: revision.optional(),
		initiativeRevision: revision.optional(),
		relocate: z.boolean().optional(),
		preview: z.object({
			path: z.array(cell).max(200 ** 2),
			cost: z.int().nonnegative(),
			risk: z.boolean()
		}).optional()
	}),
	z.object({
		type: z.literal("opportunities"),
		enabled: z.boolean()
	}),
	z.object({
		type: z.literal("area"),
		area: area.nullable(),
		revision
	}),
	z.object({
		type: z.literal("fog"),
		mask: z.string().min(1).max(Math.ceil(200 ** 2 / 4)).nullable(),
		revision,
		mapRevision: revision
	}),
	z.object({
		type: z.literal("cancelMove"),
		id,
		request: id
	}),
	z.object({
		type: z.literal("resolveMove"),
		request: id,
		reactions: z.array(id).max(200 ** 2)
	}),
	z.object({
		type: z.literal("hide"),
		id,
		hidden: z.boolean()
	}),
	z.object({
		type: z.literal("figure"),
		id,
		revision,
		figure
	}),
	z.object({
		type: z.literal("reveal"),
		id,
		revision,
		reveal,
		dossier: dossier.optional()
	}),
	z.object({
		type: z.literal("remove"),
		id
	}),
	z.object({
		type: z.literal("turn"),
		id: id.nullable(),
		revision: revision.nullable().optional(),
		remove: z.array(id).max(200 ** 2).optional()
	}),
	z.object({
		type: z.literal("advance"),
		id,
		revision
	}),
	z.object({
		type: z.literal("initiative"),
		revision,
		order: z.array(id).min(1).max(200 ** 2),
		scores: z.record(id, z.int().min(-999).max(999))
	}),
	z.object({
		type: z.literal("present"),
		caption: z.string().trim().max(80),
		image: z.union([
			jpeg.max(35e5),
			z.strictObject({
				id,
				portrait: imageHash
			}),
			z.strictObject({ current: imageHash })
		]).nullable()
	}),
	z.object({
		type: z.literal("invite"),
		open: z.boolean()
	}),
	z.object({
		type: z.literal("selectAddress"),
		origin: z.string().min(1).max(256)
	}),
	z.object({ type: z.literal("startSession") }),
	z.object({ type: z.literal("finishSession") }),
	z.object({ type: z.literal("withdraw") }),
	z.object({
		type: z.literal("chooseHero"),
		hero: id.nullable()
	}),
	z.object({
		type: z.literal("decide"),
		request: id,
		accept: z.boolean(),
		hero: id.optional()
	}),
	z.object({
		type: z.literal("revoke"),
		id
	}),
	z.object({
		type: z.literal("reseat"),
		id,
		hero: id
	}),
	z.object({
		type: z.literal("map"),
		image: jpeg.max(35e5).nullable()
	}),
	calibration.extend({ type: z.literal("calibrate") })
]).and(z.object({ context: id.optional() }));
// packages/web/src/mode.ts
/** `/gm`, `/play`, `/display` (ТЗ, раздел 8); `/j/<code>` is the QR join link and opens the player mode. */
function modeFromPath(pathname) {
	switch (pathname.split("/").filter(Boolean)[0]) {
		case "gm": return "gm";
		case "play":
		case "j": return "play";
		case "display": return "display";
		default: return "home";
	}
}
// packages/web/src/table/DisplaySequence.ts
/** No inference from a die face, damage amount, AC or save DC. The server
* alone decides whether an attack hit, how much landed and who can see it. */
function sequence(event) {
	const frames = [];
	if (event.private) return frames;
	const { results, shared } = event;
	if (event.undone) {
		frames.push({
			kind: "undone",
			targets: results,
			duration: results.length > 1 ? 4e3 : 2800
		});
		return frames;
	}
	for (const target of results) {
		const { attack, hit, critical, save, saved, damage, healing, applied } = target;
		const targets = [target];
		if (attack || hit !== void 0) frames.push({
			kind: "attack",
			targets,
			roll: attack,
			duration: 3700,
			verdict: hit === void 0 ? void 0 : !hit ? "miss" : critical ? "critical" : "hit"
		});
		if (hit === false) continue;
		if (save || saved !== void 0) frames.push({
			kind: "save",
			targets,
			roll: save,
			duration: save ? 3300 : 2400,
			verdict: saved === void 0 ? void 0 : saved ? "saved" : "failed"
		});
		if (!shared && (damage || healing || applied !== void 0)) frames.push({
			kind: healing ? "healing" : "damage",
			targets,
			roll: healing ?? damage,
			duration: 4100
		});
	}
	if (shared) frames.push({
		kind: "damage",
		targets: results,
		roll: shared,
		duration: results.length > 2 ? 6e3 : 4800
	});
	return frames;
}
/** Prune only upcoming steps. Rebuilding the entire timeline from a
* shortened target list would skip someone's save if a previous target hid.
* An undo replaces the remaining steps, even an impact currently on screen. */
function schedule(previous, events, incoming, now) {
	const allowed = new Map(events.map((event) => [event.id, event]));
	const queue = [];
	let until = now;
	for (const frame of previous) {
		const event = allowed.get(frame.event.id);
		if (!event || frame.until <= now || event.id === incoming?.id) continue;
		const targets = frame.targets.filter((t) => event.results.includes(t));
		if (frame.targets.length && !targets.length) continue;
		until += Math.min(frame.duration, frame.until - now);
		queue.push({
			...frame,
			targets,
			event,
			until
		});
	}
	if (incoming) for (const frame of sequence(incoming)) {
		until += frame.duration;
		queue.push({
			...frame,
			event: incoming,
			until
		});
	}
	return queue;
}
// packages/web/src/table/DisplayFeed.ts
var feeds = /* @__PURE__ */ new WeakMap();
var empty$1 = () => ({
	session: {},
	events: [],
	received: /* @__PURE__ */ new Map(),
	queue: []
});
var limit = 24;
/** One inbox per socket and projection. React may batch two views even
* though a combat event is sent in only one of them. Keep it off the wire,
* out of saved characters and isolated from the GM's other projections. */
function inbox(role) {
	let scene;
	let feed = empty$1();
	return (view) => {
		const closed = !view || role !== "gm" && (view.paused || view.curtain || view.presentation || view.fogged);
		const active = role === "gm" ? view?.activeId ?? view?.locationId : view?.locationId;
		if (closed || scene !== active) feed = empty$1();
		scene = active;
		if (closed) {
			if (view) feeds.set(view, feed);
			return;
		}
		if (!feed.events.length && !view.outcome) {
			feeds.set(view, feed);
			return;
		}
		const visible = new Set(view.tokens.filter((t) => !t.hidden).map((t) => t.id));
		function allowed(event) {
			if (role === "gm") return [event];
			if (role === "display" && event.private || !visible.has(event.actor)) return [];
			const results = event.results.filter((target) => visible.has(target.id));
			if (results.length === event.results.length) return [event];
			return results.length ? [{
				...event,
				results
			}] : [];
		}
		const incoming = view.outcome;
		let events = feed.events.flatMap(allowed);
		let added;
		if (incoming) {
			const prior = events.find((item) => item.id === incoming.id);
			if (!prior || incoming.undone && !prior.undone) {
				[added] = allowed(incoming);
				events = events.filter((item) => item.id !== incoming.id);
				if (added) events.push(added);
				if (events.length > limit) {
					const now = Date.now();
					const playing = new Set(feed.queue.filter((frame) => frame.until > now).map((frame) => frame.event.id));
					events = events.filter((event, i) => i >= events.length - limit || playing.has(event.id));
				}
			}
		}
		if (events.length !== feed.events.length || events.some((event, i) => event !== feed.events[i])) {
			const now = Date.now();
			const received = new Map(events.map((event) => [event.id, event === added ? now : feed.received.get(event.id) ?? now]));
			const queue = role === "display" ? schedule(feed.queue, events, added, now) : [];
			feed = {
				session: feed.session,
				events,
				received,
				queue
			};
		}
		feeds.set(view, feed);
	};
}
function createCombatFeeds(role) {
	const primary = inbox(role);
	const preview = inbox("display");
	return (view) => {
		primary(view);
		if (role === "gm") preview(view.curtain || view.presentation ? void 0 : view.live ?? view.preview);
	};
}
function combatFeed(view) {
	if (!feeds.has(view)) createCombatFeeds(view.activeId ? "gm" : view.self ? "play" : "display")(view);
	return feeds.get(view) ?? empty$1();
}
// packages/web/sheet/operation.ts
/** UUID v4 for table operations, also on LAN HTTP where randomUUID is unavailable. */
function operationId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(16));
	bytes[6] = bytes[6] & 15 | 64;
	bytes[8] = bytes[8] & 63 | 128;
	const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
	return [
		hex.slice(0, 8),
		hex.slice(8, 12),
		hex.slice(12, 16),
		hex.slice(16, 20),
		hex.slice(20)
	].join("-");
}
// packages/web/src/table/player-seat.ts
function playerSeatKey(character, origin) {
	if (character === void 0) return "rehearsal.play";
	return origin ? "sheet.remote.v1." + encodeURIComponent(origin) + "." + character : "sheet.seat.v1." + character;
}
var database = "dnd-vtt-player";
var store = "seats";
var writes = /* @__PURE__ */ new Map();
var valid$1 = (value) => typeof value === "string" && /^[a-f0-9]{48}$/.test(value) ? value : "";
function access(name, value) {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(database, 1);
		let finished = false;
		let transaction;
		const finish = (result) => {
			if (finished) return;
			finished = true;
			clearTimeout(timeout);
			transaction?.db.close();
			if (result === void 0) reject(new Error(msg("Недоступно хранилище игрока.")));
			else resolve(result);
		};
		const timeout = setTimeout(() => {
			try {
				transaction?.abort();
			} catch {}
			finish();
		}, 1500);
		request.onblocked = request.onerror = () => finish();
		request.onupgradeneeded = () => request.result.createObjectStore(store);
		request.onsuccess = () => {
			const db = request.result;
			if (finished) return db.close();
			try {
				transaction = db.transaction(store, value === void 0 ? "readonly" : "readwrite");
				transaction.onabort = () => finish();
				const seats = transaction.objectStore(store);
				if (value === void 0) {
					const entry = seats.get(name);
					transaction.oncomplete = () => finish(valid$1(entry.result));
				} else {
					if (value) seats.put(value, name);
					else seats.delete(name);
					transaction.oncomplete = () => finish("");
				}
			} catch {
				db.close();
				finish();
			}
		};
	});
}
async function protectStorage() {
	try {
		await navigator.storage?.persist?.();
	} catch {}
}
function savePlayerSeat(name, key) {
	if (key) protectStorage();
	try {
		localStorage.setItem(name, key);
	} catch {}
	const save = (writes.get(name) ?? Promise.resolve()).then(async () => {
		try {
			await access(name, key);
			if (localStorage.getItem(name) === key) localStorage.removeItem(name);
		} catch {}
	});
	writes.set(name, save);
	save.then(() => {
		if (writes.get(name) === save) writes.delete(name);
	});
	return save;
}
async function loadPlayerSeat(name) {
	await writes.get(name);
	try {
		const previous = localStorage.getItem(name);
		if (previous !== null) {
			const key = valid$1(previous);
			savePlayerSeat(name, key);
			return key;
		}
	} catch {}
	try {
		return await access(name);
	} catch {
		return "";
	}
}
// packages/web/src/table/saved-seats.ts
var index = "sheet.return.v1";
var secret = (record) => index + "." + record;
var normalize = (value) => value.trim().normalize("NFKC").toLowerCase();
function savedSeats(nickname) {
	try {
		const parsed = JSON.parse(localStorage.getItem(index) ?? "[]");
		if (!Array.isArray(parsed)) return [];
		return parsed.filter((row) => row && typeof row.record === "string" && typeof row.hero === "string" && typeof row.name === "string" && typeof row.characterId === "string" && typeof row.nickname === "string" && typeof row.campaign === "string" && (!nickname || normalize(nickname) === normalize(row.nickname)));
	} catch {
		return [];
	}
}
async function proofFor(row) {
	const key = await loadPlayerSeat(secret(row.record));
	return key ? {
		key,
		hero: row.hero,
		characterId: row.characterId
	} : void 0;
}
// packages/web/src/table/ru.ts
var ru = {
	incapacitated: msg("Герой недееспособен. Действия и реакции недоступны."),
	object: msg("Предмет"),
	interact: msg("Взаимодействие с предметом без траты действия"),
	restoreInteract: msg("Вернуть взаимодействие с предметом"),
	readyAction: msg("Подготовка"),
	readyHint: msg("Объявите действие и условие мастеру. Исполнение потребует реакции."),
	releaseAction: msg("Выполнить"),
	releaseHint: msg("Условие выполнено. Потратить реакцию на подготовленное действие."),
	released: msg("Выполнено"),
	noReaction: msg("Нет реакции"),
	freeInteraction: msg("Свободно"),
	grantInspiration: msg("Дать Вдохновение"),
	revokeInspiration: msg("Снять Вдохновение"),
	spendInspiration: msg("Потратить Вдохновение"),
	inspirationGM: msg("Вдохновение выдаёт мастер. Когда звезда загорится, нажмите её, чтобы потратить Вдохновение."),
	inspirationHint: msg("Преимущество для одной атаки, проверки или спасброска. Выберите преимущество при броске."),
	duplicateHero: msg("Этот герой уже за столом. Попросите мастера передать его на этот телефон."),
	differentBuild: msg("На телефоне другой лист или другая версия героя. Загрузите тот же лист и снова покажите мастеру код."),
	spendingConflict: msg("Сверьте уровень, хиты и лимиты. Новые параметры не позволяют сохранить текущие ресурсы героя."),
	fit: msg("Часть миниатюр или область выходит за край. Перенесите их внутрь новой сетки либо подготовьте карту в отдельной локации."),
	title: msg("Стол ГМа"),
	scene: msg("Каменная переправа"),
	custom: msg("Своя карта"),
	gm: msg("Мастер"),
	display: msg("Экран стола"),
	play: msg("Игрок"),
	online: msg("В сети"),
	connecting: msg("Подключение…"),
	offline: msg("Связь прервана. Возвращаемся за стол…"),
	close: msg("Закрыть"),
	openGM: msg("Для входа откройте окно приложения DndVtt на компьютере мастера, введите M и нажмите Enter. В режиме разработки откройте личную ссылку из терминала."),
	openTV: msg("В окне мастера нажмите «Открыть ТВ»."),
	invite: msg("Пригласить"),
	enter: msg("Войти в игру"),
	invitation: msg("Вход за стол"),
	code: msg("Код комнаты"),
	qr: msg("Сканируйте QR камерой телефона"),
	joinHint: msg("Подключитесь к Wi-Fi мастера и введите код с общего экрана."),
	start: msg("Открыть вход"),
	stop: msg("Закрыть вход"),
	hideQR: msg("Закрыть вход и убрать QR с ТВ"),
	players: msg("Игроки"),
	everyone: msg("На карте"),
	name: msg("Имя"),
	hero: msg("Герой"),
	createHero: msg("Герой без телефона"),
	atPC: msg("У мастера"),
	heroHint: msg("Управляйте героем с ПК. Чтобы передать его на телефон, нажмите на ключ рядом с именем героя."),
	add: msg("Добавить существо"),
	create: msg("Поставить на карту"),
	edit: msg("Изменить"),
	save: msg("Сохранить"),
	look: msg("Облик героя"),
	portrait: msg("Загрузить портрет"),
	change: msg("Другой портрет"),
	clear: msg("Убрать портрет"),
	color: msg("Цвет рамки"),
	zoom: msg("Масштаб"),
	crop: msg("Сдвиньте фото внутри круга"),
	colors: [
		msg("Бирюзовый"),
		msg("Голубой"),
		msg("Сиреневый"),
		msg("Розовый"),
		msg("Коралловый"),
		msg("Золотой"),
		msg("Салатовый"),
		msg("Серебристый")
	],
	hp: msg("Хиты"),
	ac: msg("КД"),
	note: msg("Заметка мастера"),
	hide: msg("Скрыть"),
	show: msg("Показать"),
	ambush: msg("Скрыть от игроков"),
	turn: msg("Передать ход"),
	who: msg("Ходит"),
	free: msg("Свободное движение"),
	yourTurn: msg("Ваш ход"),
	remove: msg("Удалить"),
	confirm: msg("Удалить с карты?"),
	kick: msg("Телефон отключится от стола."),
	cancel: msg("Отмена"),
	move: msg("Переместить"),
	phoneHint: msg("Коснитесь клетки для маршрута. Удерживайте, чтобы указать её группе."),
	speed: msg("Скорость, фт за ход"),
	speedLock: msg("Во время боя скорость меняет мастер."),
	feet: msg("фт"),
	left: msg("Осталось"),
	after: msg("Останется"),
	missing: msg("Не хватает"),
	dragging: msg("Мастер перемещает вашего героя. Дождитесь окончания перемещения и повторите ход."),
	range: msg("Не хватает движения."),
	blocked: msg("Нет прохода к этой клетке."),
	stale: msg("Данные изменились. Проверьте текущее состояние и повторите действие."),
	override: msg("Перенести вручную"),
	restart: msg("Обновить ход"),
	details: msg("Хиты, КД, досягаемость и заметка"),
	count: msg("Количество"),
	startCombat: msg("Начать бой"),
	endCombat: msg("Завершить бой"),
	ambushStart: msg("Показать группу и начать бой"),
	firstTurn: msg("Ход получит моб на выбранной клетке."),
	freeHint: msg("Вне боя движение не расходуется."),
	reach: msg("Доступные клетки подсвечены."),
	speedShort: msg("Скорость"),
	overview: msg("Вся карта"),
	closer: msg("Приблизить"),
	gmHint: msg("Перетащите миниатюру или выберите её и нажмите на клетку."),
	cellHint: msg("Выберите клетку или перетащите на неё портрет моба с компьютера."),
	waiting: msg("Сейчас ход другого участника"),
	loadMap: msg("Загрузить карту"),
	map: msg("Карта"),
	resetMap: msg("Вернуть переправу"),
	mapHint: msg("Поле 16 × 9. Края изображения за рамкой обрежутся. Всю карту увидят игроки."),
	draftMap: msg("Поле 16 × 9. Игроки увидят эту карту, когда вы откроете локацию."),
	duplicateScene: msg("Локация с таким названием уже есть."),
	sceneChanged: msg("Локация изменилась. Проверьте карту перед действием."),
	party: msg("Состав группы и параметры героев меняются на игровой карте."),
	useMap: msg("Показать всем"),
	original: msg("Переправа"),
	newMob: msg("Создать вручную"),
	noOne: msg("Выберите клетку и добавьте моба. Игроки войдут по QR-коду."),
	badImage: msg("Не удалось открыть изображение. Выберите JPG, PNG или WebP до 20 МБ."),
	paused: msg("Игра на паузе. Дождитесь возвращения к карте."),
	pending: msg("Сначала нужно подтвердить или отменить перемещение."),
	pin: msg("Код недействителен. Сверьте цифры или запросите новый код на телефоне."),
	invalid: msg("Проверьте поля и размер изображения."),
	access: msg("Это действие сейчас недоступно."),
	occupied: msg("Клетка занята. Выберите другую."),
	full: msg("За столом нет свободных мест."),
	login: msg("Место больше недоступно. Войдите снова."),
	wrongCode: msg("Проверьте код и убедитесь, что вход открыт. После 10 ошибок подождите минуту."),
	saveError: msg("Не удалось сохранить изменение на ПК мастера."),
	offlineHero: msg("Нет связи"),
	noNetwork: msg("Для входа с телефона подключите компьютер мастера и телефоны к одной сети Wi-Fi и снова откройте приглашение. Если сетевой адрес не появился, перезапустите стол."),
	tv: msg("Окон стола"),
	copy: msg("Создать копию")
};
// packages/web/src/table/connection.ts
modeFromPath(location.pathname);
var mode = "play";
/^\/j\/(\d{4})/.exec(location.pathname)?.[1];
var storageKey = "rehearsal.play";
var key = "";
function rememberWindow(value) {
	key = value;
	try {
		sessionStorage.setItem(storageKey, key);
	} catch {}
}
var tileSessions = /* @__PURE__ */ new WeakMap();
function tileSession(view) {
	return tileSessions.get(view);
}
var remoteTiles = /* @__PURE__ */ new WeakMap();
async function getTile(view, level, col, row, signal) {
	if (!view.art) return;
	const seat = remoteTiles.get(view);
	if (!seat) return;
	const url = (seat?.origin ?? "") + [
		"/api/table/tiles",
		view.art.id,
		level,
		col,
		row
	].join("/");
	const request = {
		headers: { Authorization: "Bearer " + (seat?.key ?? key) },
		cache: "no-store",
		credentials: "omit",
		redirect: "error",
		referrerPolicy: "no-referrer",
		signal
	};
	if (seat?.origin.startsWith("http:")) request.targetAddressSpace = ["127.0.0.1", "localhost"].includes(new URL(seat.origin).hostname) ? "loopback" : "local";
	const response = await fetch(url, request);
	if (response.ok) return response.blob();
	if (response.status >= 500) throw Error(msg("Не удалось загрузить фрагмент карты."));
}
function useTable(enabled = true, character = "", endpoint = "", attempt = 0) {
	const [view, setView] = useState();
	const [admission, setAdmission] = useState();
	const [pin, setPin] = useState();
	const [waiting, setWaiting] = useState();
	const [status, setStatus] = useState("connecting");
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const hero = view?.self ? view.tokens.find((t) => t.id === view.self) : void 0;
	useEffect(() => {
		setError((message) => message === ru.dragging ? "" : message);
	}, [
		hero?.id,
		hero?.x,
		hero?.y,
		view?.locationId
	]);
	useEffect(() => {
		if (error !== ru.dragging) return;
		const timer = window.setTimeout(() => setError((message) => message === ru.dragging ? "" : message), 5e3);
		return () => window.clearTimeout(timer);
	}, [error]);
	const images = useRef(/* @__PURE__ */ new Map());
	const socket = useRef(null);
	const expectReply = useRef(void 0);
	const after = useRef(void 0);
	const sending = useRef(false);
	useEffect(() => {
		setAdmission(void 0);
		if (!enabled || !endpoint) {
			setView(void 0);
			setPin(void 0);
			setWaiting(void 0);
			setStatus("connecting");
			setBusy(false);
			setError("");
			images.current.clear();
			return;
		}
		const origin = endpoint;
		const seat = playerSeatKey(character, origin);
		let credential = seat ? "" : key;
		const restored = seat && true ? loadPlayerSeat(seat).then((saved) => {
			credential = saved;
		}) : void 0;
		function remember(value) {
			credential = value;
			if (seat) savePlayerSeat(seat, value);
			else rememberWindow(value);
		}
		setView(void 0);
		setStatus("connecting");
		setError("");
		images.current.clear();
		let stopped = false;
		let attempts = 0;
		let timer;
		let timeout;
		let connected = false;
		let generation = 0;
		async function failure() {
			const failed = generation;
			sending.current = false;
			expectReply.current = void 0;
			clearTimeout(timeout);
			setPin(void 0);
			setWaiting(void 0);
			setStatus("offline");
			setBusy(false);
			after.current = void 0;
			if (restored) await restored;
			if (stopped || generation !== failed) return;
			if (connected || credential) timer = window.setTimeout(connect, Math.min(300 * 2 ** attempts++, 2500));
		}
		function connect() {
			generation++;
			clearTimeout(timer);
			clearTimeout(timeout);
			sending.current = false;
			expectReply.current = void 0;
			setPin(void 0);
			setWaiting(void 0);
			setBusy(false);
			after.current = void 0;
			let ws;
			try {
				ws = new WebSocket(origin.replace(/^http/, "ws") + "/api/table");
			} catch {
				setError(msg("Браузер заблокировал подключение. Проверьте доступ к локальной сети или используйте защищённый адрес стола."));
				failure();
				return;
			}
			socket.current = ws;
			const tileId = {};
			const receiveCombat = createCombatFeeds(mode);
			let awaitingApproval = false;
			function limit(ms) {
				clearTimeout(timeout);
				timeout = window.setTimeout(() => {
					if (stopped || socket.current !== ws) return;
					socket.current = null;
					ws.close();
					failure();
				}, ms);
			}
			let awaitingView = false;
			limit(connected || credential ? 1250 : 12e3);
			if (restored && !credential && !connected) restored.then(() => {
				if (socket.current === ws && credential && ws.readyState === WebSocket.CONNECTING) limit(1250);
			});
			expectReply.current = () => limit(connected ? 1500 : 4500);
			ws.onopen = async () => {
				if (restored) await restored;
				if (stopped || socket.current !== ws || ws.readyState !== WebSocket.OPEN) return;
				clearTimeout(timeout);
				setError("");
				setWaiting(void 0);
				if (credential) {
					awaitingView = true;
					limit(1500);
					ws.send(JSON.stringify({
						type: "login",
						key: credential
					}));
				} else {
					attempts = 0;
					setStatus("guest");
				}
			};
			ws.onmessage = (event) => {
				if (socket.current !== ws || ws.readyState !== WebSocket.OPEN) return;
				const message = JSON.parse(event.data);
				switch (message.type) {
					case "image":
						if (awaitingView) limit(1500);
						images.current.set(message.hash, message.data);
						break;
					case "view":
						if (awaitingView) clearTimeout(timeout);
						awaitingView = false;
						attempts = 0;
						connected = true;
						tileSessions.set(message.view, tileId);
						if (message.view.live) tileSessions.set(message.view.live, tileId);
						if (seat) remoteTiles.set(message.view, {
							origin,
							key: credential
						});
						receiveCombat(message.view);
						setView(message.view);
						setPin(void 0);
						setWaiting(void 0);
						setStatus("ready");
						break;
					case "reject":
						clearTimeout(timeout);
						awaitingView = false;
						sending.current = false;
						setWaiting(void 0);
						if (message.reason === "login") {
							connected = false;
							remember("");
							setAdmission(void 0);
							setView(void 0);
							setStatus("guest");
							images.current.clear();
						}
						setError(awaitingApproval && message.reason === "access" ? msg("Мастер отклонил заявку. Уточните у него, какое место выбрать.") : awaitingApproval && message.reason === "stale" ? msg("Место больше недоступно. Подайте новую заявку.") : message.reason === "code" ? ru.wrongCode : message.reason === "save" ? ru.saveError : ru[message.reason]);
						awaitingApproval = false;
						setBusy(false);
						after.current = void 0;
						break;
					case "ack":
						if (message.drag) break;
						if (message.key || awaitingView) {
							awaitingView = true;
							limit(1500);
						} else clearTimeout(timeout);
						sending.current = false;
						setPin(message.pin);
						awaitingApproval = !!message.waiting;
						setWaiting(message.waiting);
						if (message.key) remember(message.key);
						message.admission && message.key && message.id;
						const onSuccess = after.current;
						after.current = void 0;
						setBusy(false);
						setError("");
						onSuccess?.(message.id);
				}
			};
			ws.onclose = () => {
				if (stopped || socket.current !== ws) return;
				failure();
			};
		}
		function resume() {
			if (document.hidden) return;
			if (socket.current?.readyState !== WebSocket.OPEN || credential) {
				attempts = 0;
				socket.current?.close();
				setStatus("connecting");
				connect();
			}
		}
		function restorePage(event) {
			if (event.persisted) resume();
		}
		function disconnect() {
			setStatus("offline");
			setPin(void 0);
			setWaiting(void 0);
			socket.current?.close();
			clearTimeout(timeout);
			expectReply.current = void 0;
			sending.current = false;
			after.current = void 0;
			setBusy(false);
		}
		connect();
		window.addEventListener("offline", disconnect);
		window.addEventListener("online", resume);
		window.addEventListener("pageshow", restorePage);
		document.addEventListener("visibilitychange", resume);
		return () => {
			stopped = true;
			clearTimeout(timer);
			clearTimeout(timeout);
			window.removeEventListener("offline", disconnect);
			window.removeEventListener("online", resume);
			window.removeEventListener("pageshow", restorePage);
			expectReply.current = void 0;
			document.removeEventListener("visibilitychange", resume);
			socket.current?.close();
			socket.current = null;
		};
	}, [
		enabled,
		character,
		endpoint,
		attempt
	]);
	const send = (cmd, onSuccess) => {
		if (cmd.type === "drag") return;
		if (busy || sending.current || socket.current?.readyState !== WebSocket.OPEN || status !== "ready" && status !== "guest") return;
		sending.current = true;
		setError("");
		if (cmd.type === "recover" || cmd.type === "cancelRecovery") setPin(void 0);
		setBusy(true);
		after.current = onSuccess;
		expectReply.current?.();
		const requestId = status !== "ready" ? void 0 : cmd.type === "act" || cmd.type === "cast" ? cmd.operation : operationId();
		socket.current.send(JSON.stringify({
			...cmd,
			context: view?.locationId,
			requestId
		}));
	};
	return {
		view,
		status,
		send,
		busy,
		error,
		setError,
		images: images.current,
		pin,
		waiting,
		admission
	};
}
// packages/shared/src/table/address.ts
function local(host) {
	if (host === "localhost" || host === "127.0.0.1") return true;
	const parts = host.split(".");
	if (parts.length !== 4 || !parts.every((s) => /^(?:0|[1-9]\d{0,2})$/.test(s) && Number(s) <= 255)) return false;
	const [a, b] = parts.map(Number);
	return a === 10 || a === 192 && b === 168 || a === 172 && b >= 16 && b <= 31;
}
function domain(host) {
	const labels = host.split(".");
	return host.length <= 253 && labels.length > 1 && /^[a-z]/.test(labels.at(-1)) && labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
}
function parseAddress(input) {
	const value = input.trim();
	if (value.length > 512) return;
	const match = /^(?:(https?):\/\/)?([a-z0-9.-]+)(?::([1-9]\d{0,4}))?(.*)$/i.exec(value);
	if (!match) return;
	const scheme = match[1]?.toLowerCase();
	const host = match[2].toLowerCase();
	const port = match[3] ?? (scheme ? "" : "8080");
	if (Number(port) > 65535 || !(local(host) || scheme === "https" && domain(host))) return;
	const path = /^(?:\/|\/j\/(\d{4})|\/sheet\/\?code=(\d{4}))?$/.exec(match[4]);
	if (!path) return;
	const code = path[1] ?? path[2];
	try {
		const url = new URL((scheme ?? "http") + "://" + host + (port ? ":" + port : ""));
		if (url.hostname !== host) return;
		return code ? {
			origin: url.origin,
			code
		} : { origin: url.origin };
	} catch {
		return;
	}
}
// packages/web/sheet/TableAddress.tsx
function detector() {
	const { BarcodeDetector } = window;
	try {
		return BarcodeDetector && new BarcodeDetector({ formats: ["qr_code"] });
	} catch {
		return;
	}
}
function reader() {
	const canvas = document.createElement("canvas");
	let native = detector();
	let attempts = 0;
	return async (video) => {
		if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
		if (native && ++attempts % 4 !== 0) try {
			return (await native.detect(video))[0]?.rawValue;
		} catch {
			native = void 0;
		}
		const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
		const width = Math.round(scale * video.videoWidth), height = Math.round(scale * video.videoHeight);
		if (canvas.width !== width || canvas.height !== height) {
			canvas.width = width;
			canvas.height = height;
		}
		const ctx = canvas.getContext("2d", { willReadFrequently: true });
		if (!ctx) throw Error();
		ctx.drawImage(video, 0, 0, width, height);
		return jsQR(ctx.getImageData(0, 0, width, height).data, width, height)?.data;
	};
}
var manual = msg("Введите адрес ПК и код вручную.");
function TableAddress({ address, setAddress, setCode, disabled }) {
	const hint = useId();
	const modal = useRef(null);
	const camera = useRef(null);
	const run = useRef(null);
	const [notice, setNotice] = useState("");
	const [checked, setChecked] = useState(false);
	const invalid = checked && !!address && !parseAddress(address);
	const stop = () => run.current?.abort();
	useLayoutEffect(() => stop, [disabled]);
	function fill(value, scanned = false) {
		const parsed = parseAddress(value);
		setChecked(false);
		if (parsed?.code) {
			setAddress(parsed.origin);
			setCode(parsed.code);
			setNotice(msg("Сверьте адрес и код, затем нажмите «Подключиться»."));
		} else if (scanned) setNotice(msg("Нужен QR приглашения на экране стола. ") + manual);
		else {
			setNotice("");
			setAddress(value);
		}
	}
	async function scan() {
		const box = modal.current, video = camera.current;
		if (disabled || run.current || !box || !video) return;
		setChecked(false);
		if (!navigator.mediaDevices?.getUserMedia || !box.showModal) {
			setNotice(msg("Камера недоступна. ") + manual);
			return;
		}
		setNotice("");
		const controller = run.current = new AbortController();
		const { signal } = controller;
		let frame;
		let stream;
		function fail(message) {
			if (!signal.aborted) {
				controller.abort();
				setNotice(message + " " + manual);
			}
		}
		const timeout = window.setTimeout(() => fail(msg("Время сканирования истекло.")), 9e4);
		signal.addEventListener("abort", () => {
			run.current = null;
			window.clearTimeout(frame);
			window.clearTimeout(timeout);
			stream?.getTracks().forEach((track) => track.stop());
			video.pause();
			video.srcObject = null;
			box.close();
		}, { once: true });
		window.addEventListener("pagehide", stop, { signal });
		window.addEventListener("keydown", (event) => {
			if (event.key === "Escape") event.preventDefault();
			if (event.key === "Escape" || event.key === "Control" || event.ctrlKey) stop();
		}, { signal });
		document.addEventListener("visibilitychange", stop, { signal });
		const panel = box.closest("details");
		panel?.addEventListener("toggle", () => {
			if (!panel.open) stop();
		}, { signal });
		try {
			box.showModal();
			stream = await navigator.mediaDevices.getUserMedia({
				audio: false,
				video: { facingMode: { ideal: "environment" } }
			});
			if (signal.aborted) {
				stream.getTracks().forEach((track) => track.stop());
				return;
			}
			stream.getVideoTracks().forEach((track) => track.addEventListener("ended", () => fail(msg("Камера отключена.")), { signal }));
			video.srcObject = stream;
			await video.play();
			const read = reader();
			const tick = async () => {
				if (signal.aborted) return;
				try {
					const value = await read(video);
					if (signal.aborted) return;
					if (value) {
						controller.abort();
						fill(value, true);
					} else frame = window.setTimeout(tick, 180);
				} catch {
					fail(msg("Не удалось прочитать QR."));
				}
			};
			tick();
		} catch (err) {
			fail(err instanceof DOMException && err.name === "NotAllowedError" ? msg("Нет доступа к камере.") : msg("Не удалось запустить камеру."));
		}
	}
	return /* @__PURE__ */ jsxs("div", {
		className: "table-address",
		children: [
			/* @__PURE__ */ jsxs("button", {
				type: "button",
				"data-testid": "sheet-scan",
				disabled,
				onClick: scan,
				"aria-haspopup": "dialog",
				children: [/* @__PURE__ */ jsx(ScanLine, {
					size: 20,
					"aria-hidden": true
				}), msg("Сканировать QR")]
			}),
			/* @__PURE__ */ jsxs("label", { children: [msg("Адрес ПК мастера"), /* @__PURE__ */ jsx("input", {
				type: "text",
				inputMode: "url",
				autoComplete: "off",
				autoCapitalize: "none",
				spellCheck: false,
				disabled,
				"data-testid": "sheet-address",
				placeholder: "192.168.1.10:8080",
				value: address,
				"aria-describedby": hint,
				"aria-invalid": invalid,
				onBlur: () => setChecked(true),
				onChange: (e) => fill(e.target.value)
			})] }),
			/* @__PURE__ */ jsx("small", {
				id: hint,
				role: "status",
				"data-testid": "sheet-address-hint",
				children: invalid ? msg("Проверьте адрес ПК или вставьте ссылку с экрана стола.") : notice || msg("Для порта 8080 достаточно ввести IP.")
			}),
			/* @__PURE__ */ jsxs("dialog", {
				ref: modal,
				"aria-label": msg("Сканирование QR"),
				onCancel: stop,
				onClose: (e) => {
					if (!e.currentTarget.open) stop();
				},
				children: [
					/* @__PURE__ */ jsx("h2", { children: msg("Наведите камеру на QR стола") }),
					/* @__PURE__ */ jsx("video", {
						"data-testid": "sheet-camera",
						ref: camera,
						muted: true,
						playsInline: true,
						autoPlay: true
					}),
					/* @__PURE__ */ jsx("button", {
						type: "button",
						"data-testid": "sheet-scan-stop",
						onClick: stop,
						children: msg("Закрыть камеру")
					})
				]
			})
		]
	});
}
// packages/web/src/table/session-result.ts
function resultFileName(hero) {
	return (hero.replace(/[\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, "-").trim() || msg("Герой")) + msg("-итоги.dnd.json");
}
function downloadResult(result) {
	const text = JSON.stringify(result).replace(/[\u0080-\uffff]/g, (unit) => "\\u" + unit.charCodeAt(0).toString(16).padStart(4, "0"));
	const blob = new Blob([text], { type: "application/json" });
	const link = document.createElement("a");
	link.download = resultFileName(result.name);
	link.href = URL.createObjectURL(blob);
	try {
		document.body.append(link);
		link.click();
	} finally {
		link.remove();
		window.setTimeout(() => URL.revokeObjectURL(link.href), 6e4);
	}
}
// packages/web/sheet/GameTransfer.tsx
function GameDialog({ title, close, children }) {
	const dialog = useRef(null);
	useLayoutEffect(() => {
		const box = dialog.current;
		box.showModal();
		return () => box.close();
	}, []);
	return /* @__PURE__ */ jsxs("dialog", {
		className: "sheet-session-dialog",
		ref: dialog,
		"aria-label": title,
		onCancel: (event) => {
			event.preventDefault();
			close();
		},
		children: [/* @__PURE__ */ jsxs("div", {
			className: "session-heading",
			children: [/* @__PURE__ */ jsx("h2", { children: title }), /* @__PURE__ */ jsx("button", {
				className: "ghost",
				"aria-label": msg("Закрыть"),
				onClick: close,
				children: "✕"
			})]
		}), children]
	});
}
function GameResult({ result, character, nickname, exit }) {
	const [open, setOpen] = useState(true);
	const [attempted, setAttempted] = useState(false);
	const [error, setError] = useState("");
	const data = result ?? character;
	const filename = resultFileName(data.name);
	const slots = data.slotsUsed.reduce((sum, n) => sum + n, data.pactUsed);
	const { current, temp } = data.hp;
	return open ? /* @__PURE__ */ jsx(GameDialog, {
		title: msg("Сессия завершена"),
		close: () => setOpen(false),
		children: /* @__PURE__ */ jsxs("section", {
			className: "session-card game-result",
			"data-testid": "game-result",
			children: [
				/* @__PURE__ */ jsx("h3", { children: data.name }),
				/* @__PURE__ */ jsxs("p", { children: [
					msg`Хиты ${current}`,
					temp > 0 && msg` · временные ${temp}`,
					/* @__PURE__ */ jsx("br", {}),
					msg`Потрачено ячеек ${slots}`,
					/* @__PURE__ */ jsx("br", {}),
					data.money && msg`Золото ${data.money.gp} зм · Опыт ${data.xp}`
				] }),
				nickname && /* @__PURE__ */ jsx("p", { children: msg`В следующий раз откройте QR-код и укажите ник «${nickname}». Файл для этого не нужен.` }),
				/* @__PURE__ */ jsx("p", { children: result ? msg("Чтобы обновить личный лист, скачайте файл и откройте его через «Вернуть итоги». Перед сохранением проверьте изменения.") : msg("Чтобы забрать нового героя домой, скачайте файл. В списке персонажей личного листа выберите «Вернуть итоги».") }),
				error && /* @__PURE__ */ jsx("p", {
					role: "alert",
					children: error
				}),
				/* @__PURE__ */ jsxs("button", {
					className: "primary",
					"data-testid": "game-result-download",
					onClick: async () => {
						try {
							if (result) downloadResult(result);
							else await exportFile(gameSave(character), filename);
							setAttempted(true);
							setError("");
						} catch {
							setError(msg("Не удалось сохранить файл. Повторите попытку или попросите итоги у мастера."));
						}
					},
					children: [/* @__PURE__ */ jsx(Download, {
						size: 18,
						"aria-hidden": true
					}), attempted ? msg("Скачать ещё раз") : msg("Скачать итоги")]
				}),
				attempted && /* @__PURE__ */ jsx("p", {
					role: "status",
					"data-testid": "game-result-filename",
					children: msg`Имя файла итогов — ${filename}`
				}),
				/* @__PURE__ */ jsx("button", {
					onClick: exit,
					children: msg("Выйти из-за стола")
				}),
				result && /* @__PURE__ */ jsx("p", { children: msg("Если файл потеряется, мастер сможет выдать его снова.") })
			]
		})
	}) : /* @__PURE__ */ jsx("button", {
		className: "primary game-result-reopen",
		onClick: () => setOpen(true),
		children: msg("Открыть итоги сессии")
	});
}
// packages/web/src/table/WaitingForGM.tsx
function WaitingForGM({ waiting, send, disabled }) {
	return /* @__PURE__ */ jsxs("section", {
		className: "table-waiting",
		"data-testid": "lobby-waiting",
		children: [
			/* @__PURE__ */ jsx("h2", {
				role: "status",
				children: msg("Ждём решения мастера")
			}),
			waiting.verification && /* @__PURE__ */ jsxs("p", { children: [
				msg("Покажите мастеру номер заявки"),
				" ",
				/* @__PURE__ */ jsx("strong", {
					"data-testid": "return-verification",
					children: waiting.verification
				})
			] }),
			/* @__PURE__ */ jsx("p", { children: waiting.recovery ? msg("Мастер сверит героя и передаст сюда его место. Ход и ресурсы сохранятся.") : msg("Заявка отправлена. Стол откроется здесь после подтверждения.") }),
			waiting.choices.length > 0 && /* @__PURE__ */ jsxs("label", { children: [msg("Каким героем играть"), /* @__PURE__ */ jsxs("select", {
				"data-testid": "lobby-choice",
				disabled,
				value: waiting.hero ?? "",
				onChange: (e) => send({
					type: "chooseHero",
					hero: e.target.value || null
				}),
				children: [/* @__PURE__ */ jsx("option", {
					value: "",
					children: msg("Новый герой")
				}), waiting.choices.map((hero) => /* @__PURE__ */ jsx("option", {
					value: hero.id,
					children: hero.name
				}, hero.id))]
			})] }),
			/* @__PURE__ */ jsx("button", {
				type: "button",
				"data-testid": "lobby-withdraw",
				disabled,
				onClick: () => send({ type: "withdraw" }),
				children: msg("Отозвать заявку")
			})
		]
	});
}
// packages/web/sheet/ReturnHero.tsx
function Nickname({ value, change }) {
	return /* @__PURE__ */ jsxs("label", {
		className: "game-nickname",
		children: [msg("Ваш ник за столом"), /* @__PURE__ */ jsx("input", {
			type: "text",
			"data-testid": "sheet-nickname",
			maxLength: 32,
			value,
			autoComplete: "nickname",
			onChange: (e) => change(e.target.value),
			placeholder: msg("Например, Сова")
		})]
	});
}
function ReturnHero({ invite, borrow, admission, view, send, waiting, busy, ready, error, close, select }) {
	const [code, setCode] = useState(invite);
	const [nickname$2, setNickname] = useState(() => borrow ? "" : savedSeats()[0]?.nickname ?? "");
	const [choice, setChoice] = useState();
	const [reading, setReading] = useState(false);
	const [problem, setProblem] = useState("");
	const rows = !borrow && nickname$2.trim() ? savedSeats(nickname$2) : [];
	const saved = choice === void 0 ? rows[0] : rows.find((row) => row.record === choice);
	const available = !reading && !busy && ready && code.length === 4 && nickname.safeParse(nickname$2).success;
	async function submit() {
		if (!available) return;
		setReading(true);
		const proof = saved ? await proofFor(saved) : void 0;
		setReading(false);
		send({
			type: "returnHero",
			code,
			nickname: nickname$2,
			borrow,
			proof
		});
	}
	useEffect(() => {
		if (!admission || !view?.self || !view.sheet || problem) return;
		const token = view.tokens.find((t) => t.id === view.self);
		if (!token || view.sheet.transferId !== admission.transferId) return;
		try {
			const hero = campaignHero(admission, {
				...view.sheet,
				self: view.self,
				token,
				turn: view.turn,
				inCombat: !!view.initiative
			});
			if (!localBuild(hero)) throw Error();
			select(installCampaignHero(hero, admission.exportedAt));
		} catch (e) {
			const message = e instanceof Error && e.name !== "ZodError" ? e.message : "";
			setProblem(message || msg("Не удалось открыть героя. Сверьте версию листа с мастером."));
		}
	}, [
		admission,
		view,
		problem,
		select
	]);
	return /* @__PURE__ */ jsx(GameDialog, {
		title: borrow ? msg("Взять героя у мастера") : msg("Вернуться за стол"),
		close,
		children: waiting ? /* @__PURE__ */ jsx(WaitingForGM, {
			waiting,
			disabled: busy || !ready,
			send
		}) : admission ? /* @__PURE__ */ jsx("section", {
			className: "session-card",
			role: "status",
			children: problem || (view?.paused ? msg("Попросите мастера открыть вашу позицию на карте.") : msg("Открываем героя…"))
		}) : /* @__PURE__ */ jsxs("form", {
			className: "session-card",
			onSubmit: (e) => {
				e.preventDefault();
				submit();
			},
			children: [
				/* @__PURE__ */ jsx("p", { children: borrow ? msg("Мастер выберет свободный лист в этой кампании. Он увидит ваш ник и номер заявки.") : msg("Введите ник с прошлой встречи. Этот телефон может хранить доступ. При необходимости мастер подтвердит возврат.") }),
				/* @__PURE__ */ jsx(Nickname, {
					value: nickname$2,
					change: (value) => {
						setNickname(value);
						setChoice(void 0);
					}
				}),
				/* @__PURE__ */ jsxs("label", { children: [msg("Код с экрана стола"), /* @__PURE__ */ jsx("input", {
					"data-testid": "return-code",
					value: code,
					inputMode: "numeric",
					autoComplete: "off",
					maxLength: 4,
					onChange: (e) => setCode(e.target.value.replace(/\D/g, "")),
					placeholder: "0000"
				})] }),
				!!rows.length && /* @__PURE__ */ jsxs("label", { children: [msg("Сохранённый доступ на этом телефоне"), /* @__PURE__ */ jsxs("select", {
					"data-testid": "return-access",
					value: saved?.record ?? "",
					onChange: (e) => setChoice(e.target.value),
					children: [rows.map((row) => /* @__PURE__ */ jsxs("option", {
						value: row.record,
						children: [
							row.name,
							" · ",
							row.campaign,
							" · ",
							row.characterId.slice(-6)
						]
					}, row.record)), /* @__PURE__ */ jsx("option", {
						value: "",
						children: msg("Другой герой · через мастера")
					})]
				})] }),
				error && /* @__PURE__ */ jsx("p", {
					role: "alert",
					children: error
				}),
				/* @__PURE__ */ jsx("button", {
					type: "submit",
					"data-testid": "return-confirm",
					className: "primary",
					disabled: !available,
					children: saved ? msg("Подтвердить и продолжить") : msg("Отправить заявку мастеру")
				})
			]
		})
	});
}
// packages/web/src/table/PlayerScore.tsx
var modes$1 = {
	normal: msg("Обычный"),
	advantage: msg("Преимущество"),
	disadvantage: msg("Помеха")
};
var signed = (n) => (n >= 0 ? "+" : "") + n;
var valid = (value) => /^[+-]?\d+$/.test(value) && Math.abs(Number(value)) <= 999;
function scoreDetail(result) {
	if (result.kind === "physical") return msg("Физический бросок");
	return modes$1[result.mode ?? "normal"] + msg(" · к20 [") + result.faces?.join(", ") + "] " + signed(result.bonus ?? 0);
}
function InitiativeInput({ prefix, bonus, initial, disabled, submit, sheetMode }) {
	const [manual, setManual] = useState(initial?.kind === "physical");
	const [total, setTotal] = useState(initial?.kind === "physical" ? String(initial.total) : "");
	const [modifier, setModifier] = useState(String(initial?.bonus ?? 0));
	const [choice, setChoice] = useState(initial?.mode ?? "normal");
	const mode = sheetMode?.mode ?? choice;
	const editable = manual || bonus === void 0;
	const value = manual ? total : modifier;
	const setValue = manual ? setTotal : setModifier;
	const invalid = editable && !valid(value);
	const showError = invalid && !!value && value !== "-" && value !== "+";
	return /* @__PURE__ */ jsxs("form", {
		className: "score-input",
		onSubmit: (event) => {
			event.preventDefault();
			if (disabled || invalid) return;
			if (manual) submit({
				kind: "physical",
				total: Number(total)
			});
			else if (bonus !== void 0) submit({
				kind: "digital",
				mode
			});
			else submit({
				kind: "digital",
				mode,
				bonus: Number(modifier)
			});
		},
		children: [
			/* @__PURE__ */ jsxs("div", {
				className: "score-fields",
				children: [!manual && /* @__PURE__ */ jsx("select", {
					disabled,
					"aria-label": msg("Режим броска инициативы"),
					"data-testid": prefix + "-mode",
					value: sheetMode?.selected ?? choice,
					onChange: (event) => (sheetMode?.set ?? setChoice)(event.target.value),
					children: Object.keys(modes$1).map((key) => /* @__PURE__ */ jsx("option", {
						value: key,
						children: modes$1[key]
					}, key))
				}), editable ? /* @__PURE__ */ jsxs("div", {
					className: "score-number",
					children: [/* @__PURE__ */ jsx("input", {
						inputMode: "numeric",
						autoComplete: "off",
						disabled,
						"aria-invalid": showError,
						"aria-label": manual ? msg("Итог с учётом всех бонусов") : msg("Поправка к инициативе"),
						placeholder: manual ? msg("Итог с бонусами") : "±0",
						"data-testid": prefix + (manual ? "-total" : "-bonus"),
						value,
						onChange: (event) => setValue(event.target.value.replace("−", "-"))
					}), /* @__PURE__ */ jsx("button", {
						type: "button",
						disabled,
						"aria-label": msg("Сменить знак"),
						onClick: () => setValue(value.startsWith("-") ? value.slice(1) : "-" + value.replace(/^\+/, "")),
						children: "±"
					})]
				}) : /* @__PURE__ */ jsxs("span", {
					"data-testid": prefix + "-fixed",
					children: [msg("Из листа "), /* @__PURE__ */ jsx("strong", { children: signed(bonus) })]
				})]
			}),
			showError && /* @__PURE__ */ jsx("small", {
				role: "alert",
				children: msg("Введите целое число от −999 до 999.")
			}),
			!manual && sheetMode?.note && /* @__PURE__ */ jsx("small", { children: sheetMode.note }),
			manual && /* @__PURE__ */ jsxs("small", { children: [bonus !== void 0 && msg("Из листа ") + signed(bonus) + ". ", msg("Укажите итог с учётом всех бонусов.")] }),
			/* @__PURE__ */ jsx("button", {
				className: "primary",
				type: "submit",
				disabled: disabled || invalid,
				"data-testid": prefix + (manual ? "-send" : "-roll"),
				children: manual ? msg("Записать инициативу") : msg("Бросить к20") + (invalid ? "" : " " + signed(bonus ?? Number(modifier)))
			}),
			/* @__PURE__ */ jsx("button", {
				type: "button",
				className: "score-switch",
				disabled,
				"data-testid": prefix + (manual ? "-digital" : "-physical"),
				onClick: () => setManual(!manual),
				children: manual ? msg("Бросить за столом") : msg("Ввести результат с кубика")
			})
		]
	});
}
function playerCall(view) {
	if (!view?.initiativeCall || !view.self || view.paused || view.fogged) return;
	const me = view.tokens.find((t) => t.id === view.self);
	if (me?.kind !== "hero" || me.defeated || me.hidden) return;
	return {
		id: me.id,
		call: view.initiativeCall
	};
}
function PlayerScore({ view, send, disabled, sheetMode, ref }) {
	const request = playerCall(view);
	if (!request) return null;
	const { call, id } = request;
	const result = call.entries[id];
	return /* @__PURE__ */ jsxs("section", {
		ref,
		className: "player-score",
		"data-testid": "player-score",
		tabIndex: -1,
		"aria-label": msg("Инициатива"),
		children: [/* @__PURE__ */ jsx("div", {
			role: "status",
			"aria-atomic": "true",
			children: result ? /* @__PURE__ */ jsxs("div", {
				"data-testid": "player-score-result",
				children: [/* @__PURE__ */ jsxs("strong", { children: [msg("Инициатива принята · "), /* @__PURE__ */ jsx("span", {
					"data-testid": "player-score-value",
					children: result.total
				})] }), /* @__PURE__ */ jsx("small", { children: scoreDetail(result) })]
			}) : /* @__PURE__ */ jsx("strong", { children: msg("Мастер собирает инициативу") })
		}), !result && /* @__PURE__ */ jsx(InitiativeInput, {
			prefix: "player-score",
			bonus: call.bonuses[id],
			disabled,
			sheetMode,
			submit: (roll) => send({
				type: "initiativeRoll",
				call: call.id,
				id,
				previous: null,
				roll
			}, () => {
				if (roll.kind === "digital") sheetMode?.set("normal");
			})
		}, call.id + id)]
	});
}
// packages/web/src/table/HeroSymbol.tsx
var emblems = {
	barbarian: [Axe, msg("Варвар")],
	bard: [Music, msg("Бард")],
	cleric: [Sun, msg("Жрец")],
	druid: [Leaf, msg("Друид")],
	fighter: [Swords, msg("Воин")],
	monk: [Hand, msg("Монах")],
	paladin: [Shield, msg("Паладин")],
	ranger: [BowArrow, msg("Следопыт")],
	rogue: [VenetianMask, msg("Плут")],
	sorcerer: [Flame, msg("Чародей")],
	warlock: [Eye, msg("Колдун")],
	wizard: [BookOpen, msg("Волшебник")],
	artificer: [Wrench, msg("Изобретатель")]
};
function classNameOf(token) {
	return token.figure?.emblem && emblems[token.figure.emblem][1];
}
function HeroSymbol({ token, display }) {
	const id = token.figure?.emblem;
	if (!id) return null;
	const [Icon, name] = emblems[id];
	const facing = token.figure?.facing ?? 0;
	return /* @__PURE__ */ jsx(Icon, {
		className: display ? "display-symbol" : "hero-symbol",
		strokeWidth: 2.6,
		"data-emblem": id,
		"data-flip": facing >= 20 && facing <= 75 || void 0,
		"aria-hidden": "true",
		children: /* @__PURE__ */ jsx("title", { children: name })
	});
}
// packages/shared/src/table/initiative.ts
function scoresFor(order, scores) {
	return Object.fromEntries(order.filter((id) => Object.hasOwn(scores, id)).map((id) => [id, scores[id]]));
}
function nextParticipant(sequence, index, eligible) {
	for (let offset = 1; offset <= sequence.length; offset++) {
		const next = index + offset;
		const turn = sequence[next % sequence.length];
		if (eligible(turn)) return {
			turn,
			wrapped: next >= sequence.length
		};
	}
	return null;
}
function advanceInitiative(state, active, skipped) {
	const index = state.order.indexOf(active);
	if (index < 0) throw new RangeError("Текущий участник должен быть в очереди инициативы.");
	const next = nextParticipant(state.order, index, (id) => !skipped?.has(id));
	if (!next) return {
		initiative: null,
		turn: null
	};
	return {
		initiative: {
			order: [...state.order],
			round: state.round + (next.wrapped ? 1 : 0),
			scores: scoresFor(state.order, state.scores)
		},
		turn: next.turn
	};
}
// packages/web/src/table/EnemyCard.tsx
var statuses$1 = {
	whole: msg("Цел"),
	wounded: msg("Ранен"),
	defeated: msg("Повержен")
};
var speeds = {
	walk: msg("Ходьба"),
	fly: msg("Полёт"),
	swim: msg("Плавание"),
	climb: msg("Лазание"),
	burrow: msg("Копание")
};
function Life({ hp }) {
	return /* @__PURE__ */ jsx("span", {
		className: "enemy-life",
		"data-testid": "enemy-hp",
		"data-mode": hp.mode,
		children: hp.mode === "bar" ? /* @__PURE__ */ jsx("span", {
			className: "enemy-bar",
			role: "meter",
			"aria-label": msg("Запас здоровья"),
			"aria-valuemin": 0,
			"aria-valuemax": 100,
			"aria-valuenow": hp.percent,
			"aria-valuetext": msg("Около ") + hp.percent + msg(" процентов"),
			children: /* @__PURE__ */ jsx("span", { style: { width: hp.percent + "%" } })
		}) : hp.mode === "exact" ? msg`Хиты ${hp.current}/${hp.max}` : statuses$1[hp.value]
	});
}
function Identity({ token, images }) {
	const portrait = token.portrait && images.get(token.portrait);
	const hp = token.enemy?.hp;
	return /* @__PURE__ */ jsxs("div", {
		className: "enemy-identity",
		children: [
			/* @__PURE__ */ jsx("span", {
				className: "enemy-face",
				style: { color: token.color },
				"aria-hidden": "true",
				children: portrait ? /* @__PURE__ */ jsx("img", {
					alt: "",
					src: portrait
				}) : token.name[0]?.toUpperCase()
			}),
			/* @__PURE__ */ jsxs("div", {
				className: "enemy-name",
				children: [/* @__PURE__ */ jsx("strong", { children: token.name }), /* @__PURE__ */ jsxs("span", { children: [coord(token), token.defeated && hp?.mode !== "status" && msg(" · Повержен")] })]
			}),
			hp && /* @__PURE__ */ jsx(Life, { hp })
		]
	});
}
function hasFacts(enemy) {
	return !!enemy && !!(enemy.conditions || enemy.ac != null || enemy.speeds || enemy.defenses || enemy.attacks?.length || enemy.features);
}
function Facts({ enemy, frame }) {
	const pane = useRef(null);
	const text = frame == null ? "" : JSON.stringify(enemy);
	useLayoutEffect(() => {
		const el = pane.current;
		if (frame == null || !el) return;
		const height = el.getBoundingClientRect().height;
		const pages = Math.ceil((el.scrollHeight - 1) / height);
		el.scrollTop = pages > 1 ? frame % pages * height : 0;
	}, [text, frame]);
	const movement = enemy.speeds;
	return /* @__PURE__ */ jsxs("div", {
		className: "enemy-facts",
		ref: pane,
		children: [
			enemy.conditions && /* @__PURE__ */ jsxs("span", {
				"data-testid": "enemy-conditions",
				children: [
					/* @__PURE__ */ jsx("strong", { children: msg("Состояния") }),
					" ",
					enemy.conditions
				]
			}),
			enemy.ac != null && /* @__PURE__ */ jsxs("span", {
				"data-testid": "enemy-ac",
				children: [
					/* @__PURE__ */ jsx("strong", { children: msg("КД") }),
					" ",
					enemy.ac
				]
			}),
			movement && /* @__PURE__ */ jsxs("span", {
				"data-testid": "enemy-speeds",
				children: [
					/* @__PURE__ */ jsx("strong", { children: msg("Скорости") }),
					" ",
					Object.keys(speeds).filter((k) => movement[k] != null).map((k) => speeds[k] + " " + movement[k] + msg(" фт")).join(", ")
				]
			}),
			enemy.defenses && /* @__PURE__ */ jsxs("span", {
				"data-testid": "enemy-defenses",
				children: [
					/* @__PURE__ */ jsx("strong", { children: msg("Защита") }),
					" ",
					enemy.defenses
				]
			}),
			!!enemy.attacks?.length && /* @__PURE__ */ jsxs("span", {
				"data-testid": "enemy-attacks",
				children: [
					/* @__PURE__ */ jsx("strong", { children: msg("Атаки") }),
					" ",
					enemy.attacks.map((a) => a.name + " " + (a.hit < 0 ? "−" : "+") + Math.abs(a.hit) + (a.reach == null ? "" : ", " + a.reach + msg(" фт")) + (a.damage ? msg(", урон ") + a.damage.replace(/d/gi, msg("к")) : "")).join(" · ")
				]
			}),
			enemy.features && /* @__PURE__ */ jsxs("span", {
				"data-testid": "enemy-features",
				children: [
					/* @__PURE__ */ jsx("strong", { children: msg("Особенности") }),
					" ",
					enemy.features
				]
			})
		]
	});
}
function EnemyCard({ token, images, close }) {
	const ref = useRef(null);
	const outside = useRef(false);
	useLayoutEffect(() => {
		const dialog = ref.current;
		dialog?.showModal();
		return () => dialog?.close();
	}, []);
	return /* @__PURE__ */ jsxs("dialog", {
		ref,
		className: "enemy-modal",
		"data-testid": "enemy-card",
		"data-enemy-id": token.id,
		"aria-label": msg("Карточка · ") + token.name,
		onCancel: (e) => {
			e.preventDefault();
			e.stopPropagation();
			close();
		},
		onPointerDown: (e) => {
			e.stopPropagation();
			outside.current = e.currentTarget === e.target;
		},
		onPointerUp: (e) => e.stopPropagation(),
		onClick: (e) => {
			e.stopPropagation();
			if (outside.current && e.currentTarget === e.target) close();
		},
		children: [/* @__PURE__ */ jsxs("div", {
			className: "enemy-heading",
			children: [/* @__PURE__ */ jsx(Identity, {
				token,
				images
			}), /* @__PURE__ */ jsx("button", {
				type: "button",
				className: "icon",
				"data-testid": "enemy-close",
				"aria-label": msg("Закрыть карточку"),
				onClick: close,
				children: /* @__PURE__ */ jsx(X, {})
			})]
		}), hasFacts(token.enemy) ? /* @__PURE__ */ jsx(Facts, { enemy: token.enemy }) : /* @__PURE__ */ jsx("div", {
			className: "enemy-empty",
			children: msg("Другие свойства пока не раскрыты.")
		})]
	});
}
// packages/web/src/table/ConditionRing.tsx
var statuses = {
	whole: msg("Цел"),
	wounded: msg("Ранен"),
	defeated: msg("Повержен")
};
function healthMarker(hp) {
	if (!hp) return;
	if ("mode" in hp && hp.mode === "status") return { label: statuses[hp.value] };
	if ("mode" in hp && hp.mode === "bar") {
		if (!Number.isFinite(hp.percent)) return;
		const percent = Math.max(0, Math.min(100, hp.percent));
		return {
			label: msg`Хиты: около ${percent}%`,
			gauge: {
				mode: "bar",
				percent
			}
		};
	}
	const exact = exactHealth(hp);
	if (exact) return {
		label: msg`Хиты ${exact.current}/${exact.max}`,
		gauge: {
			mode: "exact",
			percent: 100 * exact.current / exact.max
		}
	};
}
function boardMarkers(view) {
	const markers = /* @__PURE__ */ new Map();
	const preview = view.self ? void 0 : view.preview;
	const shared = preview && preview.locationId === view.locationId ? new Map(preview.tokens.filter((t) => !t.hidden).map((t) => [t.id, t.enemy])) : void 0;
	for (const token of view.tokens) {
		if (!preview && token.hidden) continue;
		const full = !!preview || token.kind === "hero" && token.id === view.self;
		const enemy = token.kind === "mob" ? preview ? shared?.get(token.id) : token.enemy : void 0;
		const text = full ? conditionText(token) : enemy?.conditions?.trim();
		const health = healthMarker(full ? token.health : enemy?.hp);
		if (!text && !token.defeated && !health) continue;
		const kind = !text ? token.defeated ? "defeated" : void 0 : text === "Лёжа" ? "prone" : text.startsWith("Лёжа · ") ? "both" : "effect";
		const label = [
			token.defeated && msg("Повержен"),
			text,
			!(token.defeated && health?.label === msg("Повержен")) && health?.label
		].filter(Boolean).join(" · ");
		const restricted = [];
		if (preview) {
			if (text && text !== enemy?.conditions) restricted.push(msg("Состояния скрыты"));
			if (health && enemy?.hp?.mode !== "exact") restricted.push(enemy?.hp?.mode === "bar" ? msg("Только полоса хитов") : enemy?.hp?.mode === "status" ? msg("Только состояние здоровья") : msg("Хиты скрыты"));
		}
		markers.set(token.id, {
			kind,
			label,
			gauge: health?.gauge,
			restriction: restricted.join(" · ")
		});
	}
	return markers;
}
var mint = "#85f7df";
var lilac = "#ebbdff";
var ink = "#0b111b";
var style = {
	position: "absolute",
	inset: 0,
	width: "100%",
	height: "100%",
	pointerEvents: "none",
	overflow: "visible",
	forcedColorAdjust: "none"
};
function ConditionRing({ kind, facing }) {
	const color = kind === "defeated" ? "#ff998e" : kind === "prone" ? mint : lilac;
	const dashes = {
		prone: "20 5",
		effect: "7 3",
		both: "7 3",
		defeated: "10 15"
	};
	const marker = facing >= 78 && facing < 145 ? "translate(50 87)" : "translate(89 70)";
	return /* @__PURE__ */ jsxs("svg", {
		className: "condition-ring",
		"data-condition": kind,
		viewBox: "0 0 100 100",
		style,
		"aria-hidden": "true",
		focusable: "false",
		fill: "none",
		children: [
			/* @__PURE__ */ jsx("circle", {
				cx: "50",
				cy: "50",
				r: "45.5",
				stroke: ink,
				strokeWidth: "9"
			}),
			/* @__PURE__ */ jsx("circle", {
				cx: "50",
				cy: "50",
				r: "45.5",
				stroke: color,
				strokeWidth: "5",
				pathLength: "100",
				strokeDasharray: dashes[kind]
			}),
			kind === "both" && /* @__PURE__ */ jsx("circle", {
				cx: "50",
				cy: "50",
				r: "45.5",
				stroke: mint,
				strokeWidth: "5",
				pathLength: "100",
				strokeDasharray: "20 5 20 55"
			}),
			kind !== "defeated" && /* @__PURE__ */ jsxs("g", {
				transform: marker,
				children: [/* @__PURE__ */ jsx("circle", {
					r: "18",
					fill: ink
				}), kind === "prone" ? /* @__PURE__ */ jsx("path", {
					d: "M-9 -5 0 4 9 -5",
					stroke: mint,
					strokeWidth: "6",
					strokeLinecap: "round"
				}) : kind === "both" ? /* @__PURE__ */ jsx("path", {
					d: "M-10 0H10M0 -10V10",
					stroke: mint,
					strokeWidth: "6",
					strokeLinecap: "round"
				}) : /* @__PURE__ */ jsx("path", {
					d: "M0 -14 4 -4 14 0 4 4 0 14 -4 4 -14 0 -4 -4Z",
					fill: lilac
				})]
			})
		]
	});
}
// packages/web/src/table/landscape.ts
/** An original, deterministic map for the rehearsal. Draw once, independent of moves. */
function paint(canvas) {
	const ctx = canvas.getContext("2d");
	let seed = 732;
	function rand() {
		seed = Math.imul(seed, 1664525) + 0x3c6ef35f >>> 0;
		return seed / 4294967296;
	}
	const pick = (colors) => colors[Math.floor(rand() * colors.length)];
	function oval(x, y, w, h, color, angle = 0) {
		ctx.fillStyle = color;
		ctx.beginPath();
		ctx.ellipse(x, y, w, h, angle, 0, 2 * Math.PI);
		ctx.fill();
	}
	function line(path, color, width) {
		ctx.lineWidth = width;
		ctx.strokeStyle = color;
		ctx.stroke(path);
	}
	function stone(x, y, w, h, angle, color) {
		ctx.save();
		ctx.translate(x, y);
		ctx.rotate(angle);
		for (const [offset, fill] of [
			[7, "#17232180"],
			[3, "#4a4c3e"],
			[0, "#c9b790"],
			[1.8, color]
		]) {
			ctx.beginPath();
			ctx.roundRect(-w / 2, -h / 2 + offset, w, h, 3);
			ctx.fillStyle = fill;
			ctx.fill();
		}
		ctx.restore();
	}
	ctx.fillStyle = "#556345";
	ctx.fillRect(0, 0, 1600, 900);
	for (let i = 0; i < 2600; i++) oval(1600 * rand(), 900 * rand(), 10 + rand() * 85, rand() * 52, pick([
		"#ad995420",
		"#283e3222",
		"#89975622"
	]), rand() * 6);
	const trail = new Path2D("M-50 683 Q262 730 420 562 T815 450 C1044 440 1099 539 1269 369 T1680 268");
	const river = new Path2D("M539 -100 C492 155 862 155 810 436 S593 732 852 1000");
	line(trail, "#a69a6d44", 161);
	line(trail, "#aa906da6", 122);
	for (let i = 0; i < 2e4; i++) oval(rand() * 1600, rand() * 900, rand() * 6, rand() * 3, pick([
		"#e9d29830",
		"#2a352639",
		"#efcb891f"
	]), rand() * 4);
	line(river, "#2a3829b0", 234);
	line(river, "#b3a778", 198);
	line(river, "#254f4d", 183);
	line(river, "#336862", 148);
	line(river, "#326060", 112);
	for (let i = 0; i < 16e3; i++) {
		const x = 400 + rand() * 600, y = rand() * 900;
		ctx.lineWidth = 225;
		if (!ctx.isPointInStroke(river, x, y)) continue;
		ctx.lineWidth = 174;
		if (ctx.isPointInStroke(river, x, y)) {
			const s = rand() * 20;
			line(new Path2D(`M${x} ${y}q${Math.sin((432 - y) / 125) * s} ${s} 0 ${s * 1.3}`), pick(["#c5f2ca35", "#162b3826"]), rand() * 2);
		} else {
			const s = 2 + rand() * 9;
			oval(x, y + 3, s, .72 * s, "#1d2c2b91");
			oval(x, y, s, .7 * s, pick([
				"#827e65",
				"#515d4a",
				"#b6a883"
			]), rand());
		}
	}
	ctx.save();
	ctx.translate(801, 450);
	ctx.rotate(.045);
	ctx.fillStyle = "#15242685";
	ctx.fillRect(-173, -71, 346, 181);
	const stones = [
		"#928971",
		"#a3967b",
		"#877f69",
		"#998f74"
	];
	for (let x = -4; x <= 4; x++) {
		for (let y = -1; y <= 1; y++) stone(x * 38, y * 40, 37, 39, rand() * .04, pick(stones));
		for (const y of [-74, 74]) stone(x * 38, y, 37, 20, rand() * .07, "#afa182");
	}
	for (const x of [-156, 156]) for (const y of [-73, 73]) stone(x, y, 35, 34, 0, "#bca984");
	ctx.restore();
	for (const radius of [180, 215]) for (let i = 0; i < 36; i++) {
		if (i > 15 && i < 21 || i > 29 && i < 35 || rand() < .23) continue;
		const a = i * Math.PI / 18;
		stone(1250 + Math.cos(a) * radius, 460 + Math.sin(a) * radius, radius * .159, 28, a + 1.57 + rand() * .08, pick(stones));
	}
	for (let i = 0; i < 13; i++) {
		const a = i * 2 * Math.PI / 13;
		stone(1250 + Math.cos(a) * 70, 460 + Math.sin(a) * 70, 31, 19, a + 1.57, pick(stones));
	}
	function tree(x, y, r) {
		oval(x + 12, y + 20, r * 1.1, r, "#0c191987");
		const tint = rand();
		for (let j = 0; j < 5; j++) {
			const size = r * (1 - j * .17);
			const shape = new Path2D();
			for (let k = 0; k < 44; k++) {
				const a = k * Math.PI / 22, d = size * (k % 2 ? .57 + rand() * .26 : .79 + rand() * .31);
				shape.lineTo(x + Math.cos(a) * d - j * 1.4, y + Math.sin(a) * d - j * 2);
			}
			shape.closePath();
			ctx.fillStyle = `hsl(${101 + tint * 48} 26% ${13 + j * 5 + tint * 4}%)`;
			ctx.fill(shape);
			line(shape, "#13271fb0", 1.6);
		}
	}
	for (let i = 0; i < 560; i++) {
		const x = rand() * 1660 - 30, y = rand() * 960 - 30;
		ctx.lineWidth = 250;
		if (ctx.isPointInStroke(river, x, y) || ctx.isPointInStroke(trail, x, y)) continue;
		if (Math.hypot(x - 1250, y - 460) < 255) continue;
		if (Math.min(x, y, 1600 - x, 900 - y) > 120 && Math.hypot(x - 280, y - 220) > 120 && rand() < .84) continue;
		tree(x, y, 19 + rand() * 50);
	}
	const pixels = ctx.getImageData(0, 0, 1600, 900);
	for (let i = 0; i < pixels.data.length; i += 4) {
		const noise = rand() * 23 - 11;
		for (let j = 0; j < 3; j++) pixels.data[i + j] = pixels.data[i + j] + noise;
	}
	ctx.putImageData(pixels, 0, 0);
}
// packages/web/src/table/GMHints.tsx
function ToolButton({ disabled, onClick, ...props }) {
	return /* @__PURE__ */ jsx("button", {
		...props,
		type: "button",
		"aria-disabled": disabled || void 0,
		onClick: disabled ? void 0 : onClick
	});
}
// packages/web/src/table/Lighting.tsx
function SightLayer({ view }) {
	const { sightMask, brightMask } = view;
	if (!sightMask && !brightMask) return null;
	const grid = view.grid ?? defaultGrid;
	return /* @__PURE__ */ jsxs("svg", {
		className: "sight-layer",
		"data-testid": "sight-layer",
		"aria-hidden": "true",
		style: {
			position: "absolute",
			inset: 0,
			width: "100%",
			height: "100%",
			pointerEvents: "none"
		},
		viewBox: `0 0 ${grid.cols} ${grid.rows}`,
		preserveAspectRatio: "none",
		shapeRendering: "crispEdges",
		children: [brightMask && /* @__PURE__ */ jsx("path", {
			d: fogPath(brightMask, grid),
			fill: "#15132e",
			opacity: ".24"
		}), sightMask && /* @__PURE__ */ jsx("path", {
			d: fogPath(sightMask, grid),
			fill: "#0b1522",
			opacity: ".55"
		})]
	});
}
msg("Светло"), msg("Сумерки"), msg("Темно");
msg("Дождитесь завершения движения и возобновления игры.");
// packages/shared/src/table/priority-queue.ts
function priorityQueue(compare) {
	const heap = [];
	function push(item) {
		let i = heap.length;
		while (i > 0) {
			const parent = Math.floor((i - 1) / 2);
			if (compare(heap[parent], item) <= 0) break;
			heap[i] = heap[parent];
			i = parent;
		}
		heap[i] = item;
	}
	function pop() {
		const first = heap[0];
		const last = heap.pop();
		if (!heap.length) return first;
		let i = 0;
		while (2 * i + 1 < heap.length) {
			let child = 2 * i + 1;
			if (child + 1 < heap.length && compare(heap[child + 1], heap[child]) < 0) child++;
			if (compare(last, heap[child]) <= 0) break;
			heap[i] = heap[child];
			i = child;
		}
		heap[i] = last;
		return first;
	}
	return {
		push,
		pop,
		peek: () => heap[0]
	};
}
// packages/shared/src/table/spell-distance.ts
var zero = {
	x: 0,
	y: 0
};
function distanceToBounds(at, extent, first, last, alternating) {
	return distance([zero, {
		x: Math.max(0, at.x - last.x, first.x - at.x - extent),
		y: Math.max(0, at.y - last.y, first.y - at.y - extent)
	}], alternating);
}
function distanceToTargetAt(caster, at, target, alternating) {
	const a = span(caster) - 1, b = span(target) - 1;
	if (!a && !b) return distance([target, at], alternating);
	return distanceToBounds(at, a, target, {
		x: target.x + b,
		y: target.y + b
	}, alternating);
}
function distanceToTarget(caster, target, alternating = false) {
	return distanceToTargetAt(caster, caster, target, alternating);
}
function distanceToOrigin(caster, origin, alternating = false) {
	return distanceToBounds(caster, span(caster), origin, origin, alternating);
}
// packages/shared/src/table/fear.ts
function fearLimit(actor, visible, alternating = false) {
	if (!actor.fearSource) return;
	const source = visible.find((t) => t.id === actor.fearSource && !t.hidden);
	if (!source || source.id === actor.id) return;
	const extent = span(actor) - 1, other = span(source) - 1;
	const { x, y } = source;
	const first = {
		x,
		y
	}, last = {
		x: x + other,
		y: y + other
	};
	const gap = (at) => distanceToBounds(at, extent, first, last, alternating);
	return (from, to) => gap(to) >= gap(from);
}
// packages/shared/src/table/barriers.ts
var right = 1;
var down = 2;
var downRight = 4;
var downLeft = 8;
function blockedStep(mask, grid, from, to) {
	const dx = to.x - from.x, dy = to.y - from.y;
	if (Math.max(Math.abs(dx), Math.abs(dy)) !== 1 || !inBounds(from, grid) || !inBounds(to, grid)) return true;
	if (mask === void 0) return false;
	const start = dy < 0 || !dy && dx < 0 ? to : from;
	const bit = !dy ? right : !dx ? down : dx === dy ? downRight : downLeft;
	const digit = Number.parseInt(mask[start.y * grid.cols + start.x], 16);
	return mask.length !== grid.cols * grid.rows || Number.isNaN(digit) || (digit & bit) !== 0;
}
// packages/shared/src/table/movement.ts
function inReach(enemy, actor, at, alternating) {
	return distanceToTargetAt(actor, at, enemy, alternating) <= (enemy.reach ?? 5);
}
function opponents(tokens, actor) {
	if (actor.hidden || actor.defeated || actor.actions?.action === "disengage") return [];
	return tokens.filter((t) => hostile(actor, t) && !t.hidden && !t.defeated);
}
function leavesReach(enemy, actor, from, to, alternating) {
	return inReach(enemy, actor, from, alternating) && !inReach(enemy, actor, to, alternating);
}
function reachExits(tokens, actor, cells, alternating = false) {
	const enemies = opponents(tokens, actor);
	if (!enemies.length) return [];
	const exits = [];
	const seen = /* @__PURE__ */ new Set();
	for (let i = 1; i < cells.length; i++) {
		const from = cells[i - 1], to = cells[i];
		for (const enemy of enemies) {
			if (seen.has(enemy.id) || !leavesReach(enemy, actor, from, to, alternating)) continue;
			exits.push({
				id: enemy.id,
				from: {
					x: from.x,
					y: from.y
				},
				to: {
					x: to.x,
					y: to.y
				}
			});
			seen.add(enemy.id);
		}
	}
	return exits;
}
var Route$1 = class {
	at;
	cost;
	diagonals;
	steps;
	order;
	#previous;
	constructor(at, cost, diagonals, order, previous) {
		this.at = at;
		this.cost = cost;
		this.diagonals = diagonals;
		this.steps = previous ? previous.steps + 1 : 0;
		this.order = order;
		this.#previous = previous;
	}
	get previous() {
		return this.#previous;
	}
	get cells() {
		const cells = [];
		for (let step = this; step; step = step.#previous) cells.push(step.at);
		return cells.reverse();
	}
};
function spansWall(token, at, grid, ground) {
	const side = span(token);
	if (ground?.relief && spansRelief(ground.relief, at, side)) return true;
	if (side === 1 || !ground?.blocked) return false;
	const { blocked } = ground;
	const right = at.x + side - 1, bottom = at.y + side - 1;
	for (let y = at.y; y <= bottom; y++) for (let x = at.x; x <= right; x++) {
		if (blocked[y * grid.cols + x] === "0") continue;
		const from = {
			x,
			y
		};
		if (x < right && blockedStep(blocked, grid, from, {
			x: x + 1,
			y
		})) return true;
		if (y === bottom) continue;
		if (blockedStep(blocked, grid, from, {
			x,
			y: y + 1
		})) return true;
		if (x < right && blockedStep(blocked, grid, from, {
			x: x + 1,
			y: y + 1
		})) return true;
		if (x > at.x && blockedStep(blocked, grid, from, {
			x: x - 1,
			y: y + 1
		})) return true;
	}
	return false;
}
function coveringAnchors(grid, side, x, y, width, visit) {
	const left = Math.max(0, x - side + 1), right = Math.min(grid.cols - side + 1, x + width);
	const top = Math.max(0, y - side + 1), bottom = Math.min(grid.rows - side + 1, y + width);
	for (let j = top; j < bottom; j++) for (let i = left; i < right; i++) visit(j * grid.cols + i);
}
function sweptSteps(grid, side, blocked) {
	if (side === 1 || !blocked) return blocked;
	const size = grid.cols * grid.rows;
	if (blocked.length !== size || /[^a-f\d]/i.test(blocked)) return "f".repeat(size);
	const steps = new Uint8Array(size);
	for (let i = 0; i < size; i++) {
		if (blocked[i] === "0") continue;
		const bits = Number.parseInt(blocked[i], 16);
		coveringAnchors(grid, side, i % grid.cols, Math.floor(i / grid.cols), 1, (k) => {
			steps[k] |= bits;
		});
	}
	return Array.from(steps, (n) => n.toString(16)).join("");
}
function planMove(tokens, actor, turn, dest, includeOverrun = false, grid = defaultGrid, fog, options = {}) {
	const { cols, rows } = grid;
	const side = span(actor);
	const { alternating = false, strictness = "block", mode = modeOf(actor) } = options;
	const waypoints = options.waypoints?.map(({ x, y }) => ({
		x,
		y
	})) ?? [];
	const mine = turn === actor.id;
	const checked = strictness !== "off";
	const relief = options.ground?.relief;
	const ground = checked ? options.ground : void 0;
	const blocked = sweptSteps(grid, side, ground?.blocked);
	const walls = { blocked: ground?.blocked };
	const transition = compileRelief(relief, grid, side);
	const difficult = ground?.difficult ? revealedCells(ground.difficult, grid) : void 0;
	const rate = turn ? movementRate(actor, mode) : 1;
	const prior = mine && actor.movement?.odd ? 1 : 0;
	const parity = (diagonals) => (prior + diagonals) % 2;
	const index = ({ x, y }) => y * cols + x;
	const revealed = revealedCells(fog, grid);
	const isRevealed = (t) => fullyVisible(t, grid, revealed);
	const visible = tokens.filter(isRevealed);
	const allowStep = checked ? options.allowStep ?? fearLimit(actor, visible, alternating) : void 0;
	const occupied = /* @__PURE__ */ new Map();
	for (const other of visible) {
		if (other.id === actor.id || !!other.hidden !== !!actor.hidden) continue;
		const forbidden = hostile(actor, other) && Math.abs(sizeRank(actor) - sizeRank(other)) < 2;
		const share = sizeOf(actor) === "tiny" && sizeOf(other) === "tiny";
		coveringAnchors(grid, side, other.x, other.y, span(other), (key) => {
			const slot = occupied.get(key) ?? {
				forbidden: false,
				full: false,
				count: 0
			};
			slot.count++;
			slot.forbidden ||= forbidden;
			slot.full ||= !share || slot.count >= 4;
			occupied.set(key, slot);
		});
	}
	const clear = 1, rough = 2, barrier = 3;
	const cache = side > 1 && (revealed || difficult || blocked) ? new Uint8Array(cols * rows) : void 0;
	function terrain(x, y, key) {
		if (transition?.blocked(key)) return barrier;
		if (side === 1) return revealed && !revealed.has(key) ? barrier : difficult?.has(key) ? rough : clear;
		if (!cache) return clear;
		if (cache[key]) return cache[key];
		if (blocked && blocked[key] !== "0" && spansWall(actor, {
			x,
			y
		}, grid, walls)) return cache[key] = barrier;
		let result = clear;
		for (let j = y; j < y + side; j++) for (let i = x; i < x + side; i++) {
			const k = j * cols + i;
			if (revealed && !revealed.has(k)) return cache[key] = barrier;
			if (difficult?.has(k)) result = rough;
		}
		return cache[key] = result;
	}
	const canEnter = (at) => fits(actor, grid, at) && terrain(at.x, at.y, index(at)) !== barrier;
	function rank(cost, steps, diagonals, other) {
		return cost - other.cost || (alternating ? steps - other.steps : 0) || diagonals - other.diagonals;
	}
	const compare = (a, b) => rank(a.cost, a.steps, a.diagonals, b) || b.order - a.order;
	function frontier(point) {
		if (!point) return priorityQueue(compare);
		const { x, y } = point;
		function estimate(route) {
			const dx = Math.abs(x - route.at.x), dy = Math.abs(y - route.at.y);
			const extra = alternating ? Math.floor((Math.min(dx, dy) + parity(route.diagonals)) / 2) : 0;
			return route.cost + (Math.max(dx, dy) + extra) * 5 * rate;
		}
		return priorityQueue((a, b) => estimate(a) - estimate(b) || compare(a, b));
	}
	const size = cols * rows;
	const state = (key, diagonals) => alternating && diagonals % 2 ? key + size : key;
	const best = /* @__PURE__ */ new Map();
	let queue = frontier(waypoints[0]);
	let order = 0;
	function enqueue(route) {
		best.set(state(index(route.at), route.diagonals), route);
		queue.push(route);
	}
	function cheapest(key) {
		const even = best.get(key), odd = alternating ? best.get(key + size) : void 0;
		return odd && (!even || compare(odd, even) < 0) ? odd : even;
	}
	const valid = canUseMode(actor, mode) && isRevealed(actor) && waypoints.length <= 12 && waypoints.every(canEnter);
	if (valid) enqueue(new Route$1({
		x: actor.x,
		y: actor.y
	}, 0, 0, order++));
	function search(limit, target, arrivals = 1) {
		for (;;) {
			const current = queue.peek();
			if (!current || current.cost >= limit) return;
			queue.pop();
			if (best.get(state(index(current.at), current.diagonals)) !== current) continue;
			for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
				const x = current.at.x + dx, y = current.at.y + dy;
				if (!dx && !dy || x < 0 || x + side > cols || y < 0 || y + side > rows) continue;
				const key = y * cols + x;
				const surface = terrain(x, y, key);
				if (surface === barrier) continue;
				const other = occupied.get(key);
				if (checked && turn && other?.forbidden) continue;
				if (blocked !== void 0 && blockedStep(blocked, grid, current.at, {
					x,
					y
				})) continue;
				const edge = transition?.step(current.at, {
					x,
					y
				});
				if (edge === "blocked") continue;
				if (allowStep && !allowStep(current.at, {
					x,
					y
				})) continue;
				const diagonal = dx && dy ? 1 : 0;
				const diagonals = current.diagonals + diagonal;
				const doubled = alternating && diagonal && parity(current.diagonals);
				const slow = checked && turn && other || surface === rough || edge === "difficult";
				const cost = current.cost + 5 * (doubled ? 2 : 1) * (rate + (slow ? 1 : 0));
				const prev = best.get(state(key, diagonals));
				if (prev && rank(cost, current.steps + 1, diagonals, prev) >= 0) continue;
				enqueue(new Route$1({
					x,
					y
				}, cost, diagonals, order++, current));
			}
			if (target && sameCell(current.at, target) && --arrivals === 0) return;
		}
	}
	let next = 0;
	function expand(limit, target) {
		while (queue.peek() && next < waypoints.length) {
			const point = waypoints[next++];
			search(1e400, point, alternating ? 2 : 1);
			const key = index(point);
			const even = best.get(key), odd = best.get(key + size);
			best.clear();
			queue = frontier(waypoints[next]);
			if (even) enqueue(even);
			if (odd) enqueue(odd);
		}
		search(limit, target);
	}
	function pathsWithin(limit) {
		const paths = /* @__PURE__ */ new Map();
		if (next < waypoints.length && limit < distance([actor, ...waypoints], alternating) * rate) return paths;
		expand(limit);
		for (const route of best.values()) {
			if (route.cost <= 0 || route.cost > limit) continue;
			const key = index(route.at);
			if (!occupied.get(key)?.full && route === cheapest(key)) paths.set(coord(route.at), route);
		}
		return paths;
	}
	const { spent } = actor.movement;
	const budget = mine ? movementBudget(actor, mode) : effectiveSpeed(actor, mode);
	const remaining = Math.max(0, budget - (mine ? spent : 0));
	let all;
	let reachable;
	const plan = {
		get paths() {
			return all ??= pathsWithin(1e400);
		},
		get reachable() {
			return reachable ??= checked ? pathsWithin(remaining) : this.paths;
		},
		isRevealed,
		alternating,
		waypoints,
		strictness,
		exits: [],
		budget,
		remaining,
		mine,
		free: !turn
	};
	if (!dest) return plan;
	if (!valid || !canEnter(dest)) plan.reason = "blocked";
	else if (sameCell(actor, dest) && waypoints.every((at) => sameCell(actor, at))) return plan;
	else if (occupied.get(index(dest))?.full) plan.reason = "occupied";
	else {
		expand(1e400, dest);
		plan.path = cheapest(index(dest));
		if (!plan.path) plan.reason = "blocked";
		else if (turn && !mine) plan.reason = "access";
		else if (mine && checked) {
			if (plan.path.cost > remaining) plan.reason = "range";
			if (!plan.reason || includeOverrun || strictness === "warn") plan.exits = reachExits(visible, actor, plan.path.cells, alternating);
		}
	}
	return plan;
}
// packages/shared/src/table/areas.ts
var epsilon$1 = 1e-10;
function areaPolygon({ kind, origin, angle, size, width }) {
	if (kind === "sphere" || kind === "cylinder") return [];
	const length = size / 5;
	const half = (kind === "line" ? width / 5 : length) / 2;
	const radians = angle * Math.PI / 180;
	const dx = angle === 90 || angle === 270 ? 0 : Math.cos(radians);
	const dy = angle === 0 || angle === 180 ? 0 : Math.sin(radians);
	const point = (forward, side) => ({
		x: origin.x + forward * dx - side * dy,
		y: origin.y + forward * dy + side * dx
	});
	const far = [point(length, -half), point(length, half)];
	return kind === "cone" ? [{ ...origin }, ...far] : [
		point(0, -half),
		...far,
		point(0, half)
	];
}
function circleTest({ origin, size }) {
	const r = size / 5;
	const arc = (t) => Math.sqrt(Math.max(0, r * r - t * t));
	const integral = (t) => (t * arc(t) + r * r * Math.asin(t / r)) / 2;
	return (col, row) => {
		const x = Math.abs(col + .5 - origin.x) - .5;
		const y = Math.abs(row + .5 - origin.y) - .5;
		if (x * x + y * y >= r * r) return false;
		if ((x + 1) ** 2 + (y + 1) ** 2 <= r * r) return true;
		const a = Math.max(x, arc(y + 1));
		const b = Math.min(x + 1, arc(y));
		return a - x + integral(b) - integral(a) - y * (b - a) >= .4999999999;
	};
}
function polygonTest(vertices) {
	const axes = [{
		x: 1,
		y: 0
	}, {
		x: 0,
		y: 1
	}];
	for (const [i, a] of vertices.entries()) {
		const b = vertices[(i + 1) % vertices.length];
		const length = Math.hypot(b.x - a.x, b.y - a.y);
		axes.push({
			x: (a.y - b.y) / length,
			y: (b.x - a.x) / length
		});
	}
	const bands = axes.map(({ x, y }) => {
		const projections = vertices.map((v) => x * v.x + y * v.y);
		const half = (Math.abs(x) + Math.abs(y)) / 2;
		return {
			x,
			y,
			min: Math.min(...projections) - half,
			max: Math.max(...projections) + half
		};
	});
	return (col, row) => bands.every(({ x, y, min, max }) => {
		const center = (col + .5) * x + (row + .5) * y;
		return center > min + epsilon$1 && center < max - epsilon$1;
	});
}
function areaCells(area, { cols, rows } = defaultGrid) {
	const vertices = areaPolygon(area);
	const intersects = vertices.length ? polygonTest(vertices) : circleTest(area);
	const cells = [];
	for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (intersects(x, y)) cells.push({
		x,
		y
	});
	return cells;
}
// packages/web/src/table/Areas.tsx
var shapes = {
	cone: {
		name: msg("Конус"),
		icon: Cone,
		size: msg("Длина")
	},
	cube: {
		name: msg("Куб"),
		icon: Box,
		size: msg("Ребро")
	},
	sphere: {
		name: msg("Сфера"),
		icon: Circle,
		size: msg("Радиус")
	},
	cylinder: {
		name: msg("Цилиндр"),
		icon: Cylinder,
		size: msg("Радиус")
	},
	line: {
		name: msg("Линия"),
		icon: MoveHorizontal,
		size: msg("Длина")
	}
};
var radial = (kind) => kind === "sphere" || kind === "cylinder";
/** Count each affected creature once, including each miniature sharing a cell. */
function areaTargets(tokens, cells) {
	if (!cells.length) return [];
	const covered = new Set(cells.map(coord));
	return tokens.filter((token) => footprint(token).some((cell) => covered.has(coord(cell))));
}
/** This layer intercepts the pointer even above a token. Never start a move while aiming. */
function AimArea({ grid: { cols, rows }, directed, change }) {
	const drag = useRef(null);
	function point(event) {
		const rect = event.currentTarget.getBoundingClientRect();
		return {
			x: (event.clientX - rect.left) * cols / rect.width,
			y: (event.clientY - rect.top) * rows / rect.height
		};
	}
	function snap(p) {
		return {
			x: Math.max(0, Math.min(cols, Math.round(p.x))),
			y: Math.max(0, Math.min(rows, Math.round(p.y)))
		};
	}
	function aim(event) {
		if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
		const p = point(event);
		if (!directed) {
			const { x, y } = snap(p);
			change({
				x: String(x),
				y: String(y)
			});
		} else {
			const dx = p.x - drag.current.x, dy = p.y - drag.current.y;
			if (Math.hypot(dx, dy) > .75) change({ angle: String((Math.round(Math.atan2(dy, dx) * 180 / Math.PI) + 360) % 360) });
		}
	}
	return /* @__PURE__ */ jsx("div", {
		className: "area-aim",
		onPointerDown: (event) => {
			if (event.button !== 0 || !event.isPrimary) return;
			event.currentTarget.setPointerCapture(event.pointerId);
			drag.current = snap(point(event));
			change({
				x: String(drag.current.x),
				y: String(drag.current.y)
			});
		},
		onPointerMove: aim,
		onPointerUp: aim,
		onLostPointerCapture: () => {
			drag.current = null;
		}
	});
}
function AreaLayer({ grid, template, cells, draft }) {
	const { kind, size, origin } = template;
	const outline = radial(kind) ? /* @__PURE__ */ jsx("circle", {
		cx: origin.x,
		cy: origin.y,
		r: size / 5
	}) : /* @__PURE__ */ jsx("polygon", { points: areaPolygon(template).map((p) => p.x + "," + p.y).join(" ") });
	return /* @__PURE__ */ jsxs("svg", {
		className: "area-layer",
		"data-testid": draft ? "area-draft" : "area-shared",
		viewBox: `0 0 ${grid.cols} ${grid.rows}`,
		preserveAspectRatio: "none",
		role: "img",
		"aria-label": shapes[kind].name + " · " + size + msg(" фт"),
		children: [
			cells.length > 512 ? /* @__PURE__ */ jsx("path", {
				className: "area-cell",
				d: cells.map((p) => `M${p.x} ${p.y}h1v1h-1Z`).join("")
			}) : cells.map((p) => /* @__PURE__ */ jsx("rect", {
				className: "area-cell",
				x: p.x,
				y: p.y,
				width: "1",
				height: "1"
			}, coord(p))),
			/* @__PURE__ */ jsxs("g", {
				fill: "none",
				strokeLinejoin: "round",
				children: [/* @__PURE__ */ jsx("g", {
					stroke: "#361d22",
					strokeWidth: ".095",
					children: outline
				}), /* @__PURE__ */ jsx("g", {
					stroke: "#fff1db",
					strokeWidth: ".047",
					strokeDasharray: draft ? ".17 .09" : void 0,
					children: outline
				})]
			}),
			/* @__PURE__ */ jsx("circle", {
				cx: origin.x,
				cy: origin.y,
				r: ".115",
				fill: "#ff754d",
				stroke: "#fff1db",
				strokeWidth: ".045"
			})
		]
	});
}
msg("Кисть"), msg("Нажмите на клетку или проведите кистью по карте."), msg("Прямоугольник"), msg("Протяните от одной угловой клетки до противоположной."), msg("Контур"), msg("Отметьте вершины многоугольника на узлах сетки. Нажмите на первую вершину, чтобы замкнуть контур.");
/** The board handles no token gestures while this transparent hit target is active. */
function FogLayer({ grid, mask, master, placement }) {
	const { cols, rows } = grid;
	const pattern = useId();
	const drag = useRef(void 0);
	const [stroke, setStroke] = useState();
	const cancel = () => {
		drag.current = void 0;
		setStroke(void 0);
	};
	useEffect(cancel, [
		placement?.mask,
		placement?.kind,
		placement?.locked
	]);
	const visible = placement ? placement.locked ? placement.mask : stroke ?? placement.mask : mask;
	const path = useMemo(() => fogPath(visible, grid), [visible, grid]);
	const points = placement?.points ?? [];
	function point(event, node = false) {
		const box = event.currentTarget.getBoundingClientRect();
		const snap = (offset, span, count) => {
			const units = offset * count / span;
			return Math.max(0, node ? Math.min(count, Math.round(units)) : Math.min(count - 1, Math.floor(units)));
		};
		return {
			x: snap(event.clientX - box.left, box.width, cols),
			y: snap(event.clientY - box.top, box.height, rows)
		};
	}
	function paint(event, end = false) {
		const active = drag.current;
		if (!placement || placement.locked || active?.id !== event.pointerId) return;
		const at = point(event);
		if (!sameCell(at, active.last)) {
			const brush = placement.kind === "brush";
			active.mask = paintFog(brush ? active.mask : placement.mask, grid, {
				...placement,
				points: [brush ? active.last : active.start, at]
			}, placement.reveal);
			active.last = at;
			setStroke(active.mask);
		}
		if (end) {
			placement.commit(active.mask);
			cancel();
		}
	}
	return /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsxs("svg", {
		className: "fog-layer" + (master ? " master" : ""),
		"data-testid": placement ? "fog-draft" : "fog-shared",
		viewBox: `0 0 ${cols} ${rows}`,
		preserveAspectRatio: "none",
		"aria-hidden": "true",
		children: [
			master && /* @__PURE__ */ jsx("defs", { children: /* @__PURE__ */ jsxs("pattern", {
				id: pattern,
				width: "1",
				height: "1",
				patternUnits: "userSpaceOnUse",
				children: [/* @__PURE__ */ jsx("rect", {
					width: "1",
					height: "1",
					fill: "#07131e",
					opacity: ".55"
				}), /* @__PURE__ */ jsx("path", {
					d: "M0 .5L.5 0M0 1L1 0M.5 1L1 .5",
					stroke: "#b0d0db",
					opacity: ".25",
					strokeWidth: ".022"
				})]
			}) }),
			/* @__PURE__ */ jsx("path", {
				d: path,
				fill: master ? `url(#${pattern})` : "#101a20",
				shapeRendering: "crispEdges"
			}),
			points.length > 0 && /* @__PURE__ */ jsxs("g", {
				fill: "none",
				stroke: "#ffda99",
				strokeWidth: ".045",
				children: [
					/* @__PURE__ */ jsx("polyline", { points: points.map((p) => p.x + "," + p.y).join(" ") }),
					points.length >= 3 && /* @__PURE__ */ jsx("line", {
						x1: points[0].x,
						y1: points[0].y,
						x2: points.at(-1).x,
						y2: points.at(-1).y,
						strokeDasharray: ".15 .1"
					}),
					points.map(({ x, y }, i) => /* @__PURE__ */ jsx("circle", {
						cx: x,
						cy: y,
						r: i ? ".1" : ".15",
						fill: "#112324"
					}, i))
				]
			})
		]
	}), placement && /* @__PURE__ */ jsx("div", {
		className: "fog-aim",
		"data-testid": "fog-aim",
		onPointerDown: (event) => {
			if (!event.isPrimary || event.button !== 0 || placement.locked) return;
			if (placement.kind === "polygon") return placement.vertex(point(event, true));
			event.currentTarget.setPointerCapture(event.pointerId);
			const start = point(event);
			const mask = paintFog(placement.mask, grid, {
				...placement,
				points: [start, start]
			}, placement.reveal);
			drag.current = {
				start,
				last: start,
				mask,
				id: event.pointerId
			};
			setStroke(mask);
		},
		onPointerMove: (event) => paint(event),
		onPointerUp: (event) => paint(event, true),
		onPointerCancel: cancel,
		onLostPointerCapture: cancel
	})] });
}
// packages/web/src/table/Marks.tsx
var kinds = {
	trap: {
		name: msg("Ловушка"),
		icon: TriangleAlert
	},
	cache: {
		name: msg("Тайник"),
		icon: Package
	},
	door: {
		name: msg("Дверь"),
		icon: DoorClosed
	},
	exit: {
		name: msg("Выход"),
		icon: LogOut
	},
	note: {
		name: msg("Заметка"),
		icon: StickyNote
	}
};
var fullMark = (mark) => "kind" in mark;
var position$1 = ({ x, y }, { cols, rows }) => ({
	left: x * 100 / cols + "%",
	top: y * 100 / rows + "%"
});
function AimMark({ grid, placement }) {
	const [at, setAt] = useState(placement.mark ?? {
		x: 0,
		y: 0
	});
	const { pick, locked, mark } = placement;
	useEffect(() => {
		if (mark) setAt({
			x: mark.x,
			y: mark.y
		});
	}, [mark?.x, mark?.y]);
	return /* @__PURE__ */ jsx("button", {
		type: "button",
		className: "mark-aim",
		"data-testid": "mark-aim",
		autoFocus: true,
		disabled: locked,
		"aria-label": msg("Выбрать клетку ") + coord(at) + msg(" для метки"),
		onKeyDown: (event) => {
			const { key } = event;
			if (!key.startsWith("Arrow")) return;
			event.preventDefault();
			const x = at.x + (key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : 0);
			const y = at.y + (key === "ArrowUp" ? -1 : key === "ArrowDown" ? 1 : 0);
			if (inBounds({
				x,
				y
			}, grid)) setAt({
				x,
				y
			});
		},
		onClick: (event) => {
			if (!event.detail) return pick(at);
			const box = event.currentTarget.getBoundingClientRect();
			const x = Math.floor((event.clientX - box.left) * grid.cols / box.width);
			const y = Math.floor((event.clientY - box.top) * grid.rows / box.height);
			if (inBounds({
				x,
				y
			}, grid)) pick({
				x,
				y
			});
		},
		children: /* @__PURE__ */ jsx("span", {
			style: position$1(at, grid),
			children: coord(at)
		})
	});
}
/** Outside the GM's edit mode the entire layer is transparent to token gestures. */
function MarksLayer({ view, placement }) {
	if (!view.marks?.length && !placement) return null;
	const grid = view.grid ?? defaultGrid;
	const draft = placement?.mark;
	const marks = view.marks?.filter((m) => (!draft || !placement.from || !sameCell(m, placement.from)) && (view.markRevision != null ? inBounds(m, grid) : visibleCell(view.fog, grid, m) && !fullMark(m))) ?? [];
	if (draft) marks.push(draft);
	return /* @__PURE__ */ jsxs(Fragment, { children: [marks.map((m) => {
		const privateMark = fullMark(m) && !m.revealed;
		const Icon = fullMark(m) ? kinds[m.kind].icon : MapPin;
		const classes = [
			"map-mark",
			privateMark && "secret",
			m === draft && "draft",
			m.y === 0 && "top-row",
			view.tokens.some((t) => sameCell(m, t)) && "occupied"
		].filter(Boolean).join(" ");
		return /* @__PURE__ */ jsxs("div", {
			className: classes,
			style: position$1(m, grid),
			"data-testid": "mark-" + coord(m),
			role: "img",
			"aria-label": (m.label || (fullMark(m) ? kinds[m.kind].name : msg("Метка"))) + " · " + coord(m),
			children: [/* @__PURE__ */ jsx(Icon, {}), m.label && /* @__PURE__ */ jsx("span", {
				style: {
					left: m.x === 0 ? 0 : void 0,
					right: m.x === grid.cols - 1 ? 0 : void 0
				},
				children: m.label
			})]
		}, m === draft ? "draft" : coord(m));
	}), placement && /* @__PURE__ */ jsx(AimMark, {
		grid,
		placement
	})] });
}
// packages/web/src/table/Signals.tsx
function canShare(view, points) {
	return clearLine(points, view.grid ?? defaultGrid, view.fog) && points.every((p) => !view.tokens.some((t) => t.hidden && sameCell(t, p)) || view.tokens.some((t) => !t.hidden && sameCell(t, p)));
}
function useSignals(view, send, disabled) {
	const [points, edit] = useState();
	const [warning, warn] = useState("");
	const grid = view.grid ?? defaultGrid;
	const gm = view.activeId != null;
	const blocked = !!(view.paused || view.pendingMove || view.curtain || gm && view.activeId !== view.locationId);
	const active = !!points && !blocked;
	const update = (next) => {
		edit(next);
		warn("");
	};
	const close = () => update();
	useLayoutEffect(close, [
		view.locationId,
		view.mapRevision,
		view.map,
		view.art?.id,
		view.fog,
		grid.cols,
		grid.rows,
		blocked
	]);
	const open = () => {
		if (!disabled && !blocked) update([]);
	};
	const undo = () => {
		if (points?.length && !disabled) update(points.slice(0, -1));
	};
	const locked = blocked || disabled;
	const Button = gm ? ToolButton : "button";
	const reason = view.curtain ? msg("Сначала верните карту игрокам.") : gm && view.activeId !== view.locationId ? msg("Линейка доступна в локации, которую видят игроки.") : locked ? msg("Дождитесь завершения движения и возобновления игры.") : void 0;
	const controls = /* @__PURE__ */ jsxs(Button, {
		type: "button",
		className: "ruler-open",
		"data-testid": "ruler-open",
		"aria-label": msg("Линейка"),
		"aria-keyshortcuts": gm ? "R" : void 0,
		"aria-pressed": active,
		disabled: locked,
		title: reason ?? (active ? msg("Закрыть линейку") : msg("Линейка") + (gm ? " · R" : "") + msg(". Удерживайте клетку, чтобы указать её группе.")),
		onClick: active ? close : open,
		children: [/* @__PURE__ */ jsx(Ruler, {}), /* @__PURE__ */ jsx("span", { children: msg("Линейка") })]
	});
	const board = {
		controls,
		points: active ? points : void 0,
		ping: locked || active ? void 0 : (cell) => {
			if (canShare(view, [cell])) send({
				type: "signal",
				points: [cell]
			});
		},
		add(cell) {
			if (!active || locked || points.length >= 24) return;
			if (points.length && sameCell(points.at(-1), cell)) return;
			const next = [...points, cell];
			if (!canShare(view, next)) return warn(msg("Выберите открытый путь и видимые цели."));
			update(next);
		}
	};
	const obscured = active && points.length > 0 && !canShare(view, points);
	return {
		board,
		active,
		controls,
		panel: active ? /* @__PURE__ */ jsxs("div", {
			className: "ruler-panel",
			"data-testid": "ruler-panel",
			children: [
				/* @__PURE__ */ jsxs("div", {
					role: "status",
					children: [/* @__PURE__ */ jsxs("strong", {
						"data-testid": "ruler-distance",
						children: [distance(points, view.alternating), msg(" фт")]
					}), /* @__PURE__ */ jsx("small", { children: warning || (obscured ? msg("Цель скрыта. Измените путь.") : points.length === 0 ? msg("Укажите начало пути.") : points.length === 1 ? msg("Укажите следующую клетку.") : points.length >= 24 ? msg`Максимальное число точек — ${24}.` : msg("Добавьте точки или покажите путь без перемещения.")) })]
				}),
				/* @__PURE__ */ jsx(Button, {
					type: "button",
					"data-testid": "ruler-undo",
					disabled: locked || !points.length,
					title: reason ?? (points.length ? msg("Убрать последнюю точку") : msg("Для отмены сначала укажите точку.")),
					"aria-label": msg("Убрать последнюю точку"),
					onClick: undo,
					children: /* @__PURE__ */ jsx(Undo2, {})
				}),
				/* @__PURE__ */ jsx(Button, {
					type: "button",
					"data-testid": "ruler-clear",
					disabled: locked || !points.length,
					title: reason ?? (points.length ? msg("Очистить путь") : msg("Путь уже пуст.")),
					"aria-label": msg("Очистить путь"),
					onClick: () => update([]),
					children: /* @__PURE__ */ jsx(Eraser, {})
				}),
				/* @__PURE__ */ jsxs(Button, {
					type: "button",
					className: "primary",
					"data-testid": "ruler-send",
					disabled: locked || points.length < 2 || obscured,
					title: reason ?? (obscured ? msg("Выберите открытый путь.") : points.length < 2 ? msg("Укажите начало и конец пути.") : msg("Показать путь группе без перемещения фигур.")),
					onClick: () => send({
						type: "signal",
						points
					}, close),
					children: [/* @__PURE__ */ jsx(Send, {}), msg("Показать всем")]
				}),
				/* @__PURE__ */ jsx("button", {
					type: "button",
					"data-testid": "ruler-close",
					title: msg("Закрыть линейку"),
					"aria-label": msg("Закрыть линейку"),
					onClick: close,
					children: /* @__PURE__ */ jsx(X, {})
				})
			]
		}) : void 0,
		open,
		close,
		undo
	};
}
function PingPointer({ left, top, author, label }) {
	const anchor = useRef(null);
	const [side, setSide] = useState({
		west: left >= 50,
		north: top >= 50
	});
	useLayoutEffect(() => {
		const point = anchor.current;
		const layer = point.parentElement;
		const frame = layer.closest(".scroller") ?? layer;
		function place() {
			const p = point.getBoundingClientRect(), board = layer.getBoundingClientRect(), box = frame.getBoundingClientRect();
			const west = p.left - Math.max(board.left, box.left), east = Math.min(board.right, box.right) - p.left;
			const north = p.top - Math.max(board.top, box.top), south = Math.min(board.bottom, box.bottom) - p.top;
			setSide({
				west: west >= east,
				north: north >= south,
				width: Math.max(west, east)
			});
		}
		place();
		const observer = new ResizeObserver(place);
		observer.observe(frame);
		observer.observe(layer);
		frame.addEventListener("scroll", place);
		return () => {
			frame.removeEventListener("scroll", place);
			observer.disconnect();
		};
	}, [left, top]);
	return /* @__PURE__ */ jsxs("span", {
		className: "signal-anchor",
		ref: anchor,
		style: {
			left: left + "%",
			top: top + "%"
		},
		"data-west": side.west,
		"data-north": side.north,
		children: [/* @__PURE__ */ jsx("svg", {
			className: "signal-arrow",
			"data-testid": "signal-arrow",
			viewBox: "0 0 32 32",
			"aria-hidden": "true",
			children: /* @__PURE__ */ jsx("path", {
				d: "M2 2 25 7 16 11 30 25 25 30 11 16 7 25Z",
				fill: "currentColor",
				stroke: "#0b1416",
				strokeWidth: "2.6"
			})
		}), /* @__PURE__ */ jsxs("span", {
			className: "signal-label",
			style: { maxWidth: side.width },
			children: [
				/* @__PURE__ */ jsx("span", { children: author }),
				" · ",
				label
			]
		})]
	});
}
function SignalLayer({ view, draft }) {
	const signal = view.signal;
	const points = draft ?? signal?.points;
	const grid = view.grid ?? defaultGrid;
	if (!points?.length || view.paused || view.curtain || view.fogged || !clearLine(points, grid, view.fog)) return null;
	const { cols, rows } = grid;
	const actor = !draft && signal?.from ? view.tokens.find((t) => t.id === signal.from) : void 0;
	if (!draft && signal?.from && (!actor || !visibleToken(view.fog, grid, actor))) return null;
	const author = actor?.name ?? msg("Мастер");
	const end = points.at(-1);
	const left = (end.x + .5) * 100 / cols;
	const top = (end.y + .5) * 100 / rows;
	const previous = points.at(-2);
	const right = previous && previous.x !== end.x && left > 35 && left < 65 ? previous.x > end.x : left >= 50;
	const above = previous && previous.y !== end.y && top > 35 && top < 65 ? previous.y > end.y : top >= 50;
	const route = points.length > 1;
	const line = points.map((p) => p.x + .5 + "," + (p.y + .5)).join(" ");
	const label = route ? distance(points, view.alternating) + msg(" фт") : coord(end);
	return /* @__PURE__ */ jsxs("div", {
		className: "signal-layer" + (draft ? " draft" : ""),
		style: { color: actor?.color ?? (draft ? "#87f4de" : "#ffda7d") },
		"data-testid": draft ? "ruler-draft" : route ? "signal-route" : "signal-ping",
		role: "img",
		"aria-label": (draft ? msg("Линейка") : author) + " · " + label,
		children: [
			route && /* @__PURE__ */ jsxs("svg", {
				viewBox: `0 0 ${cols} ${rows}`,
				preserveAspectRatio: "none",
				"aria-hidden": "true",
				children: [
					/* @__PURE__ */ jsx("polyline", {
						points: line,
						stroke: "#10191e",
						strokeWidth: ".145"
					}),
					/* @__PURE__ */ jsx("polyline", {
						points: line,
						stroke: "currentColor",
						strokeWidth: ".078"
					}),
					points.slice(0, -1).map((p, i) => /* @__PURE__ */ jsx("circle", {
						cx: p.x + .5,
						cy: p.y + .5,
						r: i ? .11 : .17,
						fill: "currentColor",
						stroke: "#10191e",
						strokeWidth: ".045"
					}, i))
				]
			}),
			/* @__PURE__ */ jsx("span", {
				className: "signal-ring" + (draft || route ? "" : " pulse"),
				style: {
					left: left + "%",
					top: top + "%"
				}
			}),
			!draft && !route && /* @__PURE__ */ jsx(PingPointer, {
				left,
				top,
				author,
				label
			}),
			!draft && route && /* @__PURE__ */ jsxs("span", {
				className: "signal-label",
				style: {
					[right ? "right" : "left"]: (right ? 100 - left : left) + "%",
					[above ? "bottom" : "top"]: (above ? 100 - top : top) + "%",
					maxWidth: (right ? left : 100 - left) + "%"
				},
				children: [
					author,
					" · ",
					label
				]
			})
		]
	});
}
// packages/web/src/table/route-portion.ts
var computed = /* @__PURE__ */ new WeakMap();
/** The price belongs to a node in the route, not to a number of squares.
* A prefix can end on an ally, or have a different canonical route when
* truncated before a waypoint (especially with alternating diagonals).
* Only offer an endpoint if the normal server planner replays that prefix. */
function routePortion(plan, view, actor) {
	if (!plan.mine || plan.reason !== "range" || !plan.remaining || !plan.path || view.self !== actor.id || view.turn !== actor.id || !view.initiative || view.pendingMove) return;
	if (computed.has(plan)) return computed.get(plan);
	const waypoints = plan.waypoints ?? [];
	for (let part = plan.path.previous; part?.previous; part = part.previous) {
		if (part.cost > plan.remaining || sameCell(part.at, actor)) continue;
		const cells = part.cells;
		let count = 0;
		for (const cell of cells) {
			if (count >= waypoints.length) break;
			while (count < waypoints.length && sameCell(cell, waypoints[count])) count++;
		}
		const used = waypoints.slice(0, count);
		const replay = planMove(view.tokens, actor, view.turn, part.at, false, view.grid, view.fog, {
			ground: view.ground,
			strictness: view.strictness,
			alternating: view.alternating,
			waypoints: used
		});
		if (replay.reason || replay.path?.cost !== part.cost) continue;
		const path = replay.path.cells;
		if (path.length !== cells.length || !path.every((p, i) => sameCell(p, cells[i]))) continue;
		const result = {
			at: part.at,
			cost: part.cost,
			cells,
			waypoints: used
		};
		computed.set(plan, result);
		return result;
	}
	computed.set(plan, void 0);
}
// packages/web/src/table/relief-draft.ts
var atHeight = (value, p) => value.heights[heightKey(p)] ?? 0;
function edgeCells(key) {
	const [x, y, axis] = key.split(",");
	const a = {
		x: Number(x),
		y: Number(y)
	};
	return [a, axis === "E" ? {
		...a,
		x: a.x + 1
	} : {
		...a,
		y: a.y + 1
	}];
}
function neighbours({ x, y }) {
	return [
		{
			x,
			y: y - 1
		},
		{
			x: x + 1,
			y
		},
		{
			x,
			y: y + 1
		},
		{
			x: x - 1,
			y
		}
	];
}
function obstacle(value, from, dest, side, grid, fog) {
	const dx = dest.x - from.x, dy = dest.y - from.y;
	const count = Math.max(Math.abs(dx), Math.abs(dy));
	let a = from;
	for (let i = 1; i <= count; i++) {
		const b = {
			x: from.x + Math.round(dx * i / count),
			y: from.y + Math.round(dy * i / count)
		};
		if (fog && !visibleCell(fog, grid, b)) return;
		if (reliefStep(value, a, b, side) === "blocked") for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
			const p = {
				x: a.x + x,
				y: a.y + y
			}, q = {
				x: b.x + x,
				y: b.y + y
			};
			const mids = [{
				x: q.x,
				y: p.y
			}, {
				x: p.x,
				y: q.y
			}];
			for (const point of mids) for (const [left, right] of [[p, point], [point, q]]) {
				if (left.x === right.x && left.y === right.y) continue;
				const key = edgeKey(left, right);
				const kind = value.edges[key];
				if (kind && reliefStep(value, left, right) === "blocked") return {
					key,
					kind,
					difference: Math.abs(atHeight(value, left) - atHeight(value, right))
				};
			}
		}
		a = b;
	}
}
// packages/web/src/table/ReliefInk.tsx
var edgeNames = {
	ledge: msg("Уступ"),
	cliff: msg("Отвесная скала"),
	gentle: msg("Плавный склон"),
	steep: msg("Крутой склон"),
	stairs: msg("Лестница"),
	ask: msg("С разрешения мастера"),
	pass: msg("Проход"),
	forward: msg("Только вправо или вниз"),
	back: msg("Только влево или вверх")
};
var signedFeet = (height) => msg`${height > 0 ? "+" : ""}${height} фт`;
function routeNote(value, start, at, side, grid, fog, path) {
	if (spansExcluded(value, at, side)) return msg("Здесь нет места для фигуры в границах поля.");
	const hit = obstacle(value, start, at, side, grid, fog);
	const transitions = /* @__PURE__ */ new Set();
	for (let i = 1; path && i < path.length; i++) {
		const from = path[i - 1], to = path[i];
		if (from.x !== to.x && from.y !== to.y) continue;
		const kind = value.edges[edgeKey(from, to)];
		if (kind) transitions.add(kind);
	}
	if (hit) {
		const name = edgeNames[hit.kind];
		const edge = hit.difference ? msg`${name} · перепад ${hit.difference} фт` : name;
		if (transitions.has("stairs")) return msg`${edge}. Путь по лестнице.`;
		return path ? msg`${edge}. Путь в обход.` : msg`${edge}. Прямой шаг закрыт.`;
	}
	const height = atHeight(value, at);
	if (transitions.has("steep")) return msg("Крутой склон · трудная местность");
	if (transitions.has("stairs")) return msg`Лестница · высота у цели ${signedFeet(height)}`;
	if (height || atHeight(value, start)) return msg`Высота у цели ${signedFeet(height)}`;
}
function ReliefNote({ actor, view, at, path }) {
	const relief = view.ground?.relief ?? view.terrain?.relief;
	if (!relief) return null;
	const note = routeNote(relief, actor, at, span(actor), view.grid ?? defaultGrid, view.self ? view.fog : void 0, path);
	return note ? /* @__PURE__ */ jsx("small", {
		className: "relief-note",
		"data-testid": "relief-note",
		children: note
	}) : null;
}
function seam(key, kind, value, editing) {
	const [a, b] = edgeCells(key);
	const dx = b.x - a.x, dy = b.y - a.y;
	const x = b.x, y = b.y;
	const point = (t, v = 0) => (x + dy * t + dx * v).toFixed(2) + " " + (y + dx * t + dy * v).toFixed(2);
	const line = (start, end, offset = 0) => "M" + point(start, offset) + "L" + point(end, offset);
	const tooth = (t, length) => "M" + point(t) + "L" + point(t, length);
	const down = atHeight(value, a) >= atHeight(value, b) ? 1 : -1;
	const arrow = (dir) => "M" + point(.36) + "L" + point(.5, dir * .15) + "L" + point(.64);
	if (editing) {
		const gap = line(0, .2) + line(.8, 1);
		const tip = (d) => "M" + point(.36, .06 * d) + "L" + point(.5, .2 * d) + "L" + point(.64, .06 * d);
		switch (kind) {
			case "ledge":
			case "cliff": {
				const cliff = kind === "cliff";
				const marks = cliff ? [
					.08,
					.24,
					.4,
					.56,
					.72,
					.88
				] : [
					.13,
					.37,
					.63,
					.87
				];
				const lower = down === 1 ? b : a;
				const notch = (step) => {
					const turn = value.edges[edgeKey(lower, {
						x: lower.x + dy * step,
						y: lower.y + dx * step
					})];
					return turn === "cliff" || turn === "ledge";
				};
				const trimStart = notch(-1), trimEnd = notch(1);
				return line(0, 1) + (cliff ? line(0, 1, .075 * down) : "") + marks.map((p, i) => trimStart && p < .25 || trimEnd && p > .75 ? "" : tooth(p, down * ((cliff ? .3 : .21) - .055 * (i % 2)))).join("");
			}
			case "steep": return line(0, 1) + arrow(down) + tooth(.19, .13 * down) + tooth(.81, .13 * down);
			case "gentle": return gap + "M" + point(.3, -.09 * down) + "L" + point(.7, .09 * down);
			case "stairs": return gap + line(.3, .7, -.16) + line(.3, .7) + line(.3, .7, .16) + "M" + point(.3, -.24) + "L" + point(.3, .24) + "M" + point(.7, -.24) + "L" + point(.7, .24);
			case "ask": return gap + "M" + point(.26) + "L" + point(.5, .24) + "L" + point(.74) + "L" + point(.5, -.24) + "Z";
			case "pass": return gap + tip(1) + tip(-1);
			case "forward": return gap + tip(1) + tooth(.5, -.18) + tooth(.5, .18);
			case "back": return gap + tip(-1) + tooth(.5, .18) + tooth(.5, -.18);
		}
	}
	switch (kind) {
		case "cliff": return line(0, 1) + line(0, 1, .09 * down) + tooth(.22, down * .24) + tooth(.5, down * .24) + tooth(.78, down * .24);
		case "ledge": return line(0, 1) + tooth(.22, down * .17) + tooth(.78, down * .17);
		case "steep": return line(0, 1) + arrow(down);
		case "gentle": return line(0, .38) + line(.62, 1);
		case "stairs": return line(.2, .8) + line(.2, .8, .16) + line(.2, .8, -.16);
		case "ask": return line(.3, .7, .2) + "L" + point(.7, -.2) + "L" + point(.3, -.2) + "Z";
		case "pass": return arrow(1) + arrow(-1);
		case "forward": return arrow(1);
		case "back": return arrow(-1);
	}
}
/** Keep the number inside its own patch when possible. On a small overview
* prefer the largest regions and leave markers and the trial path clear.
* Hovering a cell always gives the exact value, including tiny islands. */
function editorBadges(regions, relief, grid, { tokens, trail, side = 1, cellPixels = 65, baseline }) {
	const badges = [];
	if (!regions.length) return badges;
	const mask = /* @__PURE__ */ new Set();
	function reserve(p, size) {
		for (let x = p.x; x < p.x + size; x++) for (let y = p.y; y < p.y + size; y++) mask.add(heightKey({
			x,
			y
		}));
	}
	for (const token of tokens ?? []) reserve(token, span(token));
	for (const p of trail ?? []) reserve(p, side);
	const natural = Math.max(36 / cellPixels, Math.min(1, 65 / cellPixels));
	function place({ zone, height, cx, cy }) {
		const label = signedFeet(height);
		const extent = zone.reduce((b, p) => ({
			left: Math.min(p.x, b.left),
			right: Math.max(p.x + 1, b.right)
		}), {
			left: grid.cols,
			right: 0
		});
		const plate = .48 + label.length * .2 + (height ? .84 : 0);
		const scale = height ? Math.max(35 / cellPixels, Math.min(natural, (extent.right - extent.left - .38) / plate)) : natural;
		const width = plate * scale;
		const half = width / 2, h = .34 * scale;
		if (width > grid.cols || 2 * h > grid.rows) return;
		let best;
		let bestCost = 1e400;
		for (const cell of zone) {
			const middle = Math.max(cell.x, Math.min(cell.x + 1, cx));
			const x = Math.max(half, Math.min(grid.cols - half, height ? middle : cell.x + .5));
			const y = Math.max(h, Math.min(grid.rows - h, cell.y + .5));
			let cost = (x - cx) ** 2 + (y - cy) ** 2;
			if (cost >= bestCost) continue;
			if (badges.some((b) => Math.abs(b.x - x) < (b.width + width) / 2 + .1 * scale && Math.abs(b.y - y) < .8 * scale)) continue;
			for (let i = Math.floor(x - half); i < x + half; i++) for (let j = Math.floor(y - h); j < y + h; j++) {
				const p = {
					x: i,
					y: j
				};
				if (mask.has(heightKey(p)) || spansExcluded(relief, p)) cost = 1e400;
				else if (atHeight(relief, p) !== height) cost += 3;
			}
			if (cost < bestCost) {
				bestCost = cost;
				best = {
					x,
					y,
					label,
					height,
					width,
					scale
				};
			}
		}
		if (best) badges.push(best);
	}
	const largest = [...regions].sort((a, b) => b.zone.length - a.zone.length).slice(0, 128);
	for (const region of largest) place(region);
	const main = largest[0];
	if (baseline && main.zone.length >= 4 && badges.length && badges.length < 24) {
		const zone = [];
		for (const { x, y } of main.zone) {
			const p = {
				x,
				y: y + 1
			};
			if (!inBounds(p, grid) || atHeight(relief, p) !== 0) continue;
			const further = {
				x,
				y: y + 2
			};
			zone.push(inBounds(further, grid) && !atHeight(relief, further) ? further : p);
		}
		place({
			zone,
			height: 0,
			cx: main.cx,
			cy: main.cy + 2
		});
	}
	return badges;
}
function HeightBadge({ x, y, label, height, width, scale }) {
	const half = width / scale / 2;
	const colour = height < 0 ? "#8dd5ff" : height > 0 ? "#ffd16c" : "#f7eeca";
	return /* @__PURE__ */ jsxs("g", {
		className: "elevation-badge",
		"data-height": height,
		transform: "translate(" + x + " " + y + ") scale(" + scale + ")",
		children: [
			/* @__PURE__ */ jsx("path", {
				d: "M" + (.1 - half) + " -.33 H" + (half - .1) + " l.10 .10 v.46 l-.10 .10 H" + (.1 - half) + " l-.10 -.10 v-.46 Z",
				fill: "#091714",
				fillOpacity: ".96",
				stroke: colour,
				strokeWidth: ".025"
			}),
			height !== 0 && /* @__PURE__ */ jsx("path", {
				d: "M0 .14 L.17 -.15 L.27 .02 L.36 -.09 L.52 .14",
				fill: "none",
				stroke: colour,
				strokeWidth: ".038",
				strokeLinejoin: "round",
				strokeLinecap: "round",
				transform: "translate(" + (.25 - half) + " 0)"
			}),
			/* @__PURE__ */ jsx("text", {
				textAnchor: "middle",
				x: height ? .37 : 0,
				y: ".125",
				fill: "#fff6df",
				fontSize: ".35",
				fontWeight: "500",
				children: label
			})
		]
	});
}
function contours(value, grid, avoid, side = 1, editing, targetBadge) {
	const regions = [];
	let lowerRim = "";
	const completed = /* @__PURE__ */ new Set();
	const labels = [];
	let above = "", below = "", outline = "";
	for (const [key, height] of Object.entries(value.heights)) {
		if (completed.has(key)) continue;
		const [x, y] = key.split(",").map(Number);
		const zone = [{
			x,
			y
		}];
		let totalX = 0, totalY = 0;
		completed.add(key);
		for (const p of zone) {
			totalX += p.x;
			totalY += p.y;
			const square = "M" + p.x + " " + p.y + "h1v1h-1Z";
			if (height > 0) above += square;
			else below += square;
			for (const q of neighbours(p)) if (height !== atHeight(value, q) || !inBounds(q, grid)) {
				const segment = "M" + Math.max(p.x, q.x) + " " + Math.max(p.y, q.y) + (p.x === q.x ? "h1" : "v1");
				if (editing && value.edges[edgeKey(p, q)]) continue;
				if (editing && height < 0) lowerRim += segment;
				else outline += segment;
			} else if (!completed.has(heightKey(q))) {
				completed.add(heightKey(q));
				zone.push(q);
			}
		}
		if (editing) {
			regions.push({
				zone,
				height,
				cx: totalX / zone.length + .5,
				cy: totalY / zone.length + .5
			});
			continue;
		}
		if (targetBadge && avoid && zone.some((p) => p.x === avoid.x && p.y === avoid.y)) continue;
		const distance = (p) => {
			const overlaps = avoid && p.x >= avoid.x - 1 && p.x <= avoid.x + side && p.y >= avoid.y && p.y < avoid.y + side;
			return (p.x - totalX / zone.length) ** 2 + (p.y - totalY / zone.length) ** 2 + (overlaps ? 100 : 0);
		};
		if (labels.length < 128) labels.push({
			cell: zone.reduce((a, b) => distance(a) <= distance(b) ? a : b),
			height
		});
	}
	return {
		above,
		below,
		outline,
		lowerRim,
		labels,
		regions
	};
}
var ReliefInk = memo(function ReliefInk({ value, grid, editing, highlight, avoid, targetBadge, side, tokens, trail, cellPixels, baseline }) {
	const paths = useMemo(() => {
		const groups = /* @__PURE__ */ new Map();
		for (const [key, kind] of Object.entries(value.edges)) groups.set(kind, (groups.get(kind) ?? "") + seam(key, kind, value, editing));
		return Array.from(groups);
	}, [value, editing]);
	const { above, below, outline, lowerRim, labels, regions } = useMemo(() => contours(value, grid, avoid, side, editing, targetBadge), [
		value,
		grid,
		avoid,
		side,
		editing,
		targetBadge
	]);
	const badges = useMemo(() => editorBadges(regions, value, grid, {
		tokens,
		trail,
		side,
		cellPixels,
		baseline
	}), [
		regions,
		value,
		grid,
		tokens,
		trail,
		side,
		cellPixels,
		baseline
	]);
	const stripes = useId();
	const holes = useMemo(() => {
		let path = "";
		if (value.bounds || value.excluded) for (let y = 0; y < grid.rows; y++) {
			let start = 0;
			for (let x = 0; x <= grid.cols; x++) {
				if (x < grid.cols && spansExcluded(value, {
					x,
					y
				})) continue;
				if (start < x) path += "M" + start + " " + y + "H" + x + "v1H" + start + "Z";
				start = x + 1;
			}
		}
		return path;
	}, [value, grid]);
	return /* @__PURE__ */ jsxs("svg", {
		className: "relief-ink" + (editing ? " editing" : ""),
		viewBox: "0 0 " + grid.cols + " " + grid.rows,
		preserveAspectRatio: "none",
		"aria-hidden": "true",
		"data-testid": "relief-ink",
		children: [
			above && /* @__PURE__ */ jsx("path", {
				d: above,
				fill: editing ? "#ffc13e" : "#ffc14b",
				opacity: editing ? .44 : .18
			}),
			below && /* @__PURE__ */ jsx("path", {
				d: below,
				fill: editing ? "#4799fb" : "#5294ff",
				opacity: editing ? .45 : .22
			}),
			lowerRim && /* @__PURE__ */ jsx("path", {
				d: lowerRim,
				className: "zone-rim low"
			}),
			outline && (editing ? /* @__PURE__ */ jsx("path", {
				d: outline,
				className: "zone-rim"
			}) : /* @__PURE__ */ jsx("path", {
				d: outline,
				stroke: "#ffedb1",
				strokeWidth: ".03",
				opacity: ".85"
			})),
			holes && /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("defs", { children: /* @__PURE__ */ jsxs("pattern", {
				id: stripes,
				width: ".6",
				height: ".6",
				patternUnits: "userSpaceOnUse",
				children: [/* @__PURE__ */ jsx("rect", {
					width: ".6",
					height: ".6",
					fill: "#081114",
					fillOpacity: ".63"
				}), /* @__PURE__ */ jsx("path", {
					d: "M0 .6L.6 0",
					stroke: "#f7cdae",
					strokeOpacity: ".55",
					strokeWidth: ".05"
				})]
			}) }), /* @__PURE__ */ jsx("path", {
				d: holes,
				fill: "url(#" + stripes + ")",
				"data-testid": "relief-excluded"
			})] }),
			value.bounds && /* @__PURE__ */ jsx("rect", {
				...value.bounds,
				stroke: "#95fcdc",
				strokeWidth: ".07",
				fill: "none"
			}),
			/* @__PURE__ */ jsxs("g", {
				className: "relief-seams",
				children: [highlight && value.edges[highlight] && /* @__PURE__ */ jsx("path", {
					className: "hit",
					d: seam(highlight, value.edges[highlight], value, editing)
				}), paths.map(([kind, d]) => /* @__PURE__ */ jsxs("g", {
					"data-edge": kind,
					children: [/* @__PURE__ */ jsx("path", {
						className: "backing",
						d
					}), /* @__PURE__ */ jsx("path", { d })]
				}, kind))]
			}),
			badges.map((b) => /* @__PURE__ */ jsx(HeightBadge, { ...b }, b.x + "," + b.y)),
			labels.map(({ cell: p, height }) => {
				const label = signedFeet(height);
				const width = label.length * .19 + .3;
				const x = Math.max(width / 2, Math.min(grid.cols - width / 2, p.x + .5));
				return /* @__PURE__ */ jsxs("g", {
					transform: "translate(" + x + " " + (p.y + .5) + ")",
					children: [/* @__PURE__ */ jsx("rect", {
						x: -width / 2,
						y: "-.28",
						rx: ".1",
						width,
						height: ".56",
						fill: "#101917",
						fillOpacity: ".93",
						stroke: height < 0 ? "#96d6ff" : "#ffcf77",
						strokeWidth: ".03"
					}), /* @__PURE__ */ jsx("text", {
						textAnchor: "middle",
						y: ".115",
						fill: "#fff5de",
						fontSize: ".32",
						fontWeight: "700",
						children: label
					})]
				}, heightKey(p));
			})
		]
	});
});
// packages/web/src/table/RouteInk.tsx
var point = (p) => `${p.x * 100},${p.y * 100}`;
/** Render the actual step centres, with a continuous light casing for
* readability on dark art. Dots are in budget, dashes need another move. */
function RouteInk({ plan, actor, view, route, points }) {
	const portion = routePortion(plan, view, actor);
	const split = portion ? portion.cells.length - 1 : 0;
	const stop = portion && route[split];
	const end = route.at(-1), prior = route.at(-2);
	const angle = prior ? Math.atan2(end.y - prior.y, end.x - prior.x) * 180 / Math.PI : 0;
	const short = plan.reason === "range";
	const path = (cells) => "M" + cells.map(point).join("L");
	return /* @__PURE__ */ jsxs("g", {
		className: "route-ink",
		strokeLinejoin: "round",
		strokeLinecap: "round",
		fill: "none",
		"data-testid": "player-route",
		children: [
			/* @__PURE__ */ jsx("polyline", {
				points,
				stroke: "#22132f",
				strokeOpacity: ".75",
				strokeWidth: "22"
			}),
			/* @__PURE__ */ jsx("polyline", {
				points,
				stroke: "#fff8e7",
				strokeWidth: "17"
			}),
			short && /* @__PURE__ */ jsx("path", {
				d: path(route.slice(split)),
				stroke: "#924013",
				strokeWidth: "9",
				strokeDasharray: "22 20",
				"data-testid": "route-beyond"
			}),
			(!short || stop) && /* @__PURE__ */ jsx("path", {
				d: path(short ? route.slice(0, split + 1) : route),
				stroke: "#5c1876",
				strokeWidth: "12",
				strokeDasharray: ".01 26",
				"data-testid": "route-available"
			}),
			stop && /* @__PURE__ */ jsxs("g", {
				"data-testid": "route-stop",
				transform: "translate(" + point(stop) + ")",
				children: [/* @__PURE__ */ jsx("circle", {
					r: "21",
					fill: "#5c1876",
					stroke: "#fff8e7",
					strokeWidth: "6"
				}), /* @__PURE__ */ jsx("path", {
					d: "M-5 -7V7M5 -7V7",
					stroke: "white",
					strokeWidth: "5"
				})]
			}),
			prior && /* @__PURE__ */ jsxs("g", {
				transform: `translate(${point(end)}) rotate(${angle})`,
				"data-testid": "route-arrow",
				children: [/* @__PURE__ */ jsx("path", {
					d: "M-57 -15L-39 0L-57 15",
					stroke: "#fff8e7",
					strokeWidth: "18"
				}), /* @__PURE__ */ jsx("path", {
					d: "M-57 -15L-39 0L-57 15",
					stroke: short ? "#924013" : "#5c1876",
					strokeWidth: "9"
				})]
			})
		]
	});
}
function RouteTarget({ plan, actor, view, at, style }) {
	const terrain = view.ground?.relief;
	const grid = view.grid ?? defaultGrid;
	const size = span(actor);
	const height = terrain && plan.isRevealed({
		...actor,
		x: at.x,
		y: at.y
	}) ? atHeight(terrain, at) : void 0;
	const showHeight = height !== void 0 && (height !== 0 || !!atHeight(terrain, actor));
	const denied = !!plan.reason;
	const short = plan.reason === "range";
	const turn = short && plan.path?.cells.find((p) => Math.abs(p.x - at.x) >= 3);
	const left = turn ? turn.x < at.x : at.x + size / 2 > grid.cols / 2;
	const above = at.y + size >= grid.rows - 1 || actor.y > at.y && actor.y <= at.y + size + 1 && at.y > 0;
	return /* @__PURE__ */ jsxs("div", {
		className: "spot route-target" + (denied ? " denied" : ""),
		style,
		"data-over-budget": short || void 0,
		children: [/* @__PURE__ */ jsx("span", { children: denied && !short ? "×" : coord(at) }), showHeight && /* @__PURE__ */ jsxs("small", {
			className: "route-height",
			"data-testid": "route-height",
			"data-left": left || void 0,
			"data-above": above || void 0,
			children: [/* @__PURE__ */ jsx(Mountain, { "aria-hidden": "true" }), signedFeet(height)]
		})]
	});
}
msg("Границы поля"), msg("Исключить рамкой"), msg("Исключить контуром"), msg("Вернуть клетки");
msg("Кисть"), msg("Колесо меняет размер, правая кнопка стирает. Alt и щелчок берут высоту клетки."), msg("Контур"), msg("Обведите зону мышью или отметьте углы по очереди. Нажмите на первую точку, чтобы замкнуть контур."), msg("Рамка"), msg("Протяните прямоугольник между клетками или укажите два угла."), msg("Заливка"), msg("Нажмите внутри области. Заливка остановится у стены, перехода или другой высоты."), msg("Ластик"), msg("Вернуть высоту к нулю. Стены, туман и трудная местность сохранятся.");
msg("Пеший маршрут пройдёт в обход."), msg("Пеший переход закрыт в обе стороны."), msg("Откроет проход по лестнице."), msg("Обычный пеший переход."), msg("Расход как на трудной местности."), msg("Стены и закрытые двери останутся на месте."), msg("Вправо через вертикаль, вниз через горизонталь."), msg("Влево через вертикаль, вверх через горизонталь."), msg("До разрешения мастера путь идёт в обход."), msg("Убрать переход, сохранив высоты.");
// packages/web/src/table/Terrain.tsx
var tools = {
	select: {
		label: msg("Выбор"),
		icon: MousePointer2
	},
	wall: {
		label: msg("Стена"),
		icon: BrickWall
	},
	polyline: {
		label: msg("Ломаная"),
		icon: Waypoints
	},
	door: {
		label: msg("Дверь"),
		icon: DoorClosed
	},
	window: {
		label: msg("Окно"),
		icon: Columns2
	},
	brush: {
		label: msg("Местность"),
		icon: Brush
	}
};
var position = (p) => "(" + +p.x.toFixed(2) + ", " + +p.y.toFixed(2) + ")";
var stamps = [
	0,
	1,
	2
].map((radius) => {
	const square = {
		cols: 2 * radius + 1,
		rows: 2 * radius + 1
	};
	return fogPath(paintFog(void 0, square, {
		kind: "brush",
		radius,
		points: [{
			x: radius,
			y: radius
		}]
	}, false), square);
});
var WallPaths = memo(function WallPaths({ walls, ink }) {
	const lines = ink ?? wallPaths(walls);
	const { posts } = lines;
	return /* @__PURE__ */ jsxs("g", {
		className: "terrain-ink",
		children: [
			lines.wall && /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("path", {
				className: "edge",
				d: lines.wall
			}), /* @__PURE__ */ jsx("path", {
				className: "stone",
				d: lines.wall
			})] }),
			lines.window && /* @__PURE__ */ jsxs(Fragment, { children: [
				/* @__PURE__ */ jsx("path", {
					className: "frame",
					d: lines.window
				}),
				/* @__PURE__ */ jsx("path", {
					className: "glass",
					d: lines.window
				}),
				/* @__PURE__ */ jsx("path", {
					className: "pane",
					d: lines.window
				})
			] }),
			lines.door && /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("path", {
				className: "frame",
				d: lines.door
			}), /* @__PURE__ */ jsx("path", {
				className: "closed",
				d: lines.door
			})] }),
			lines.open && /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("path", {
				className: "edge gap",
				d: lines.open
			}), /* @__PURE__ */ jsx("path", {
				className: "open gap",
				d: lines.open
			})] }),
			posts && /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("path", {
				className: "edge",
				d: posts
			}), /* @__PURE__ */ jsx("path", {
				className: "post",
				d: posts
			})] })
		]
	});
});
var RoughCells = memo(function RoughCells({ mask, grid }) {
	const pattern = useId();
	const path = "M0 0H" + grid.cols + "V" + grid.rows + "H0Z" + fogPath(mask, grid);
	return /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("defs", { children: /* @__PURE__ */ jsxs("pattern", {
		id: pattern,
		width: "1",
		height: "1",
		patternUnits: "userSpaceOnUse",
		children: [/* @__PURE__ */ jsx("rect", {
			width: "1",
			height: "1",
			fill: "#ad5c24",
			opacity: ".45"
		}), /* @__PURE__ */ jsx("path", {
			d: "M.14 .7L.38 .3L.53 .54L.64 .38L.86 .7Z",
			fill: "#432f24",
			stroke: "#ffdea0",
			strokeWidth: ".05",
			strokeLinejoin: "round"
		})]
	}) }), /* @__PURE__ */ jsx("path", {
		d: path,
		fill: "url(#" + pattern + ")",
		fillRule: "evenodd",
		"data-testid": "terrain-difficult"
	})] });
});
function nearest(walls, point, radius) {
	let index = -1, distance = radius ** 2, at = point;
	for (let i = 0; i < walls.length; i++) {
		const { from, to } = walls[i];
		if (point.x < Math.min(from.x, to.x) - radius || point.x > Math.max(from.x, to.x) + radius || point.y < Math.min(from.y, to.y) - radius || point.y > Math.max(from.y, to.y) + radius) continue;
		const dx = to.x - from.x, dy = to.y - from.y;
		const t = ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy);
		const p = t <= 0 ? from : t >= 1 ? to : {
			x: from.x + t * dx,
			y: from.y + t * dy
		};
		const d = (p.x - point.x) ** 2 + (p.y - point.y) ** 2;
		if (d <= distance) {
			index = i;
			distance = d;
			at = p;
		}
	}
	return {
		index,
		at
	};
}
var empty = [];
/** The public layer draws only the server's geometry. A hit target exists only during editing. */
function TerrainLayer({ view, placement }) {
	const grid = view.grid ?? defaultGrid;
	const { cols, rows } = grid;
	const walls = view.terrain?.walls ?? empty;
	const count = view.ink?.count ?? walls.length;
	const difficult = view.ground?.difficult ?? view.terrain?.difficult;
	const { selected, tool, points = [], snap, radius = 0, locked } = placement ?? {};
	const [cursor, aim] = useState();
	const [first, setFirst] = useState();
	const [stroke, setStroke] = useState();
	const drag = useRef(void 0);
	const target = useRef(null);
	function cancel() {
		drag.current = void 0;
		setStroke(void 0);
		setFirst(void 0);
	}
	useLayoutEffect(() => {
		target.current?.focus({ preventScroll: true });
		aim(void 0);
	}, [
		tool,
		snap,
		view.locationId,
		view.mapRevision
	]);
	useEffect(cancel, [
		tool,
		snap,
		radius,
		placement?.difficult,
		view.terrainRevision,
		view.locationId,
		view.mapRevision,
		locked
	]);
	if (!placement && !count && !difficult) return null;
	const brush = tool === "brush";
	const line = tool && !brush && tool !== "select";
	const preview = first && !points.length ? [first] : points;
	const mask = placement && !locked && stroke ? stroke : difficult;
	function normalize(at, unit) {
		function axis(value, size) {
			const position = brush ? Math.floor(value) : line && snap ? Math.round(value) : +value.toFixed(4);
			return Math.max(0, Math.min(brush ? size - 1 : size, position));
		}
		const p = {
			x: axis(at.x, cols),
			y: axis(at.y, rows)
		};
		return !snap && (tool === "door" || tool === "window") ? nearest(walls, p, Math.min(.35, 10 / unit)).at : p;
	}
	function pointer(event) {
		const box = event.currentTarget.getBoundingClientRect();
		const unit = box.width / cols;
		return normalize({
			x: (event.clientX - box.left) / unit,
			y: (event.clientY - box.top) * rows / box.height
		}, unit);
	}
	function keyboard(target) {
		const board = target.getBoundingClientRect();
		const frame = target.closest(".camera-stage")?.getBoundingClientRect() ?? board;
		const unit = board.width / cols;
		const left = (frame.left - board.left) / unit, right = (frame.right - board.left) / unit;
		const top = (frame.top - board.top) / unit, bottom = (frame.bottom - board.top) / unit;
		return {
			at: cursor && cursor.x >= left && cursor.x <= right && cursor.y >= top && cursor.y <= bottom ? cursor : normalize({
				x: Math.floor((left + right) / 2),
				y: Math.floor((top + bottom) / 2)
			}, unit),
			unit
		};
	}
	function choose(at, unit, start) {
		if (!placement || locked) return;
		if (tool === "select") return placement.select(nearest(walls, at, Math.min(1, 12 / unit)).index);
		if (brush) return placement.paint([at]);
		if (points.length && sameCell(points.at(-1), at)) return;
		if (!points.length && start && !sameCell(start, at)) placement.draw([start, at]);
		else placement.draw([...points, at]);
	}
	function dab(active, at) {
		if (!placement) return;
		const last = active.points.at(-1);
		if (last && sameCell(last, at) || active.points.length >= 2e3) return;
		active.points.push(at);
		active.mask = paintFog(active.mask ?? difficult ?? fillFog(grid, false), grid, {
			kind: "brush",
			radius,
			points: last ? [last, at] : [at]
		}, placement.difficult);
		setStroke(active.mask);
	}
	return /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsxs("svg", {
		className: "terrain-layer" + (placement ? " editing" : ""),
		viewBox: "0 0 " + cols + " " + rows,
		preserveAspectRatio: "none",
		"aria-hidden": "true",
		"data-testid": "terrain-layer",
		"data-walls": count,
		children: [
			mask && /* @__PURE__ */ jsx(RoughCells, {
				grid,
				mask
			}),
			selected && /* @__PURE__ */ jsx("line", {
				className: "terrain-glow",
				x1: selected.from.x,
				y1: selected.from.y,
				x2: selected.to.x,
				y2: selected.to.y
			}),
			count > 0 && /* @__PURE__ */ jsx(WallPaths, {
				walls,
				ink: view.ink
			}),
			selected && [selected.from, selected.to].map(({ x, y }, i) => /* @__PURE__ */ jsx("circle", {
				className: "terrain-point",
				cx: x,
				cy: y,
				r: ".11"
			}, i)),
			line && preview.length > 0 && /* @__PURE__ */ jsxs(Fragment, { children: [
				/* @__PURE__ */ jsx("polyline", {
					className: "terrain-line",
					points: preview.map((p) => p.x + "," + p.y).join(" ")
				}),
				cursor && /* @__PURE__ */ jsx("line", {
					className: "terrain-line extending",
					x1: preview.at(-1).x,
					y1: preview.at(-1).y,
					x2: cursor.x,
					y2: cursor.y
				}),
				preview.map(({ x, y }, i) => /* @__PURE__ */ jsx("circle", {
					className: "terrain-point",
					cx: x,
					cy: y,
					r: ".09"
				}, i))
			] }),
			placement && cursor && !locked && (brush ? /* @__PURE__ */ jsx("path", {
				className: "terrain-line",
				d: stamps[radius],
				transform: "translate(" + (cursor.x - radius) + " " + (cursor.y - radius) + ")"
			}) : /* @__PURE__ */ jsx("circle", {
				className: "terrain-point",
				cx: cursor.x,
				cy: cursor.y,
				r: ".1"
			}))
		]
	}), placement && /* @__PURE__ */ jsx("button", {
		type: "button",
		className: "terrain-aim",
		"data-testid": "terrain-aim",
		ref: target,
		"aria-disabled": locked,
		"aria-keyshortcuts": "ArrowUp ArrowDown ArrowLeft ArrowRight Enter",
		"aria-label": tools[placement.tool].label + msg(" · Стрелки и Enter") + (cursor ? " · " + (brush ? coord(cursor) : position(cursor)) : ""),
		onPointerDown: (event) => {
			if (locked || !event.isPrimary || event.button !== 0) return;
			event.currentTarget.setPointerCapture(event.pointerId);
			const start = pointer(event);
			const active = {
				id: event.pointerId,
				start,
				x: event.clientX,
				y: event.clientY,
				points: []
			};
			drag.current = active;
			aim(start);
			if (brush) dab(active, start);
			else if (line) setFirst(start);
		},
		onPointerMove: (event) => {
			if (!event.isPrimary || locked) return;
			const at = pointer(event);
			aim(at);
			if (brush && drag.current?.id === event.pointerId) dab(drag.current, at);
		},
		onPointerUp: (event) => {
			const active = drag.current;
			if (!active || locked || active.id !== event.pointerId) return;
			const at = pointer(event);
			if (brush) {
				dab(active, at);
				if (active.mask !== (difficult ?? fillFog(grid, false))) placement.paint(active.points);
			} else {
				const moved = Math.hypot(event.clientX - active.x, event.clientY - active.y) > 4;
				choose(at, event.currentTarget.getBoundingClientRect().width / cols, moved ? active.start : void 0);
			}
			cancel();
		},
		onPointerLeave: () => aim(void 0),
		onLostPointerCapture: cancel,
		onPointerCancel: cancel,
		onKeyDown: (event) => {
			if (locked || !event.key.startsWith("Arrow")) return;
			event.preventDefault();
			const { at, unit } = keyboard(event.currentTarget);
			const step = !brush && !snap && event.altKey ? .1 : 1;
			const x = at.x + (event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0);
			const y = at.y + (event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0);
			aim(normalize({
				x,
				y
			}, unit));
		},
		onClick: (event) => {
			if (event.detail || locked) return;
			const { at, unit } = keyboard(event.currentTarget);
			aim(at);
			choose(at, unit);
		}
	})] });
}
// packages/shared/src/tiles/pyramid.ts
function buildLevels(width, height, tileSize) {
	const levels = [];
	for (let level = 0;; level++) {
		const scale = 1 / 2 ** level;
		const w = Math.max(1, Math.round(width * scale));
		const h = Math.max(1, Math.round(height * scale));
		levels.push({
			level,
			scale,
			width: w,
			height: h,
			cols: Math.ceil(w / tileSize),
			rows: Math.ceil(h / tileSize)
		});
		if (w <= tileSize && h <= tileSize) return levels;
	}
}
/**
* Picks the level to show when one map pixel covers `devicePxPerMapPx` device pixels:
* the coarsest level that still has at least one texel per device pixel.
* `minLevel` caps the resolution, e.g. a phone limited to a 4096 px map.
*/
function chooseLevel(info, devicePxPerMapPx, minLevel = 0) {
	const last = info.levels.length - 1;
	const raw = devicePxPerMapPx >= 1 ? 0 : Math.floor(Math.log2(1 / devicePxPerMapPx));
	return Math.min(last, Math.max(minLevel, raw));
}
/** Tiles of `level` that intersect `rect` (given in full-resolution map pixels), plus `margin` tiles around. */
function visibleTiles(info, level, rect, margin = 0) {
	const l = info.levels[level];
	if (!l) return [];
	const span = info.tileSize / l.scale;
	const c0 = Math.max(0, Math.floor(rect.x / span) - margin);
	const r0 = Math.max(0, Math.floor(rect.y / span) - margin);
	const c1 = Math.min(l.cols - 1, Math.floor((rect.x + rect.width) / span) + margin);
	const r1 = Math.min(l.rows - 1, Math.floor((rect.y + rect.height) / span) + margin);
	const out = [];
	for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) out.push({
		col,
		row
	});
	return out;
}
// packages/web/src/table/tile-load.ts
function loadTile(network, request, ready) {
	let pending;
	let timer;
	let delay = 1e3;
	function cancel() {
		clearTimeout(timer);
		network.removeEventListener("online", load);
		pending?.abort();
		pending = void 0;
	}
	function retry() {
		cancel();
		timer = setTimeout(load, delay);
		delay = Math.min(delay * 2, 3e4);
		network.addEventListener("online", load);
	}
	async function load() {
		cancel();
		pending = new AbortController();
		const { signal } = pending;
		timer = setTimeout(retry, 12e3);
		try {
			const blob = await request(signal);
			if (signal.aborted) return;
			clearTimeout(timer);
			pending = void 0;
			if (blob) ready(blob);
		} catch {
			if (!signal.aborted) retry();
		}
	}
	load();
	return cancel;
}
// packages/web/src/table/TileLayer.tsx
var tileSize = 1024;
function inFrame(layer, scroller, info) {
	const win = layer.ownerDocument.defaultView;
	const board = layer.getBoundingClientRect();
	const frame = win.frameElement;
	const scale = frame ? frame.getBoundingClientRect().width / win.innerWidth : 1;
	const clip = scroller?.getBoundingClientRect();
	const viewport = win.visualViewport;
	const vx = viewport?.offsetLeft ?? 0, vy = viewport?.offsetTop ?? 0;
	const left = Math.max(board.left, clip?.left ?? 0, vx);
	const top = Math.max(board.top, clip?.top ?? 0, vy);
	const right = Math.min(board.right, clip?.right ?? 1e400, vx + (viewport?.width ?? win.innerWidth));
	const bottom = Math.min(board.bottom, clip?.bottom ?? 1e400, vy + (viewport?.height ?? win.innerHeight));
	if (right <= left || bottom <= top || !scale) return [];
	const sx = board.width / info.width, sy = board.height / info.height;
	const level = chooseLevel(info, Math.max(sx, sy) * win.devicePixelRatio * scale * (viewport?.scale ?? 1));
	const layerInfo = info.levels[level];
	const span = tileSize / layerInfo.scale;
	const x = Math.floor((left - board.left) / sx), y = Math.floor((top - board.top) / sy);
	return visibleTiles(info, level, {
		x,
		y,
		width: Math.ceil((right - board.left) / sx) - 1 - x,
		height: Math.ceil((bottom - board.top) / sy) - 1 - y
	}).map(({ col, row }) => {
		const w = col === layerInfo.cols - 1 ? info.width - col * span : span;
		const h = row === layerInfo.rows - 1 ? info.height - row * span : span;
		const x = 100 * col * span / info.width, y = 100 * row * span / info.height;
		const tw = 100 * w / info.width, th = 100 * h / info.height;
		return {
			level,
			col,
			row,
			clip: `inset(${y}% ${100 - x - tw}% ${100 - y - th}% ${x}%)`,
			style: {
				left: x + "%",
				top: y + "%",
				width: tw + "%",
				height: th + "%"
			}
		};
	});
}
function TileImage({ view, tile, overview }) {
	const [src, setSrc] = useState();
	const image = useRef(void 0);
	const session = tileSession(view);
	useLayoutEffect(() => () => {
		if (image.current) URL.revokeObjectURL(image.current);
		image.current = void 0;
	}, []);
	useLayoutEffect(() => {
		if (image.current) return;
		return loadTile(window, (signal) => getTile(view, tile.level, tile.col, tile.row, signal), (blob) => {
			image.current = URL.createObjectURL(blob);
			setSrc(image.current);
		});
	}, [session]);
	if (src) return /* @__PURE__ */ jsx("img", {
		alt: "",
		src,
		style: tile.style
	});
	return overview ? /* @__PURE__ */ jsx("img", {
		alt: "",
		src: overview,
		style: {
			inset: 0,
			width: "100%",
			height: "100%",
			clipPath: tile.clip
		}
	}) : null;
}
function TileLayer({ view }) {
	const ref = useRef(null);
	const generation = JSON.stringify([
		view.campaign?.id,
		view.locationId,
		view.art.id,
		view.grid
	]);
	const [visible, setVisible] = useState();
	const [overview, setOverview] = useState();
	useLayoutEffect(() => {
		const layer = ref.current;
		setOverview(void 0);
		const win = layer.ownerDocument.defaultView;
		const scroller = layer.closest(".scroller");
		const localScroll = layer.getRootNode() === win.document ? null : scroller;
		const { cols, rows, cellPx } = view.grid;
		const width = Math.round(cols * cellPx), height = Math.round(rows * cellPx);
		const info = {
			name: view.art.id,
			width,
			height,
			tileSize,
			format: "webp",
			levels: buildLevels(width, height, tileSize)
		};
		let animation = 0;
		function update() {
			animation = 0;
			const tiles = inFrame(layer, scroller, info);
			setVisible((previous) => previous?.generation === generation && previous.tiles.length === tiles.length && previous.tiles.every((t, i) => t.level === tiles[i].level && t.col === tiles[i].col && t.row === tiles[i].row) ? previous : {
				generation,
				tiles
			});
		}
		function schedule() {
			if (!animation) animation = win.requestAnimationFrame(update);
		}
		const resize = new ResizeObserver(schedule);
		resize.observe(layer);
		if (scroller) resize.observe(scroller);
		const visibility = scroller ? new win.IntersectionObserver(schedule, { threshold: [0, 1] }) : void 0;
		if (scroller) visibility?.observe(scroller);
		const transform = new MutationObserver(schedule);
		if (win.frameElement) transform.observe(win.frameElement, {
			attributes: true,
			attributeFilter: ["style"]
		});
		win.addEventListener("scroll", schedule, true);
		localScroll?.addEventListener("scroll", schedule);
		win.addEventListener("resize", schedule);
		win.visualViewport?.addEventListener("resize", schedule);
		win.visualViewport?.addEventListener("scroll", schedule);
		schedule();
		return () => {
			win.cancelAnimationFrame(animation);
			resize.disconnect();
			visibility?.disconnect();
			transform.disconnect();
			win.removeEventListener("scroll", schedule, true);
			localScroll?.removeEventListener("scroll", schedule);
			win.removeEventListener("resize", schedule);
			win.visualViewport?.removeEventListener("resize", schedule);
			win.visualViewport?.removeEventListener("scroll", schedule);
		};
	}, [generation]);
	return /* @__PURE__ */ jsx("div", {
		ref,
		className: "tile-layer",
		"aria-hidden": "true",
		children: visible?.generation === generation && visible.tiles.map((tile) => /* @__PURE__ */ jsx(TileImage, {
			tile,
			view,
			overview: overview?.generation === generation ? overview.url : void 0
		}, `${generation}/${tile.level}/${tile.col}/${tile.row}`))
	});
}
// packages/web/src/table/Board.tsx
var background;
var Landscape = memo(function Landscape() {
	const canvas = useRef(null);
	useLayoutEffect(() => {
		const target = canvas.current;
		if (!background) {
			background = document.createElement("canvas");
			background.width = target.width;
			background.height = target.height;
			paint(background);
		}
		target.getContext("2d").drawImage(background, 0, 0);
	}, []);
	return /* @__PURE__ */ jsx("canvas", {
		ref: canvas,
		width: "1600",
		height: "900"
	});
});
function Avatar({ token, images, marker, view }) {
	const number = token.kind === "mob" && / (\d{1,3})$/.exec(token.name)?.[1];
	return /* @__PURE__ */ jsxs("span", {
		className: "avatar " + token.kind + (token.defeated ? " defeated" : ""),
		style: {
			color: token.color,
			borderColor: token.color
		},
		children: [
			token.portrait ? /* @__PURE__ */ jsx("img", {
				alt: "",
				src: images.get(token.portrait)
			}) : token.name[0]?.toUpperCase(),
			token.defeated && /* @__PURE__ */ jsx(CircleSlash2, {
				"aria-label": msg("Повержен"),
				className: "defeated-mark"
			}),
			marker?.kind && /* @__PURE__ */ jsx(ConditionRing, {
				kind: marker.kind,
				facing: token.figure?.facing ?? 0
			}),
			marker?.gauge && /* @__PURE__ */ jsx("span", {
				className: "token-health",
				"data-mode": marker.gauge.mode,
				"aria-hidden": "true",
				children: /* @__PURE__ */ jsx("span", { style: { width: marker.gauge.percent + "%" } })
			}),
			number && /* @__PURE__ */ jsx("span", {
				className: "badge",
				children: number
			}),
			token.hidden && /* @__PURE__ */ jsx(EyeOff, { className: "eye" }),
			view && /* @__PURE__ */ jsx(HeroSymbol, { token })
		]
	});
}
function figureLayout(tokens) {
	const occupied = /* @__PURE__ */ new Set();
	const tiny = /* @__PURE__ */ new Map();
	const rank = /* @__PURE__ */ new Map();
	const cellKey = (token, at) => (token.hidden ? "hidden-" : "") + coord(at);
	tokens.forEach((token, i) => {
		for (const p of footprint(token)) occupied.add(coord(p));
		if (sizeOf(token) !== "tiny") return;
		rank.set(token, i);
		const key = cellKey(token, token);
		const group = tiny.get(key) ?? [];
		group.push(i);
		tiny.set(key, group);
	});
	function box(token, at) {
		if (!token || sizeOf(token) !== "tiny") return {
			x: at.x,
			y: at.y,
			width: token ? span(token) : 1
		};
		const order = rank.get(token);
		const others = tiny.get(cellKey(token, at))?.filter((i) => i !== order) ?? [];
		if (!others.length) return {
			x: at.x + .25,
			y: at.y + .25,
			width: .5
		};
		const quarter = others.filter((i) => i < order).length % 4;
		return {
			x: at.x + quarter % 2 / 2,
			y: at.y + Math.floor(quarter / 2) / 2,
			width: .5,
			quarter
		};
	}
	function center(token, at) {
		const { x, y, width } = box(token, at);
		return {
			x: x + width / 2,
			y: y + width / 2
		};
	}
	return {
		occupied,
		box,
		center
	};
}
function GridLines({ cols, rows, color, opacity, thickness }) {
	const vertical = Array.from({ length: cols + 1 }, (_, x) => `M${x} 0V${rows}`).join("");
	const horizontal = Array.from({ length: rows + 1 }, (_, y) => `M0 ${y}H${cols}`).join("");
	return /* @__PURE__ */ jsx("svg", {
		className: "grid",
		viewBox: `0 0 ${cols} ${rows}`,
		preserveAspectRatio: "none",
		"aria-hidden": "true",
		children: /* @__PURE__ */ jsx("path", {
			d: vertical + horizontal,
			stroke: color,
			strokeWidth: thickness,
			opacity,
			vectorEffect: "non-scaling-stroke"
		})
	});
}
function Board({ view: source, spellTokens, images, selected, at, select, tokenMenu, target, getTargetState, aimOverlay, aimRisk, aimExclude, dragHero, zoom, drop, dropMonster, plan, placement, fogPlacement, markPlacement, terrainPlacement, signals }) {
	const editor = terrainPlacement?.tool === "relief" ? terrainPlacement : void 0;
	const picture = editor?.preview ?? source;
	const view = spellTokens ? {
		...picture,
		tokens: spellTokens,
		area: void 0
	} : picture;
	const grid = view.grid ?? defaultGrid;
	const { cols, rows } = grid;
	const aiming = !!(placement || fogPlacement || markPlacement || terrainPlacement);
	const ref = useRef(null);
	const measuring = !!signals?.points;
	const inspect = !!signals && !measuring && !aiming;
	const [details, setDetails] = useState();
	const enemy = inspect && details ? view.tokens.find((t) => t.id === details && t.kind === "mob") : void 0;
	useLayoutEffect(() => {
		if (!enemy && details) setDetails(void 0);
	}, [enemy, details]);
	const start = useRef(null);
	const ping = useRef(signals?.ping);
	function cancel() {
		if (!start.current) return;
		clearTimeout(start.current.timer);
		start.current.events.abort();
		if (start.current.release) queueMicrotask(start.current.release);
		start.current = null;
	}
	useLayoutEffect(() => {
		ping.current = signals?.ping;
	});
	useLayoutEffect(() => cancel, [
		aiming,
		measuring,
		!!signals?.ping,
		zoom,
		view.locationId,
		view.mapRevision,
		view.map,
		view.art?.id,
		view.fog,
		view.turn,
		cols,
		rows
	]);
	const self = view.tokens.find((t) => t.id === view.self);
	const { occupied, box, center } = figureLayout(view.tokens);
	const markers = boardMarkers(view);
	const focus = self && center(self, self);
	const inCombat = !!view.initiative;
	const myTurn = view.turn === view.self;
	useLayoutEffect(() => {
		const board = ref.current;
		if (!zoom || !board || !focus) return;
		const scroller = board.parentElement;
		const center = () => {
			const style = scroller.hasAttribute("data-battle") ? getComputedStyle(scroller) : void 0;
			const visible = (point, size, frame, pad, start = 0, end = 0) => {
				const desired = point * size - (start + frame - end) / 2;
				if (!style) return desired;
				return pad + Math.max(-start, Math.min(size - frame + end, desired));
			};
			scroller.scrollTo({
				left: visible(focus.x / cols, board.clientWidth, scroller.clientWidth, board.offsetLeft),
				top: visible(focus.y / rows, board.clientHeight, scroller.clientHeight, board.offsetTop, parseFloat(style?.scrollPaddingTop ?? "") || 0, parseFloat(style?.scrollPaddingBottom ?? "") || 0)
			});
		};
		center();
		const observer = new ResizeObserver(() => {
			if (!scroller.hasAttribute("data-map-gesture") && !scroller.hasAttribute("data-route-camera")) center();
		});
		observer.observe(scroller);
		return () => observer.disconnect();
	}, [
		zoom,
		focus?.x,
		focus?.y,
		self?.defeated,
		cols,
		rows,
		inCombat,
		myTurn
	]);
	const pathBox = `0 0 ${cols * 100} ${rows * 100}`;
	const actor = plan && view.tokens.find((t) => t.id === selected);
	const relief = view.ground?.relief ?? view.terrain?.relief;
	const highlight = relief && at && actor && obstacle(relief, actor, at, span(actor), grid, view.self ? view.fog : void 0);
	const largeRoute = actor && span(actor) > 1;
	const route = plan?.path?.cells.map((p) => center(actor, p));
	const points = route?.map((p) => p.x * 100 + "," + p.y * 100).join(" ");
	const reachable = plan?.mine && Array.from(plan.reachable.values(), ({ at: { x, y } }) => `M${100 * x + 2} ${100 * y + 2}h96v96h-96Z`).join("");
	const template = placement ? placement.preview : view.area;
	const cells = placement?.cells ?? (template ? areaCells(template, grid) : []);
	const covered = new Set(cells.map(coord));
	function position(p, token) {
		const { x, y, width } = box(token, p);
		return {
			left: x * 100 / cols + "%",
			top: y * 100 / rows + "%",
			width: Math.min(width, cols - x) * 100 / cols + "%",
			height: Math.min(width, rows - y) * 100 / rows + "%",
			"--facing": (token?.figure?.facing ?? 0) + "deg"
		};
	}
	function label(t) {
		const width = span(t), y = t.y + width - 1;
		if (view.preview && markers.has(t.id)) {
			const middle = t.x + width / 2;
			return {
				left: middle < cols / 3 ? 0 : void 0,
				right: middle > cols * 2 / 3 ? 0 : void 0,
				...t.y + width / 2 > rows / 2 ? {
					top: "auto",
					bottom: "95%"
				} : {}
			};
		}
		function space(x, step) {
			let n = 0;
			while (n < 4 && x >= 0 && x < cols && !occupied.has(coord({
				x,
				y
			}))) {
				n++;
				x += step;
			}
			return n;
		}
		const left = space(t.x - 1, -1), right = space(t.x + width, 1);
		const extension = left && right ? Math.min(left, right) : (left + right) / 2;
		return {
			left: !left ? 0 : void 0,
			right: !right ? 0 : void 0,
			"--tag-room": Math.min(300, 100 + extension * 100 / width) + "cqw"
		};
	}
	function cell(e) {
		const rect = ref.current.getBoundingClientRect();
		const x = Math.floor((e.clientX - rect.left) * cols / rect.width);
		const y = Math.floor((e.clientY - rect.top) * rows / rect.height);
		if (x >= 0 && y >= 0 && x < cols && y < rows) return {
			x,
			y
		};
	}
	return /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsxs("div", {
		className: "board" + (zoom ? " enlarged" : "") + (measuring ? " measuring" : "") + (largeRoute ? " figure-route" : ""),
		ref,
		style: {
			"--cols": cols,
			"--rows": rows
		},
		onClick: () => {},
		onContextMenu: (e) => {
			if (signals && !aiming) e.preventDefault();
		},
		onDragStart: cancel,
		onDragOver: (e) => {
			if (dropMonster && e.dataTransfer.types.includes("application/x-vtt-srd")) {
				e.preventDefault();
				e.dataTransfer.dropEffect = "copy";
			} else if (drop) e.preventDefault();
		},
		onDrop: (e) => {
			e.preventDefault();
			const file = e.dataTransfer.files[0];
			const dest = cell(e);
			if (aiming || measuring || !dest) return;
			const monster = e.dataTransfer.getData("application/x-vtt-srd");
			if (monster) dropMonster?.(monster, dest);
			else if (file) drop?.(file, dest);
		},
		onPointerDown: (e) => {
			if (aiming || !e.isPrimary || e.button !== 0 || !target && !signals) return;
			const dest = cell(e);
			if (!dest) return;
			const hit = e.target.closest("[data-id]")?.dataset.id;
			const id = hit && view.tokens.some((t) => t.id === hit && contains(t, dest)) ? hit : void 0;
			const threshold = 7;
			const events = new AbortController();
			const opts = { signal: events.signal };
			window.addEventListener("scroll", cancel, {
				...opts,
				capture: true
			});
			ref.current.parentElement?.addEventListener("scroll", cancel, opts);
			window.addEventListener("pointerdown", cancel, {
				...opts,
				capture: true
			});
			window.addEventListener("blur", cancel, opts);
			document.addEventListener("visibilitychange", cancel, opts);
			const timer = window.setTimeout(() => {
				cancel();
				ping.current?.(dest);
			}, 550);
			const token = id && view.tokens.find((t) => t.id === id);
			const grab = token && contains(token, dest) ? {
				x: dest.x - token.x,
				y: dest.y - token.y
			} : void 0;
			start.current = {
				x: e.clientX,
				y: e.clientY,
				pointer: e.pointerId,
				id,
				grab,
				threshold,
				events,
				timer,
				moved: false
			};
		},
		onPointerCancel: cancel,
		onPointerLeave: cancel,
		onLostPointerCapture: cancel,
		onPointerMoveCapture: (e) => {
			const from = start.current;
			if (!from || from.moved || from.pointer !== e.pointerId) return;
			if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > from.threshold) {
				clearTimeout(from.timer);
				from.moved = true;
				if (dragHero && !measuring && from.id && view.tokens.some((t) => t.id === from.id && t.kind === "hero")) {
					dragHero(from.id);
					from.release = () => dragHero(null);
				}
			}
		},
		onPointerUp: (e) => {
			const from = start.current;
			if (!from || from.pointer !== e.pointerId) return;
			cancel();
			if (aiming || e.button !== 0) return;
			const dest = cell(e);
			if (!dest) return;
			if (from.moved || Math.hypot(e.clientX - from.x, e.clientY - from.y) > from.threshold) {
				if (from.id && !measuring && false);
			} else if (measuring) signals?.add(dest);
			else if (from.id && false);
			else if (from.id && !signals) target?.(dest, from.id);
			else if (inspect && from.id && view.tokens.some((t) => t.kind === "mob" && t.id === from.id)) setDetails(from.id);
			else target?.(dest);
		},
		children: [
			picture.art && picture.grid ? /* @__PURE__ */ jsx(TileLayer, { view: picture }) : view.map ? /* @__PURE__ */ jsx("img", {
				src: images.get(view.map),
				alt: ""
			}) : view.blank ? null : /* @__PURE__ */ jsx(Landscape, {}),
			/* @__PURE__ */ jsx(GridLines, { ...grid }),
			/* @__PURE__ */ jsx(TerrainLayer, {
				view,
				placement: terrainPlacement?.tool === "relief" ? void 0 : terrainPlacement
			}),
			editor ? editor.layer : relief && (at || relief.show && !view.self && view.terrainRevision == null) && /* @__PURE__ */ jsx(ReliefInk, {
				value: relief,
				grid,
				highlight: highlight?.key,
				avoid: at,
				targetBadge: !!plan && !!actor && actor.id === view.self,
				side: actor && span(actor)
			}),
			/* @__PURE__ */ jsx(SightLayer, { view }),
			plan?.mine && /* @__PURE__ */ jsxs("svg", {
				className: "path",
				viewBox: pathBox,
				preserveAspectRatio: "none",
				"aria-hidden": "true",
				children: [/* @__PURE__ */ jsx("path", {
					fill: "#07171c62",
					fillRule: "evenodd",
					d: `M0 0H${100 * cols}V${100 * rows}H0Z${reachable}`
				}), reachable && /* @__PURE__ */ jsx("path", {
					d: reachable,
					fill: "#42edcc30",
					stroke: "#9af5d9aa",
					strokeWidth: "2"
				})]
			}),
			view.trail && false,
			(view.fog || fogPlacement) && /* @__PURE__ */ jsx(FogLayer, {
				grid,
				mask: view.fog,
				master: view.fogRevision != null,
				placement: fogPlacement
			}),
			template && /* @__PURE__ */ jsx(AreaLayer, {
				grid,
				template,
				cells,
				draft: !!placement
			}),
			aimOverlay?.(center),
			plan && route && /* @__PURE__ */ jsx("svg", {
				className: "path",
				viewBox: pathBox,
				preserveAspectRatio: "none",
				"aria-hidden": "true",
				children: actor && view.self === actor.id && points ? /* @__PURE__ */ jsx(RouteInk, {
					plan,
					view,
					actor,
					route,
					points
				}) : /* @__PURE__ */ jsxs("g", {
					fill: plan.reason ? "#ff977f" : "#ffde8e",
					stroke: "#192726",
					children: [
						/* @__PURE__ */ jsx("polyline", {
							fill: "none",
							strokeWidth: "14",
							points
						}),
						/* @__PURE__ */ jsx("polyline", {
							fill: "none",
							stroke: plan.reason ? "#ff977f" : "#ffde8e",
							strokeWidth: "7",
							strokeDasharray: plan.reason ? "14 8" : void 0,
							points
						}),
						route.slice(1, -1).map((p, i) => /* @__PURE__ */ jsx("circle", {
							cx: p.x * 100,
							cy: p.y * 100,
							r: "10",
							strokeWidth: "4"
						}, i))
					]
				})
			}),
			!!plan?.waypoints?.length && /* @__PURE__ */ jsx("svg", {
				className: "path",
				viewBox: pathBox,
				preserveAspectRatio: "none",
				"aria-hidden": "true",
				children: plan.waypoints.map((p) => center(actor, p)).map((p, i) => /* @__PURE__ */ jsxs("g", {
					transform: "translate(" + 100 * p.x + "," + 100 * p.y + ")",
					children: [/* @__PURE__ */ jsx("circle", {
						r: "30",
						fill: "#172322",
						stroke: "#ffde8e",
						strokeWidth: "5"
					}), /* @__PURE__ */ jsx("text", {
						fill: "#ffde8e",
						textAnchor: "middle",
						y: "14",
						fontSize: "42",
						fontWeight: "bold",
						children: i + 1
					})]
				}, i))
			}),
			at && (actor && plan && view.self === actor.id ? /* @__PURE__ */ jsx(RouteTarget, {
				plan,
				view,
				actor,
				at,
				style: position(at, actor)
			}) : /* @__PURE__ */ jsx("div", {
				className: "spot" + (plan?.reason ? " denied" : ""),
				style: position(at, actor),
				children: /* @__PURE__ */ jsx("span", { children: plan?.reason ? "×" : coord(at) })
			})),
			view.tokens.map((t) => {
				const marker = markers.get(t.id);
				const name = t.name + " · " + coord(t);
				const identity = [sideNames[sideOf(t)], classNameOf(t)].filter(Boolean).join(" · ");
				return /* @__PURE__ */ jsxs("div", {
					"data-id": t.id,
					title: name + " · " + identity,
					"data-spell-target": getTargetState?.(t),
					"data-aim-risk": aimRisk?.has(t.id) || void 0,
					"data-side": sideOf(t),
					"data-size": sizeOf(t),
					"data-span": span(t),
					"data-facing": t.figure?.facing ?? 0,
					"data-quarter": box(t, t).quarter,
					"aria-description": [
						identity,
						(t.figure?.facing ?? 0) + "°",
						marker?.label,
						marker?.restriction
					].filter(Boolean).join(" · "),
					...inspect && t.kind === "mob" ? {
						role: "button",
						tabIndex: 0,
						"aria-label": msg("Карточка · ") + name,
						onKeyDown: (e) => {
							if (e.key !== "Enter" && e.key !== " ") return;
							e.preventDefault();
							e.stopPropagation();
							setDetails(t.id);
						}
					} : marker ? {
						role: "img",
						"aria-label": name
					} : {},
					className: [
						"piece",
						t.id === selected ? "selected" : "",
						t.hidden ? "hidden" : "",
						t.id === view.turn ? "active" : "",
						t.id !== aimExclude && covered.size && footprint(t).some((p) => covered.has(coord(p))) ? "area-hit" : ""
					].join(" "),
					style: position(t, t),
					onPointerDown: (e) => {},
					onPointerMove: (e) => {
						e.currentTarget;
					},
					onLostPointerCapture: (e) => {
						e.currentTarget.style.transform = "";
					},
					children: [
						/* @__PURE__ */ jsx(Avatar, {
							token: t,
							images,
							marker
						}),
						aimRisk?.has(t.id) && /* @__PURE__ */ jsx("span", {
							className: "aim-warning-badge",
							"aria-hidden": "true",
							children: "!"
						}),
						/* @__PURE__ */ jsx("span", {
							className: "figure-side",
							"aria-hidden": "true"
						}),
						/* @__PURE__ */ jsx(HeroSymbol, { token: t }),
						marker?.restriction && /* @__PURE__ */ jsx(LockKeyhole, {
							className: "token-locked",
							"aria-hidden": "true"
						}),
						/* @__PURE__ */ jsxs("span", {
							className: "tag",
							style: label(t),
							children: [t.name, view.preview && marker && /* @__PURE__ */ jsxs("span", {
								className: "token-summary",
								children: [marker.label, marker.restriction && /* @__PURE__ */ jsxs("span", { children: [msg("Для группы · "), marker.restriction] })]
							})]
						})
					]
				}, t.id);
			}),
			/* @__PURE__ */ jsx(MarksLayer, {
				view,
				placement: markPlacement
			}),
			view.signal && /* @__PURE__ */ jsx(SignalLayer, { view }, view.signal.id),
			signals?.points && /* @__PURE__ */ jsx(SignalLayer, {
				view,
				draft: signals.points
			}),
			placement && /* @__PURE__ */ jsx(AimArea, { ...placement })
		]
	}), enemy && /* @__PURE__ */ jsx(EnemyCard, {
		token: enemy,
		images,
		close: () => setDetails(void 0)
	})] });
}
msg("В сети"), msg("Ждём игроков");
function DisplayPortrait({ token, images }) {
	return /* @__PURE__ */ jsxs("span", {
		className: "display-portrait",
		"aria-hidden": "true",
		children: [/* @__PURE__ */ jsx(Avatar, {
			token,
			images
		}), /* @__PURE__ */ jsx(HeroSymbol, {
			token,
			display: true
		})]
	});
}
// packages/web/src/table/Initiative.tsx
var text = {
	round: msg("Раунд"),
	current: msg("Ходит"),
	next: msg("Следующий"),
	nextTurn: msg("Следующий ход"),
	initiative: msg("Инициатива"),
	endCombat: msg("Завершить бой"),
	yourTurn: msg("Ваш ход"),
	endTurn: msg("Завершить ход"),
	youNext: msg("Вы следующий"),
	save: msg("Сохранить"),
	sort: msg("По результатам"),
	score: msg("Результат"),
	up: msg("Выше"),
	down: msg("Ниже"),
	hint: msg("Введите результаты и нажмите «По результатам». При ничьей используйте стрелки. Текущий ход сохранится."),
	invalid: msg("Результат должен быть целым числом от −999 до 999."),
	conflict: msg("Очередь или текущий ход изменились. Загрузите текущую очередь и повторите изменения."),
	reload: msg("Загрузить текущую очередь"),
	skipped: msg("Повержен · ход пропускается"),
	upcoming: msg("Дальше по очереди")
};
function participants(view) {
	const active = view.tokens.find((t) => t.id === view.turn);
	const initiative = view.initiative;
	let next;
	if (initiative && view.turn && initiative.order.includes(view.turn)) {
		const available = new Set(view.tokens.filter((t) => !t.defeated && !t.hidden).map((t) => t.id));
		const skipped = new Set(initiative.order.filter((id) => !available.has(id)));
		const result = advanceInitiative({
			...initiative,
			scores: initiative.scores ?? {}
		}, view.turn, skipped);
		next = view.tokens.find((t) => t.id === result.turn);
	}
	return {
		active,
		next
	};
}
function Person({ token, images, view, label, role, display }) {
	return /* @__PURE__ */ jsxs("div", {
		className: "initiative-person initiative-" + role,
		"data-initiative-role": role,
		"aria-current": role === "current" ? "step" : void 0,
		children: [display ? /* @__PURE__ */ jsx(DisplayPortrait, {
			token,
			view,
			images
		}) : /* @__PURE__ */ jsx(Avatar, {
			token,
			view,
			images
		}), /* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsxs("small", { children: [label, display && classNameOf(token) && /* @__PURE__ */ jsx("span", {
			className: "initiative-class",
			children: " · " + classNameOf(token)
		})] }), /* @__PURE__ */ jsx("strong", {
			title: [token.name, classNameOf(token)].filter(Boolean).join(" · "),
			"data-long": token.name.length > 12,
			children: token.name
		})] })]
	});
}
function PhoneInitiative({ view, images, send, disabled }) {
	const { active, next } = participants(view);
	const initiative = view.initiative;
	if (!view.turn || !initiative || !active) return null;
	const mine = active.id === view.self;
	return /* @__PURE__ */ jsxs("section", {
		className: "turn initiative-phone",
		"data-initiative": "phone",
		"aria-label": text.initiative,
		children: [/* @__PURE__ */ jsxs("header", { children: [/* @__PURE__ */ jsxs("span", {
			"data-initiative-role": "round",
			children: [
				text.round,
				" ",
				initiative.round
			]
		}), mine ? /* @__PURE__ */ jsx("strong", {
			className: "initiative-your-turn",
			children: text.yourTurn
		}) : next?.id === view.self && /* @__PURE__ */ jsx("span", {
			className: "initiative-you-next",
			children: text.youNext
		})] }), /* @__PURE__ */ jsxs("div", {
			className: "initiative-pair",
			children: [
				!mine && /* @__PURE__ */ jsx(Person, {
					token: active,
					images,
					view,
					label: text.current,
					role: "current"
				}),
				next && /* @__PURE__ */ jsx(Person, {
					token: next,
					images,
					view,
					label: text.next,
					role: "next"
				}),
				mine && /* @__PURE__ */ jsxs("button", {
					disabled,
					onClick: () => send({
						type: "advance",
						id: active.id,
						revision: initiative.revision
					}),
					children: [/* @__PURE__ */ jsx(Check, {}), text.endTurn]
				})
			]
		})]
	});
}
// packages/web/src/table/PlayerSignals.tsx
var storage = "dnd.player.signals.v1";
var names$1 = {
	alerts: msg("Показывать ход и очередь"),
	tone: msg("Звук в начале хода"),
	wake: msg("Не гасить экран")
};
var Settings = createContext(null);
function saved() {
	try {
		const parsed = JSON.parse(localStorage.getItem(storage) ?? "{}");
		return {
			alerts: parsed.alerts === true,
			tone: parsed.tone === true,
			wake: parsed.wake !== false
		};
	} catch {
		return {
			alerts: false,
			tone: false,
			wake: true
		};
	}
}
function useScreen(active) {
	const [visible, show] = useState(!document.hidden);
	const [held, hold] = useState(false);
	useEffect(() => {
		let lock;
		let generation = 0;
		function release() {
			generation++;
			if (lock) lock.release().catch(() => {});
			lock = void 0;
			hold(false);
		}
		function hide() {
			show(false);
			release();
		}
		async function sync() {
			if (document.hidden) return hide();
			show(true);
			if (!active || !navigator.wakeLock || lock) return;
			const request = ++generation;
			try {
				const sentinel = await navigator.wakeLock.request("screen");
				if (request !== generation || document.hidden) return void sentinel.release().catch(() => {});
				lock = sentinel;
				hold(!sentinel.released);
				sentinel.addEventListener("release", () => {
					if (lock === sentinel) {
						lock = void 0;
						hold(false);
					}
				}, { once: true });
			} catch {}
		}
		sync();
		document.addEventListener("visibilitychange", sync);
		window.addEventListener("pagehide", hide);
		window.addEventListener("pageshow", sync);
		return () => {
			document.removeEventListener("visibilitychange", sync);
			window.removeEventListener("pagehide", hide);
			window.removeEventListener("pageshow", sync);
			release();
		};
	}, [active]);
	return {
		visible,
		held
	};
}
function chime(audio) {
	for (const [i, hz] of [523, 784].entries()) {
		const start = audio.currentTime + i * .12;
		const note = audio.createOscillator(), gain = audio.createGain();
		note.frequency.value = hz;
		gain.gain.setValueAtTime(0, start);
		gain.gain.linearRampToValueAtTime(.09, start + .012);
		gain.gain.exponentialRampToValueAtTime(1e-4, start + .38);
		note.connect(gain).connect(audio.destination);
		note.start(start);
		note.stop(start + .4);
	}
}
function PlayerSignals({ view, status, children }) {
	const [options, change] = useState(saved);
	const playing = !!view?.self && !view.paused && status === "ready";
	const { visible, held } = useScreen(playing && options.wake);
	const audio = useRef(null);
	const sound = !!view && options.alerts && options.tone;
	function unlock() {
		try {
			audio.current ??= new AudioContext();
			if (audio.current.state !== "running") audio.current.resume().catch(() => {});
		} catch {}
	}
	useEffect(() => {
		if (!sound) return;
		window.addEventListener("click", unlock);
		return () => {
			window.removeEventListener("click", unlock);
			audio.current?.close().catch(() => {});
			audio.current = null;
		};
	}, [sound]);
	function toggle(name) {
		const updated = {
			...options,
			[name]: !options[name]
		};
		if (updated.alerts && updated.tone) unlock();
		change(updated);
		try {
			localStorage.setItem(storage, JSON.stringify(updated));
		} catch {}
	}
	const mine = view?.self && view.turn === view.self;
	const next = view?.self && !mine && view.initiative && participants(view).next?.id === view.self;
	const cue = view?.initiative && (mine || next) && !view.initiativeCall ? [
		view.locationId,
		view.self,
		view.initiative.round,
		view.turn,
		mine ? "now" : "next"
	].join("/") : "";
	const [notice, announce] = useState("");
	const last = useRef("");
	const foreground = playing && visible;
	useEffect(() => {
		announce("");
		if (!foreground) return;
		if (!options.alerts || !cue) {
			last.current = cue;
			return;
		}
		if (cue === last.current) return;
		const start = window.setTimeout(() => {
			if (document.hidden) return;
			last.current = cue;
			announce(cue);
			if (mine) {
				try {
					navigator.vibrate?.([
						90,
						60,
						90
					]);
				} catch {}
				if (audio.current?.state === "running") try {
					chime(audio.current);
				} catch {}
			}
		}, 0);
		const end = window.setTimeout(() => announce(""), 6e3);
		return () => {
			clearTimeout(start);
			clearTimeout(end);
		};
	}, [
		foreground,
		cue,
		mine,
		options.alerts
	]);
	useLayoutEffect(() => {
		if (!notice) return;
		const dismiss = () => announce("");
		function key(event) {
			if (event.key === "Escape") dismiss();
		}
		if (!mine) window.addEventListener("pointerdown", dismiss, true);
		window.addEventListener("keydown", key);
		return () => {
			window.removeEventListener("pointerdown", dismiss, true);
			window.removeEventListener("keydown", key);
		};
	}, [notice, mine]);
	const online = status === "ready";
	const label = online ? msg("Стол на связи") : status === "connecting" ? msg("Подключение к столу") : msg("Нет связи со столом");
	return /* @__PURE__ */ jsxs(Settings.Provider, {
		value: view ? {
			options,
			toggle,
			held
		} : null,
		children: [
			children,
			view && /* @__PURE__ */ jsx("span", {
				className: "player-link",
				"data-testid": "player-link",
				"data-status": status,
				role: "status",
				"aria-label": label,
				children: online ? /* @__PURE__ */ jsx(Wifi, {}) : /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(WifiOff, {}), label] })
			}),
			foreground && notice && notice === cue && view?.initiative && (mine ? /* @__PURE__ */ jsxs("button", {
				type: "button",
				className: "player-now",
				"data-testid": "player-now",
				onClick: () => announce(""),
				children: [
					/* @__PURE__ */ jsx("span", {
						className: "player-now-badge",
						children: /* @__PURE__ */ jsx(Swords, {})
					}),
					/* @__PURE__ */ jsxs("span", { children: [msg("Раунд "), view.initiative.round] }),
					/* @__PURE__ */ jsx("strong", {
						role: "alert",
						children: msg("Твой ход")
					}),
					/* @__PURE__ */ jsx("span", { children: msg("Коснись, чтобы продолжить") })
				]
			}) : /* @__PURE__ */ jsxs("div", {
				className: "player-next",
				role: "status",
				"data-testid": "player-next",
				children: [/* @__PURE__ */ jsx(Hourglass, {}), msg("Ты следующий")]
			}))
		]
	});
}
function FigureLegend({ view }) {
	const visible = new Set(view.tokens.flatMap((t) => !t.hidden && t.figure?.emblem ? [t.figure.emblem] : []));
	return /* @__PURE__ */ jsxs("details", {
		className: "player-signals",
		"data-testid": "figure-legend",
		children: [
			/* @__PURE__ */ jsxs("summary", { children: [
				/* @__PURE__ */ jsx(Shapes, {}),
				msg("Значки на карте"),
				/* @__PURE__ */ jsx("span", {}),
				/* @__PURE__ */ jsx(ChevronDown, {})
			] }),
			/* @__PURE__ */ jsx("small", { children: msg("Знак слева внизу обозначает сторону. Белая стрелка показывает, куда смотрит фигура.") }),
			/* @__PURE__ */ jsxs("div", {
				className: "legend-keys",
				children: [
					/* @__PURE__ */ jsxs("span", {
						className: "piece-key",
						"data-side": "party",
						children: [/* @__PURE__ */ jsx("i", { "aria-hidden": "true" }), msg("Союзник")]
					}),
					/* @__PURE__ */ jsxs("span", {
						className: "piece-key",
						"data-side": "enemy",
						children: [/* @__PURE__ */ jsx("i", { "aria-hidden": "true" }), msg("Противник")]
					}),
					/* @__PURE__ */ jsxs("span", {
						className: "piece-key",
						"data-side": "neutral",
						children: [/* @__PURE__ */ jsx("i", { "aria-hidden": "true" }), msg("Нейтральный")]
					})
				]
			}),
			!!visible.size && /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("small", { children: msg("Класс показан справа сверху на карте и рядом с портретом в очереди.") }), /* @__PURE__ */ jsx("div", {
				className: "legend-keys",
				children: [...visible].map((id) => {
					const [Icon, name] = emblems[id];
					return /* @__PURE__ */ jsxs("span", { children: [/* @__PURE__ */ jsx(Icon, { "aria-hidden": "true" }), name] }, id);
				})
			})] })
		]
	});
}
function SignalSettings() {
	const settings = useContext(Settings);
	if (!settings) return null;
	const { options, toggle, held } = settings;
	return /* @__PURE__ */ jsxs("details", {
		className: "player-signals",
		"data-testid": "player-signals",
		children: [
			/* @__PURE__ */ jsxs("summary", { children: [
				/* @__PURE__ */ jsx(Bell, {}),
				msg("Сигналы хода"),
				/* @__PURE__ */ jsx("span", { children: options.alerts ? msg("Вкл.") : msg("Выкл.") }),
				/* @__PURE__ */ jsx(ChevronDown, {})
			] }),
			[
				"alerts",
				"tone",
				"wake"
			].map((name) => name === "tone" && !options.alerts ? null : /* @__PURE__ */ jsxs("label", { children: [/* @__PURE__ */ jsx("input", {
				type: "checkbox",
				"data-testid": "player-option-" + name,
				checked: options[name],
				disabled: name === "wake" && !navigator.wakeLock,
				onChange: () => toggle(name)
			}), name === "alerts" && typeof navigator.vibrate === "function" ? msg("Ход, очередь и вибрация") : names$1[name]] }, name)),
			options.wake && /* @__PURE__ */ jsx("small", { children: held ? msg("Экран включён, пока открыта игра.") : msg("Браузер не удерживает экран. Он может погаснуть.") })
		]
	});
}
// packages/shared/src/table/effect-path.ts
var strokes = /* @__PURE__ */ new WeakMap();
function wallList(scene) {
	if (scene.terrain) return scene.terrain.walls;
	if (!scene.ink) return [];
	const cached = strokes.get(scene.ink);
	if (cached) return cached;
	const walls = [];
	for (const kind of [
		"wall",
		"door",
		"window"
	]) for (const m of scene.ink[kind].matchAll(/M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)/g)) walls.push({
		kind,
		closed: kind === "door",
		from: {
			x: +m[1],
			y: +m[2]
		},
		to: {
			x: +m[3],
			y: +m[4]
		}
	});
	strokes.set(scene.ink, walls);
	return walls;
}
var blocks = (w, solidWindows) => w.kind === "wall" || (w.kind === "door" ? !!w.closed : solidWindows);
function lineOfSight(scene, from, to, solidWindows = false) {
	if (from.x === to.x && from.y === to.y) return true;
	const x = from.x + .5, y = from.y + .5;
	const dx = to.x - from.x, dy = to.y - from.y;
	for (const wall of wallList(scene)) {
		if (!blocks(wall, solidWindows)) continue;
		const ax = wall.from.x - x, ay = wall.from.y - y;
		const bx = wall.to.x - x, by = wall.to.y - y;
		const sa = ax * dy - ay * dx, sb = bx * dy - by * dx;
		if (Math.abs(sa) < 1e-8 && Math.abs(sb) < 1e-8) {
			const a = dx * ax + dy * ay, b = dx * bx + dy * by;
			if (Math.max(a, b) > 1e-8 && Math.min(a, b) <= dx * dx + dy * dy + 1e-8) return false;
		} else if (sa <= 1e-8 && sb >= -1e-8 || sb <= 1e-8 && sa >= -1e-8) {
			const fraction = (ax * by - ay * bx) / (sa - sb);
			if (fraction > 1e-8 && fraction <= 1.00000001) return false;
		}
	}
	return true;
}
function clearPath(scene, from, to) {
	const end = footprint(to);
	return footprint(from).some((a) => end.some((b) => lineOfSight(scene, a, b, true)));
}
function crossing(area) {
	return {
		x: area.origin.x - .5,
		y: area.origin.y - .5
	};
}
function canPlace(scene, caster, area) {
	const origin = crossing(area);
	return footprint(caster).some((cell) => lineOfSight(scene, cell, origin, true));
}
function effectCells(scene, area, spread = false) {
	const grid = scene.grid ?? defaultGrid;
	const cells = areaCells(area, grid);
	if (!wallList(scene).length) return cells;
	const origin = crossing(area);
	if (!spread) return cells.filter((cell) => lineOfSight(scene, origin, cell, true));
	const remaining = new Map(cells.map((c) => [c.x + grid.cols * c.y, c]));
	const queue = [];
	function enter(from, x, y) {
		if (x < 0 || x >= grid.cols) return;
		const key = x + grid.cols * y;
		const cell = remaining.get(key);
		if (!cell || !lineOfSight(scene, from, cell, true)) return;
		remaining.delete(key);
		queue.push(cell);
	}
	const { x, y } = area.origin;
	for (const col of [x - 1, x]) for (const row of [y - 1, y]) enter(origin, col, row);
	for (const cell of queue) {
		enter(cell, cell.x - 1, cell.y);
		enter(cell, cell.x + 1, cell.y);
		enter(cell, cell.x, cell.y - 1);
		enter(cell, cell.x, cell.y + 1);
	}
	return queue;
}
// packages/shared/src/table/combat-spells.ts
var rules = /* @__PURE__ */ new Map([
	["acid-splash", {
		level: 0,
		range: 60,
		economy: "action",
		save: "dex",
		type: "acid",
		dice: 1,
		sides: 6,
		maxTargets: 2,
		targetGap: 5
	}],
	["chill-touch", {
		level: 0,
		range: 120,
		economy: "action",
		attack: "ranged",
		type: "necrotic",
		dice: 1,
		sides: 8,
		rider: "При попадании мастер учитывает запрет лечения и помеху для нежити по карточке."
	}],
	["ray-of-frost", {
		level: 0,
		range: 60,
		economy: "action",
		attack: "ranged",
		type: "cold",
		dice: 1,
		sides: 8,
		rider: "При попадании мастер учитывает снижение скорости на 10 фт до начала следующего хода заклинателя."
	}],
	["fire-bolt", {
		level: 0,
		range: 120,
		economy: "action",
		attack: "ranged",
		type: "fire",
		dice: 1,
		sides: 10
	}],
	["guiding-bolt", {
		level: 1,
		range: 120,
		economy: "action",
		attack: "ranged",
		type: "radiant",
		dice: 4,
		sides: 6,
		rider: "При попадании мастер отмечает преимущество следующей атаки по цели до конца следующего хода заклинателя."
	}],
	["hellish-rebuke", {
		level: 1,
		range: 60,
		economy: "reaction",
		save: "dex",
		half: true,
		type: "fire",
		dice: 2,
		sides: 10,
		rider: "Проверьте условие реакции. Цель должна только что нанести вам урон."
	}],
	["inflict-wounds", {
		level: 1,
		range: "touch",
		economy: "action",
		attack: "melee",
		type: "necrotic",
		dice: 3,
		sides: 10
	}],
	["magic-missile", {
		level: 1,
		range: 120,
		economy: "action",
		type: "force",
		dice: 3,
		sides: 4
	}],
	["cure-wounds", {
		level: 1,
		range: "touch",
		economy: "action",
		type: "heal",
		dice: 1,
		sides: 8
	}],
	["healing-word", {
		level: 1,
		range: 60,
		economy: "bonus",
		type: "heal",
		dice: 1,
		sides: 4
	}],
	["mass-healing-word", {
		level: 3,
		range: 60,
		economy: "bonus",
		type: "heal",
		dice: 1,
		sides: 4,
		maxTargets: 6
	}],
	["poison-spray", {
		level: 0,
		range: 10,
		economy: "action",
		save: "con",
		type: "poison",
		dice: 1,
		sides: 12
	}],
	["sacred-flame", {
		level: 0,
		range: 60,
		economy: "action",
		save: "dex",
		type: "radiant",
		dice: 1,
		sides: 8
	}],
	["burning-hands", {
		level: 1,
		range: "self",
		economy: "action",
		save: "dex",
		half: true,
		area: {
			kind: "cone",
			size: 15
		},
		type: "fire",
		dice: 3,
		sides: 6
	}],
	["shatter", {
		level: 2,
		range: 60,
		economy: "action",
		save: "con",
		half: true,
		area: {
			kind: "sphere",
			size: 10
		},
		type: "thunder",
		dice: 3,
		sides: 8
	}],
	["fireball", {
		level: 3,
		range: 150,
		economy: "action",
		save: "dex",
		half: true,
		area: {
			kind: "sphere",
			size: 20
		},
		type: "fire",
		dice: 8,
		sides: 6
	}],
	["lightning-bolt", {
		level: 3,
		range: "self",
		economy: "action",
		save: "dex",
		half: true,
		area: {
			kind: "line",
			size: 100,
			width: 5
		},
		type: "lightning",
		dice: 8,
		sides: 6
	}],
	["cone-of-cold", {
		level: 5,
		range: "self",
		economy: "action",
		save: "con",
		half: true,
		area: {
			kind: "cone",
			size: 60
		},
		type: "cold",
		dice: 8,
		sides: 8
	}],
	["circle-of-death", {
		level: 6,
		range: 150,
		economy: "action",
		save: "con",
		half: true,
		area: {
			kind: "sphere",
			size: 60
		},
		type: "necrotic",
		dice: 8,
		sides: 6,
		dicePerSlot: 2
	}],
	["thunderwave", {
		level: 1,
		range: "self",
		economy: "action",
		save: "con",
		half: true,
		area: {
			kind: "cube",
			size: 15
		},
		type: "thunder",
		dice: 2,
		sides: 8,
		rider: "При провале спасброска мастер отталкивает цель на 10 фт. Воздействие на предметы и шум определяет мастер."
	}]
]);
function spellRule(id) {
	return rules.get(id);
}
[...rules.keys()];
// packages/web/src/table/EnemyList.tsx
var quadrants = [
	msg("слева вверху"),
	msg("справа вверху"),
	msg("слева внизу"),
	msg("справа внизу")
];
function Picker({ view, images, close }) {
	const dialog = useRef(null);
	const dismiss = useRef(null);
	const outside = useRef(false);
	const last = useRef(null);
	const [selection, select] = useState();
	const [query, search] = useState("");
	const visible = view.tokens.filter((t) => !t.hidden);
	const mobs = visible.filter((t) => t.kind === "mob");
	const current = mobs.find((t) => t.id === selection);
	const tiny = /* @__PURE__ */ new Map();
	for (const token of visible) {
		if (sizeOf(token) !== "tiny") continue;
		const cell = coord(token);
		const group = tiny.get(cell) ?? [];
		group.push(token);
		tiny.set(cell, group);
	}
	const fold = (s) => s.trim().toLowerCase().replaceAll("ё", "е");
	const matches = mobs.filter((t) => !query || fold(t.name + " " + coord(t)).includes(fold(query))).sort((a, b) => a.y - b.y || a.x - b.x);
	useLayoutEffect(() => {
		const el = dialog.current;
		el.showModal();
		return () => el.close();
	}, []);
	useLayoutEffect(() => {
		if (current || !last.current) return;
		if (selection) select(void 0);
		(last.current.isConnected ? last.current : dismiss.current)?.focus({ preventScroll: true });
		last.current = null;
	}, [selection, current]);
	return /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsxs("dialog", {
		ref: dialog,
		className: "enemy-list",
		"data-testid": "enemy-list",
		"aria-label": msg("Существа на карте"),
		onCancel: (e) => {
			e.preventDefault();
			e.stopPropagation();
			close();
		},
		onPointerDown: (e) => {
			outside.current = e.target === e.currentTarget;
		},
		onClick: (e) => {
			if (outside.current && e.target === e.currentTarget) close();
		},
		children: [
			/* @__PURE__ */ jsxs("header", { children: [/* @__PURE__ */ jsx("h2", { children: msg("Существа") }), /* @__PURE__ */ jsx("button", {
				type: "button",
				className: "icon",
				"data-testid": "enemy-list-close",
				"aria-label": msg("Закрыть список"),
				ref: dismiss,
				onClick: close,
				children: /* @__PURE__ */ jsx(X, {})
			})] }),
			(mobs.length > 8 || query) && /* @__PURE__ */ jsx("input", {
				type: "search",
				value: query,
				onChange: (e) => search(e.target.value),
				placeholder: msg("Имя или клетка"),
				"aria-label": msg("Найти по имени или клетке")
			}),
			/* @__PURE__ */ jsxs("div", {
				className: "enemy-list-rows",
				children: [matches.map((token) => {
					const group = tiny.get(coord(token));
					const place = group && group.length > 1 && quadrants[group.indexOf(token)];
					return /* @__PURE__ */ jsxs("button", {
						type: "button",
						"data-testid": "enemy-list-row",
						"data-enemy-id": token.id,
						"aria-haspopup": "dialog",
						onClick: (e) => {
							last.current = e.currentTarget;
							select(token.id);
						},
						children: [
							/* @__PURE__ */ jsx(Avatar, {
								token,
								images
							}),
							/* @__PURE__ */ jsxs("span", { children: [/* @__PURE__ */ jsx("strong", { children: token.name }), /* @__PURE__ */ jsxs("small", { children: [
								coord(token),
								place && " · " + place,
								token.defeated && msg(" · Повержен")
							] })] }),
							/* @__PURE__ */ jsx(ChevronRight, {})
						]
					}, token.id);
				}), !matches.length && /* @__PURE__ */ jsx("span", {
					role: "status",
					children: mobs.length ? msg("Совпадений нет.") : msg("На карте нет видимых существ.")
				})]
			})
		]
	}), current && /* @__PURE__ */ jsx(EnemyCard, {
		token: current,
		images,
		close: () => select(void 0)
	})] });
}
function EnemyList({ view, images }) {
	const [host, setHost] = useState();
	const trigger = useRef(null);
	function close() {
		setHost(void 0);
		requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
	}
	return /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsxs("button", {
		type: "button",
		ref: trigger,
		className: "enemy-list-open",
		"data-testid": "enemy-list-open",
		"aria-label": msg("Существа на карте"),
		title: msg("Существа на карте"),
		"aria-haspopup": "dialog",
		"aria-expanded": !!host,
		onClick: (e) => {
			const root = e.currentTarget.getRootNode();
			setHost(root instanceof ShadowRoot ? root : document.body);
		},
		children: [/* @__PURE__ */ jsx(List, {}), /* @__PURE__ */ jsx("span", { children: msg("Существа") })]
	}), host && createPortal(/* @__PURE__ */ jsx(Picker, {
		view,
		images,
		close
	}), host)] });
}
msg("Прыжки"), msg("ходьба прыжок длина высота пропасть"), msg("Был ли разбег? Сверьте дальность или высоту прыжка с Силой и остатком движения. Проверьте место приземления."), msg("PHB 2014, с. 182"), msg("Полёт и высота"), msg("высоте летит воздух"), msg("Уточните высоту в начале и конце пути. Достаёт ли противник до летящего существа, когда тот проходит над ним?"), msg("PHB 2014, с. 191, 195"), msg("Падение"), msg("полёт высота падает зависание"), msg("Если существо сбили с ног или лишили движения в воздухе, проверьте зависание и поддержку магией. Уточните высоту падения и последствия приземления."), msg("PHB 2014, с. 183, 191"), msg("Плавание и течение"), msg("вода под водой нырнуть"), msg("Нужна ли проверка Атлетики из-за волн или течения? При погружении уточните, кто может дышать под водой."), msg("PHB 2014, с. 182–183"), msg("Лазание по стене"), msg("лазанье высота подъём спуск"), msg("Есть ли опоры, скользит ли поверхность? Решите, нужна ли проверка Атлетики, и отметьте высоту, на которой существо остановилось."), msg("PHB 2014, с. 182"), msg("Копание сквозь камень"), msg("рытьё туннель тоннель земля"), msg("Из чего состоит преграда? Для прохода сквозь сплошную скалу найдите в описании существа особое свойство, которое это позволяет."), msg("SRD 5.1, с. 256"), msg("Верховая езда"), msg("верхом лошадь всадник скакун"), msg("Кто управляет скакуном? Сверьте инициативу и доступные действия скакуна. Учтите движение всадника на посадку или спешивание."), msg("PHB 2014, с. 198"), msg("Протискивание"), msg("узкий проход размер теснота"), msg("Сравните размер существа и ширину прохода. Если оно протискивается, учтите лишний расход движения, помехи и преимущество атакующих."), msg("PHB 2014, с. 192"), msg("Телепортация"), msg("перенос перемещение атаки по возможности"), msg("Сверьте дальность, видимость и свободное место с описанием эффекта. Для смены позиции без прохождения промежуточных клеток есть «Перенести без затрат»."), msg("PHB 2014, с. 195"), msg("Толчки и вынужденное перемещение"), msg("толчок отталкивание принудительное атаки по возможности"), msg("Уточните исход толчка. Цель сбита с ног или сдвинута? Для атак по возможности важно, тратила ли цель своё движение, действие или реакцию."), msg("PHB 2014, с. 195–196"), msg("Захваты"), msg("схвачен тащит перетаскивание вырваться"), msg("Проверьте досягаемость, размеры и исход состязания. При переносе пленника отметьте «Схвачен» у цели и «Тащит существо» у того, кто её держит."), msg("PHB 2014, с. 195, 290"), msg("Укрытие наполовину и на три четверти"), msg("половинное преграда защита"), msg("Посмотрите от источника эффекта к цели. Какая её часть закрыта? При нескольких преградах выберите самое сильное укрытие и учтите его в КД и спасбросках Ловкости."), msg("PHB 2014, с. 196 · DMG 2014, с. 251"), msg("Полное укрытие"), msg("область заклинание стена"), msg("Преграда целиком закрывает цель? Проверьте, может ли область эффекта обойти препятствие, даже если нельзя выбрать цель напрямую."), msg("PHB 2014, с. 196, 204"), msg("Скрытность и освещение"), msg("спрятаться свет тьма тёмное зрение шум восприятие"), msg("Кто может видеть или слышать существо? Учтите свет, особые чувства и шум при проверке Восприятия. Туман карты сам этого не определяет."), msg("PHB 2014, с. 177, 183"), msg("Внезапность"), msg("засада скрытность застигнут врасплох"), msg("Кто заметил угрозу до начала боя? Сопоставьте Скрытность с пассивным Восприятием каждого противника. Проверьте, когда снова доступны реакции."), msg("PHB 2014, с. 189"), msg("Легендарные действия"), msg("монстр чужой ход"), msg("В конце чужого хода проверьте доступные варианты и оставшийся запас. В начале хода существа сверьте восстановление с его описанием."), msg("MM 2014, с. 11"), msg("Действия логова"), msg("логово монстр инициатива"), msg("Встреча проходит в логове? Сверьте момент срабатывания, допустимые эффекты и ограничения на повторы с описанием существа."), msg("MM 2014, с. 11"), msg("Гексы и редакция 2024"), msg("шестиугольники сетка"), msg("Стол проверяет путь по квадратам в редакции 2014 года. При игре на гексах согласуйте способ измерения и проверьте дистанцию вручную."), msg("Настройки стола");
// packages/web/src/table/SpeedControls.tsx
var names = {
	walk: msg("Ходьба"),
	fly: msg("Полёт"),
	swim: msg("Плавание"),
	climb: msg("Лазание"),
	burrow: msg("Копание")
};
movementMode.options.filter((mode) => mode !== "walk");
var initiativeOf = (view) => view.initiative?.revision ?? view.initiativeRevision ?? 0;
function MovementModeSelect({ actor, view, send, disabled }) {
	const current = modeOf(actor);
	const free = !view.initiative;
	const locked = disabled || actor.defeated || view.paused || !!view.pendingMove || !free && view.turn !== actor.id;
	const rate = (mode) => free ? 1 : movementRate(actor, mode);
	const label = (mode) => names[mode] + (rate(mode) > 1 ? " ×" + rate(mode) : "");
	return /* @__PURE__ */ jsxs("div", {
		className: "movement-mode",
		children: [/* @__PURE__ */ jsxs("span", {
			"aria-hidden": "true",
			children: [label(current), /* @__PURE__ */ jsx(ChevronDown, {})]
		}), /* @__PURE__ */ jsx("select", {
			"aria-label": msg("Вид движения"),
			"data-testid": "movement-mode",
			disabled: locked,
			value: current,
			onChange: (event) => {
				const mode = movementMode.parse(event.target.value);
				if (!locked && mode !== current) send({
					type: "action",
					id: actor.id,
					revision: actionsOf(actor).revision,
					initiativeRevision: initiativeOf(view),
					change: {
						kind: "mode",
						mode
					}
				});
			},
			children: movementMode.options.filter((mode) => canUseMode(actor, mode)).map((mode) => {
				const available = free ? effectiveSpeed(actor, mode) : Math.max(0, movementBudget(actor, mode) - actor.movement.spent);
				return /* @__PURE__ */ jsxs("option", {
					value: mode,
					children: [
						label(mode),
						" · ",
						free ? "" : msg("осталось "),
						available,
						msg(" фт")
					]
				}, mode);
			})
		})]
	});
}
function MovementNotes({ actor, view }) {
	const c = actor.movement?.conditions;
	const notes = immobilizingConditions.flatMap(([key, title]) => c?.[key] ? [title] : []);
	if (c?.exhaustion) notes.push(msg("Истощение ") + c.exhaustion);
	if (c?.dragging) notes.push(msg("Тащит (") + sizeNames[c.dragging].toLowerCase() + ")");
	const source = view.tokens.find((t) => t.id === actor.fearSource);
	if (source) notes.push(msg("Источник страха — ") + source.name + " · " + coord(source));
	if (view.turn && actionsOf(actor).prone) notes.push(view.turn === actor.id ? msg("Ползком") : msg("Лёжа"));
	if (view.turn === actor.id) {
		const rate = movementRate(actor);
		if (rate > 1) notes.push(msg("Расход ") + rate + msg(" фт за фут"));
		const spent = spentByMode(actor);
		if (movementMode.options.some((mode) => mode !== modeOf(actor) && spent[mode])) notes.push(msg("За ход · ") + movementMode.options.filter((mode) => spent[mode]).map((mode) => names[mode].toLowerCase() + " " + spent[mode] + msg(" фт")).join(", "));
	}
	return notes.length > 0 && /* @__PURE__ */ jsx("small", {
		className: "movement-notes",
		"aria-live": "polite",
		children: notes.join(" · ")
	});
}
// packages/web/src/table/Movement.tsx
function Meter({ actor, plan, view, send, edit, disabled }) {
	const label = plan.mine ? ru.left : ru.speedShort;
	const cost = plan.path?.cost ?? 0;
	const percentage = (value) => 100 * value / Math.max(1, plan.budget) + "%";
	return /* @__PURE__ */ jsxs("div", {
		className: "meter",
		children: [
			/* @__PURE__ */ jsxs("header", { children: [
				!view.initiative || view.turn === actor.id ? /* @__PURE__ */ jsx(MovementModeSelect, {
					actor,
					view,
					send,
					disabled
				}) : /* @__PURE__ */ jsxs("span", { children: [/* @__PURE__ */ jsx(Footprints, {}), label] }),
				/* @__PURE__ */ jsxs("strong", {
					"aria-live": "polite",
					title: label,
					children: [
						plan.mine ? plan.remaining + " / " : "",
						plan.budget,
						" ",
						ru.feet
					]
				}),
				edit && /* @__PURE__ */ jsx("button", {
					type: "button",
					className: "icon",
					"data-testid": "action-correct",
					title: msg("Исправить расход движения"),
					disabled,
					onClick: edit,
					children: /* @__PURE__ */ jsx(Pencil, {})
				})
			] }),
			plan.mine && /* @__PURE__ */ jsxs("div", {
				className: "track",
				children: [/* @__PURE__ */ jsx("i", { style: { width: percentage(Math.max(0, plan.remaining - cost)) } }), /* @__PURE__ */ jsx("i", {
					className: plan.reason ? "short" : "planned",
					style: { width: percentage(Math.min(plan.remaining, cost)) }
				})]
			}),
			/* @__PURE__ */ jsx(MovementNotes, {
				actor,
				view
			})
		]
	});
}
function useRouteCheck(cmd, view, send, disabled) {
	const key = cmd && JSON.stringify([
		cmd,
		view.locationId,
		view.strictness,
		view.alternating,
		view.riskyCells,
		view.tokens.map((t) => [
			t.id,
			t.x,
			t.y,
			t.defeated
		])
	]);
	const [attempt, setAttempt] = useState();
	const current = attempt?.key === key ? attempt : void 0;
	function check() {
		if (!cmd || !key || disabled) return;
		setAttempt({ key });
		send(cmd, (id) => {
			if (id === "risk" || id === "clear") setAttempt((last) => last?.key === key ? {
				key,
				risk: id === "risk"
			} : last);
		});
	}
	useEffect(() => {
		if (current) return;
		if (cmd && !disabled) check();
		else if (attempt) setAttempt(void 0);
	});
	const waiting = !!cmd && current?.risk == null;
	return {
		risk: current?.risk === true,
		waiting,
		retry: waiting && current && !disabled ? check : void 0,
		invalidate: () => {
			if (key) setAttempt({ key });
		}
	};
}
function MovePreview({ actor, view, plan, at, gm, send, disabled, cancel, setWaypoints }) {
	const preview = useRef(null);
	const { path, remaining, reason, waypoints = [] } = plan;
	const last = waypoints.at(-1);
	const pinned = last && sameCell(last, at);
	const full = waypoints.length >= 12;
	const override = gm && !!reason && reason !== "occupied";
	const revision = actionsOf(actor).revision;
	const initiativeRevision = view.initiative?.revision;
	const portion = !gm && routePortion(plan, view, actor);
	const [choice, select] = useState();
	const key = portion ? JSON.stringify([
		view.locationId,
		actor.id,
		revision,
		initiativeRevision,
		path?.cells,
		path?.cost,
		remaining,
		waypoints,
		portion.at,
		portion.cost,
		view.strictness
	]) : void 0;
	useEffect(() => {
		if (choice && choice !== key) select(void 0);
	}, [choice, key]);
	const partial = portion && choice === key ? portion : void 0;
	const end = partial?.at ?? at;
	const checkpoints = partial?.waypoints ?? waypoints;
	const route = partial ?? path;
	const warn = !gm && !partial && reason === "range" && view.strictness === "warn";
	const custom = !gm && plan.mine && !!route && (!reason || warn || !!partial) && (checkpoints.length > 0 || warn);
	const check = useRouteCheck(custom ? {
		type: "checkRoute",
		id: actor.id,
		at: end,
		waypoints: checkpoints,
		revision,
		initiativeRevision,
		preview: {
			path: route.cells,
			cost: route.cost
		}
	} : void 0, view, send, disabled);
	const risk = plan.mine && (gm ? view.opportunities !== false && plan.exits.length > 0 : custom ? check.risk : (!reason || !!partial) && !!view.riskyCells?.includes(coord(end)));
	useEffect(() => {
		const panel = preview.current;
		if (!panel || !(panel.getRootNode() instanceof ShadowRoot)) return;
		const frame = requestAnimationFrame(() => panel.scrollIntoView({ block: "nearest" }));
		return () => cancelAnimationFrame(frame);
	}, [
		at.x,
		at.y,
		pinned,
		risk,
		reason,
		choice
	]);
	const fear = reason === "blocked" && plan.strictness !== "off" && fearLimit(actor, view.tokens, plan.alternating)?.(actor, at) === false;
	const details = partial ? msg`Останется ${remaining - partial.cost} фт` : fear ? msg("Нельзя приближаться к источнику страха.") : reason === "range" ? [
		ru.missing,
		path.cost - remaining,
		ru.feet
	].join(" ") : reason === "access" ? ru.waiting : reason ? ru[reason] : plan.free ? ru.freeHint : [
		ru.after,
		Math.max(0, remaining - path.cost),
		ru.feet
	].join(" ");
	function confirm(relocate = false) {
		if (disabled || check.waiting || !gm && reason && !warn && !partial) return;
		check.invalidate();
		send({
			type: "move",
			id: actor.id,
			from: {
				x: actor.x,
				y: actor.y
			},
			at: end,
			turn: view.turn,
			...relocate ? { relocate: true } : { override },
			...!relocate && checkpoints.length ? { waypoints: checkpoints } : {},
			...warn ? { confirmRange: true } : {},
			revision,
			initiativeRevision,
			preview: !relocate && route ? {
				path: route.cells,
				cost: route.cost,
				risk
			} : void 0
		}, cancel);
	}
	const addLabel = full ? msg("Достигнут предел точек маршрута") : msg("Добавить точку маршрута · ") + coord(at);
	const undoLabel = last && msg("Убрать последнюю точку маршрута · ") + coord(last);
	const choosePart = portion && /* @__PURE__ */ jsxs("label", {
		className: "route-portion",
		children: [
			/* @__PURE__ */ jsx("input", {
				type: "checkbox",
				checked: !!partial,
				disabled,
				"data-testid": "move-partial",
				onChange: (e) => select(e.target.checked ? key : void 0)
			}),
			partial ? /* @__PURE__ */ jsx(Undo2, { "aria-hidden": "true" }) : /* @__PURE__ */ jsx(Footprints, { "aria-hidden": "true" }),
			partial ? msg("Вернуться к полному пути") : msg`Пройти первые ${portion.cost} фт · ${coord(portion.at)}`
		]
	});
	return /* @__PURE__ */ jsxs("div", {
		ref: preview,
		"data-player-route": !gm || void 0,
		"data-short": !!partial || void 0,
		className: "preview route-preview" + (warn ? " overrun" : reason && !partial ? " refused" : ""),
		children: [/* @__PURE__ */ jsxs("div", {
			"aria-live": "polite",
			className: "route-facts",
			children: [
				/* @__PURE__ */ jsxs("strong", { children: [
					portion && /* @__PURE__ */ jsx("span", {
						className: "route-full",
						children: msg("Весь путь")
					}),
					coord(actor),
					" → ",
					coord(at),
					path && " · " + path.cost + " " + ru.feet
				] }),
				!gm && plan.mine && reason === "range" && /* @__PURE__ */ jsx("span", {
					className: "route-budget",
					children: msg`Доступно ${remaining} фт`
				}),
				/* @__PURE__ */ jsx("span", {
					className: "route-balance",
					children: details
				}),
				/* @__PURE__ */ jsx(ReliefNote, {
					actor,
					view,
					at,
					path: path?.cells
				}),
				pinned && /* @__PURE__ */ jsx("small", { children: full ? msg("Выберите конечную клетку") : msg("Выберите следующую клетку") }),
				risk && /* @__PURE__ */ jsxs("span", {
					className: "move-risk",
					"data-testid": "move-risk",
					children: [/* @__PURE__ */ jsx(TriangleAlert, {}), msg("Риск атаки по возможности")]
				}),
				partial && /* @__PURE__ */ jsx("small", {
					className: "route-rest",
					children: msg`До ${coord(partial.at)} · ${partial.cost} фт. До цели ещё ${path.cost - partial.cost} фт. Продолжение вручную.`
				}),
				(partial || warn) && choosePart
			]
		}), /* @__PURE__ */ jsxs("div", {
			className: "actions",
			children: [
				/* @__PURE__ */ jsxs("button", {
					type: "button",
					"data-testid": "waypoint-add",
					className: "waypoint-add",
					title: addLabel,
					"aria-label": addLabel,
					disabled: disabled || !path || pinned || full,
					onClick: () => setWaypoints([...waypoints, at]),
					children: [/* @__PURE__ */ jsx(MapPinPlus, {}), last ? waypoints.length + "/12" : msg("Точка")]
				}),
				last && /* @__PURE__ */ jsx("button", {
					type: "button",
					"data-testid": "waypoint-undo",
					className: "icon",
					title: undoLabel,
					"aria-label": undoLabel,
					disabled,
					onClick: () => setWaypoints(waypoints.slice(0, -1)),
					children: /* @__PURE__ */ jsx(Undo2, {})
				}),
				!partial && !warn && choosePart,
				check.retry ? /* @__PURE__ */ jsxs("button", {
					type: "button",
					className: "primary",
					"data-testid": "route-retry",
					onClick: check.retry,
					children: [/* @__PURE__ */ jsx(RotateCw, {}), msg("Повторить проверку")]
				}) : (!reason || override || warn || partial) && /* @__PURE__ */ jsxs("button", {
					type: "button",
					"data-testid": partial ? "move-partial-confirm" : "move-confirm",
					className: override ? "danger" : "primary",
					disabled: disabled || check.waiting,
					onClick: () => confirm(),
					children: [/* @__PURE__ */ jsx(Check, {}), check.waiting ? msg("Проверяем путь…") : partial ? msg`Подтвердить · ${coord(end)}` : warn ? msg("Идти сверх лимита") : override ? ru.override : ru.move + " · " + coord(at)]
				}),
				gm && reason !== "occupied" && /* @__PURE__ */ jsxs("button", {
					type: "button",
					"data-testid": "move-relocate",
					disabled,
					title: msg("Телепортация или вынужденное перемещение без расхода движения и атак по возможности"),
					onClick: () => confirm(true),
					children: [/* @__PURE__ */ jsx(Move, {}), msg("Перенести без затрат")]
				}),
				/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "icon",
					"aria-label": ru.cancel,
					title: ru.cancel,
					onClick: cancel,
					children: /* @__PURE__ */ jsx(X, {})
				})
			]
		})]
	});
}
// packages/web/src/table/Opportunities.tsx
function Route({ actor, pending }) {
	return /* @__PURE__ */ jsxs("strong", { children: [
		coord(actor),
		" → ",
		coord(pending.at),
		" · ",
		pending.cost,
		msg(" фт")
	] });
}
function CancelMove({ pending, send, disabled }) {
	return /* @__PURE__ */ jsxs("button", {
		disabled,
		"data-testid": "move-cancel",
		onClick: () => send({
			type: "cancelMove",
			request: pending.request,
			id: pending.id
		}),
		children: [/* @__PURE__ */ jsx(X, {}), msg("Отменить перемещение")]
	});
}
function PendingMove({ actor, pending, send, disabled }) {
	return /* @__PURE__ */ jsxs("section", {
		className: "move-pending",
		"data-testid": "move-pending",
		children: [/* @__PURE__ */ jsxs("div", {
			role: "status",
			children: [
				/* @__PURE__ */ jsxs("span", { children: [/* @__PURE__ */ jsx(Hourglass, {}), msg("Ждём решения мастера")] }),
				/* @__PURE__ */ jsx(Route, {
					actor,
					pending
				}),
				/* @__PURE__ */ jsx("small", { children: msg("Движение пока не списано.") })
			]
		}), /* @__PURE__ */ jsx(CancelMove, {
			pending,
			send,
			disabled
		})]
	});
}
// packages/web/sheet/useMapZoom.ts
var cameras = /* @__PURE__ */ new WeakMap();
function readCamera(frame, key) {
	const board = frame?.querySelector(".board");
	if (!frame || !board || frame.hasAttribute("data-route-camera")) return;
	const rect = frame.getBoundingClientRect(), map = board.getBoundingClientRect();
	if (!map.width || !map.height) return;
	return {
		key,
		zoom: board.classList.contains("enlarged"),
		width: map.width,
		x: (rect.left + rect.width / 2 - map.left) / map.width,
		y: (rect.top + rect.height / 2 - map.top) / map.height
	};
}
function resume(camera) {
	if (!camera) return;
	if (camera.aiming) return readCamera(document.querySelector("[data-testid=\"table-map\"][data-hud]")?.shadowRoot?.querySelector(".scroller"), camera.key);
	const previous = cameras.get(camera.session);
	return previous?.key === camera.key ? previous : void 0;
}
function clearScale(frame) {
	frame.removeAttribute("data-map-scaled");
	frame.style.removeProperty("--pinch-width");
}
var pair = (a, b) => ({
	x: (a.clientX + b.clientX) / 2,
	y: (a.clientY + b.clientY) / 2,
	distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
});
/** Pinching changes the board's real layout width. Tile selection, hit testing
* and arrow-key scrolling can all continue to use the same bounding box. */
function useMapZoom(cols, rows, camera) {
	const scroller = useRef(null);
	const pinching = useRef(false);
	const [initial] = useState(() => resume(camera));
	const [zoom, setZoom] = useState(initial?.zoom ?? true);
	const session = camera?.session, key = camera?.key, aiming = camera?.aiming;
	useLayoutEffect(() => {
		if (!session || !key || aiming) return;
		const frame = scroller.current;
		const remember = () => {
			const snapshot = readCamera(frame, key);
			if (snapshot) cameras.set(session, snapshot);
		};
		const observer = new ResizeObserver(remember);
		observer.observe(frame);
		observer.observe(frame.querySelector(".board"));
		frame.addEventListener("scroll", remember);
		return () => {
			observer.disconnect();
			frame.removeEventListener("scroll", remember);
		};
	}, [
		session,
		key,
		aiming
	]);
	useLayoutEffect(() => {
		const frame = scroller.current;
		const board = frame.querySelector(".board");
		let release = 0;
		if (initial?.zoom) {
			frame.setAttribute("data-map-gesture", "");
			frame.style.setProperty("--pinch-width", initial.width + "px");
			frame.setAttribute("data-map-scaled", "");
			const rect = frame.getBoundingClientRect(), box = board.getBoundingClientRect();
			frame.scrollBy(box.left + initial.x * box.width - rect.left - rect.width / 2, box.top + initial.y * box.height - rect.top - rect.height / 2);
			release = requestAnimationFrame(() => {
				release = requestAnimationFrame(() => {
					if (!pinching.current) frame.removeAttribute("data-map-gesture");
				});
			});
		}
		return () => {
			cancelAnimationFrame(release);
		};
	}, [initial]);
	useLayoutEffect(() => {
		const frame = scroller.current;
		const board = frame.querySelector(".board");
		let start;
		let current;
		let animation = 0;
		let release = 0;
		let enlarged;
		function resize() {
			animation = 0;
			if (!start || !current) return;
			const limit = Math.max(start.fit * 2, cols * 120);
			const width = Math.max(start.fit, Math.min(limit, start.width * current.distance / start.distance));
			enlarged = width > start.fit + .5;
			frame.setAttribute("data-map-scaled", "");
			frame.style.setProperty("--pinch-width", width + "px");
			const box = board.getBoundingClientRect();
			frame.scrollBy(box.left + start.x * box.width - current.x, box.top + start.y * box.height - current.y);
		}
		function finish() {
			if (animation) {
				cancelAnimationFrame(animation);
				resize();
			}
			start = current = void 0;
			pinching.current = false;
			if (enlarged !== void 0) {
				const next = enlarged;
				const { scrollLeft, scrollTop } = frame;
				if (!next) clearScale(frame);
				flushSync(() => setZoom(next));
				frame.scrollTo(scrollLeft, scrollTop);
				enlarged = void 0;
			}
			release = requestAnimationFrame(() => {
				release = requestAnimationFrame(() => frame.removeAttribute("data-map-gesture"));
			});
		}
		function touch(event) {
			const fingers = Array.from(event.touches).filter((t) => frame.contains(t.target));
			if (!pinching.current && fingers.length < 2) return;
			if (event.cancelable) event.preventDefault();
			if (!fingers.length || event.type === "touchcancel") {
				finish();
				return;
			}
			pinching.current = true;
			cancelAnimationFrame(release);
			frame.setAttribute("data-map-gesture", "");
			if (fingers.length !== 2) {
				if (animation) {
					cancelAnimationFrame(animation);
					resize();
				}
				start = current = void 0;
				return;
			}
			current = pair(fingers[0], fingers[1]);
			if (!start) {
				const box = board.getBoundingClientRect();
				if (!box.width || !box.height || current.distance < 1) return;
				const height = parseFloat(getComputedStyle(frame).maxHeight) || frame.clientHeight;
				start = {
					x: (current.x - box.left) / box.width,
					y: (current.y - box.top) / box.height,
					distance: current.distance,
					width: box.width,
					fit: Math.min(frame.clientWidth, height * cols / rows, box.width)
				};
			} else if (!animation) animation = requestAnimationFrame(resize);
		}
		const events = [
			"touchstart",
			"touchmove",
			"touchend",
			"touchcancel"
		];
		for (const name of events) frame.addEventListener(name, touch, { passive: false });
		return () => {
			for (const name of events) frame.removeEventListener(name, touch);
			cancelAnimationFrame(animation);
			cancelAnimationFrame(release);
			frame.removeAttribute("data-map-gesture");
			clearScale(frame);
			pinching.current = false;
		};
	}, [cols, rows]);
	function toggleZoom() {
		if (pinching.current) return;
		if (scroller.current) clearScale(scroller.current);
		setZoom(!zoom);
	}
	return {
		scroller,
		zoom,
		toggleZoom,
		pinching
	};
}
// packages/web/sheet/route-camera.ts
function routeBounds(path, side) {
	let left = 1e400, right = 0, top = 1e400, bottom = 0;
	for (const p of path) {
		left = Math.min(left, p.x);
		right = Math.max(right, p.x + side);
		top = Math.min(top, p.y);
		bottom = Math.max(bottom, p.y + side);
	}
	return {
		left,
		right,
		top,
		bottom
	};
}
function offset$1(start, end, size, available) {
	const center = (start + end - available) / 2;
	const origin = size < available ? (size - available) / 2 : Math.max(0, Math.min(size - available, center));
	return Math.max(end - available, Math.min(start, origin));
}
function useRouteCamera(ref, path, side, cols, rows, zoom, long) {
	const { left, right, top, bottom } = routeBounds(path ?? [], side);
	const target = path?.at(-1);
	const x = target?.x, y = target?.y;
	useLayoutEffect(() => {
		const frame = ref.current;
		const board = frame?.querySelector(".board");
		const panel = frame?.parentElement?.querySelector(".route-preview");
		if (!frame || !board || !panel || x === void 0 || y === void 0) return;
		let saved;
		let fitted;
		const clear = () => {
			frame.removeAttribute("data-route-camera");
			frame.style.removeProperty("--route-width");
		};
		function fit() {
			if (!frame || !board || !panel || x === void 0 || y === void 0 || frame.hasAttribute("data-map-gesture")) return;
			const rect = frame.getBoundingClientRect();
			const margin = 10;
			const inset = (parseFloat(getComputedStyle(frame).scrollPaddingTop) || 0) + margin;
			const w = frame.clientWidth - 20;
			const h = panel.getBoundingClientRect().top - rect.top - inset - margin;
			if (w < 64 || h < 48) return;
			const map = board.getBoundingClientRect();
			const badge = board.querySelector(".route-height");
			const bw = badge?.offsetWidth ?? 0, bh = badge?.offsetHeight ?? 0;
			const before = badge?.hasAttribute("data-left"), above = badge?.hasAttribute("data-above");
			const dx = (before ? right - x - side : x - left) + side * .75;
			const dy = (above ? bottom - y - side : y - top) + side * .88;
			const maxStep = Math.min(w / (right - left), h / (bottom - top), (w - bw) / dx, (h - bh) / dy);
			const current = map.width / cols;
			const step = Math.min(maxStep, !zoom && long ? Math.max(current, 40) : current);
			if (step <= 0) return;
			const l = Math.min(left * step, (x + .25 * side) * step - (before ? bw : 0));
			const r = Math.max(right * step, (x + .75 * side) * step + (!before ? bw : 0));
			const t = Math.min(top * step, (y + .12 * side) * step - (above ? bh : 0));
			const b = Math.max(bottom * step, (y + .88 * side) * step + (!above ? bh : 0));
			if (step === current && map.left + l >= rect.left + margin && map.left + r <= rect.left + margin + w && map.top + t >= rect.top + inset && map.top + b <= rect.top + inset + h) return;
			saved ??= {
				left: frame.scrollLeft,
				top: frame.scrollTop,
				width: rect.width,
				height: rect.height
			};
			frame.style.setProperty("--route-width", step * cols + "px");
			frame.setAttribute("data-route-camera", "");
			const box = board.getBoundingClientRect();
			frame.scrollBy(box.left - rect.left + offset$1(l, r, step * cols, w) - margin, box.top - rect.top + offset$1(t, b, step * rows, h) - inset);
			fitted = {
				x: frame.scrollLeft,
				y: frame.scrollTop
			};
		}
		fit();
		const observer = new ResizeObserver(fit);
		observer.observe(frame);
		observer.observe(panel);
		function pinch(e) {
			if (!frame || !board || e.touches.length < 2) return;
			observer.disconnect();
			if (!saved) return;
			frame.style.setProperty("--pinch-width", board.getBoundingClientRect().width + "px");
			frame.setAttribute("data-map-scaled", "");
			saved = void 0;
			clear();
		}
		frame.addEventListener("touchstart", pinch, { passive: true });
		return () => {
			observer.disconnect();
			frame.removeEventListener("touchstart", pinch);
			if (!saved || !fitted) return;
			const dx = frame.scrollLeft - fitted.x, dy = frame.scrollTop - fitted.y;
			const width = board.getBoundingClientRect().width;
			clear();
			const scale = board.getBoundingClientRect().width / width;
			if (saved.width === frame.clientWidth && saved.height === frame.clientHeight) frame.scrollTo(saved.left + dx * scale, saved.top + dy * scale);
		};
	}, [
		ref,
		left,
		right,
		top,
		bottom,
		x,
		y,
		side,
		cols,
		rows,
		zoom,
		long
	]);
}
// packages/web/sheet/spellTargets.ts
function visibleSpellTokens({ tokens, fog, grid = defaultGrid }) {
	const open = revealedCells(fog, grid);
	return tokens.filter((t) => !t.hidden && fullyVisible(t, grid, open));
}
function compare(feet, range) {
	const limit = typeof range === "number" ? range : range === "self" ? 0 : range === "touch" ? 5 : void 0;
	return {
		feet,
		distant: limit !== void 0 && feet > limit
	};
}
function targetDistance(actor, token, range, alternating) {
	return compare(distanceToTarget(actor, token, alternating), range);
}
function originDistance(actor, origin, range, alternating) {
	return compare(distanceToOrigin(actor, origin, alternating), range);
}
// packages/web/sheet/AimLayer.tsx
function friendlyFire(actor, hits) {
	const side = sideOf(actor);
	return hits.filter((t) => t.id === actor.id || side !== "neutral" && sideOf(t) === side);
}
/** Use the exact centres that Board renders (including tiny pieces sharing
* a square), but evaluate range using occupied cells and grid intersections. */
function AimLayer({ actor, targets, origin, grid, range, alternating, center }) {
	const start = center(actor, actor);
	const rays = origin ? [{
		id: "point",
		to: origin,
		...originDistance(actor, origin, range, alternating)
	}] : targets.filter((t) => t.id !== actor.id).map((t) => ({
		id: t.id,
		to: center(t, t),
		...targetDistance(actor, t, range, alternating)
	}));
	if (!rays.length) return null;
	return /* @__PURE__ */ jsx("svg", {
		className: "aim-rays",
		viewBox: `0 0 ${grid.cols} ${grid.rows}`,
		preserveAspectRatio: "none",
		"data-testid": "aim-rays",
		"aria-hidden": "true",
		children: rays.map(({ id, to, distant }) => /* @__PURE__ */ jsxs("g", {
			"data-distant": distant,
			children: [
				/* @__PURE__ */ jsx("line", {
					x1: start.x,
					y1: start.y,
					x2: to.x,
					y2: to.y
				}),
				/* @__PURE__ */ jsx("line", {
					x1: start.x,
					y1: start.y,
					x2: to.x,
					y2: to.y
				}),
				origin && /* @__PURE__ */ jsx("circle", {
					cx: to.x,
					cy: to.y,
					r: ".13"
				})
			]
		}, id))
	});
}
// packages/web/sheet/TableMap.tsx
function MapContainer({ spell, immersive, hud, choosing, children }) {
	const [root, setRoot] = useState();
	const attach = useCallback((host) => {
		if (host) setRoot(host.shadowRoot ?? host.attachShadow({ mode: "open" }));
	}, []);
	return /* @__PURE__ */ jsx("div", {
		ref: attach,
		"data-testid": spell ? "spell-map" : "table-map",
		"data-immersive": immersive || void 0,
		"data-hud": hud || void 0,
		"data-choosing": hud && choosing || void 0,
		children: root && createPortal(/* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("style", { children: ":root {\n  font: 15px/1.4 system-ui, sans-serif;\n  color: #f4efdf;\n  --muted: #aeb9b6;\n  --gold: #f0c57c;\n  --edge: #354243;\n  --panel: #182122;\n  --bg: #0e1516;\n  background: var(--bg);\n  accent-color: var(--gold);\n}\n* { box-sizing: border-box; }\nbody { margin: 0; }\nh1,h2,h3,p { margin: 0; }\nh1,h2,h3 { font: 600 25px/1.2 Georgia, 'Times New Roman', serif; overflow-wrap: anywhere; }\nh1 { font-size: 26px; }\nh3 { font-size: 21px; }\np { line-height: 1.55; color: var(--muted); }\nsmall, label, footer { font-size: 14px; color: var(--muted); }\nbutton, .button, input, textarea {\n  background: #222e2f;\n  border: 1px solid #3d4a4b;\n  color: inherit;\n  font: inherit;\n  border-radius: 9px;\n  padding: 9px 14px;\n  min-height: 42px;\n}\nbutton,.button, header, footer, .actions, .turn, .brand, .person, .row, footer span, .check, .counter, .portraitRow, .toast {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n}\nbutton, .button {\n  font-weight: 600;\n  font-size: 14px;\n  cursor: pointer;\n  text-decoration: none;\n  justify-content: center;\n  color: #edece4;\n  transition: background .12s, color .12s;\n  touch-action: manipulation;\n}\nbutton:hover, .button:hover { background: #314042; }\nbutton:disabled { opacity: .55; cursor: default; }\n:focus-visible, .upload:focus-within { outline: 2px solid var(--gold); outline-offset: 2px; }\nbutton.icon { min-width: 40px; padding: 8px; }\nsvg { width: 19px; height: 19px; flex-shrink: 0; }\n.primary { background: var(--gold); border-color: #f8d79f; color: #2d210f; }\n.primary:hover { background: #ffda99; }\n.plain, .icon, .person { background: transparent; border-color: transparent; }\n.plain { color: var(--gold); }\n.danger, [role=alert] { color: #ffac98; }\nbutton.danger:hover { background: #462b27; }\n.spacer { flex: 1; }\n.wide { width: 100%; }\n.brand svg { color: var(--gold); width: 30px; height: 30px; }\n.brand small { border-left: 1px solid var(--edge); padding-left: 14px; margin-left: 4px; }\nheader, footer { justify-content: space-between; }\nb { background: #354141; color: #e1e9dd; padding: 2px 9px; border-radius: 20px; font-size: 13px; }\n.gm {\n  display: grid;\n  grid-template-columns: minmax(0, 1fr) clamp(340px, 26vw, 400px);\n  grid-template-rows: auto minmax(0,1fr);\n  height: 100dvh;\n  background: radial-gradient(ellipse at 35% 42%, #203433, var(--bg) 70%);\n}\n.top { grid-column: span 2; padding: 14px 24px; border-bottom: 1px solid var(--edge); background: #141d1e; }\n.workspace { min-width: 0; display: flex; flex-direction: column; padding: 18px 24px; gap: 15px; }\n.stage { flex: 1; min-height: 0; display: grid; place-items: center; container-type: size; }\n.connected { color: #88debd; }\n.panel {\n  background: var(--panel);\n  border-left: 1px solid var(--edge);\n  padding: 20px;\n  display: flex;\n  flex-direction: column;\n  gap: 14px;\n  overflow: auto;\n}\n.panel header h2 { font-size: 23px; }\n.panel .roster-title { gap: 6px; }\n.panel .roster-title h2 { font-size: 18px; white-space: nowrap; }\n.panel .roster-title button { min-height: 36px; padding: 5px 7px; gap: 5px; }\n.panel .roster-title .catalog-open { margin-left: auto; }\n.panel .roster-title .groups-open { margin-left: 0; }\n.panel.catalog-panel { min-height: 0; }\n@media (max-width: 1490px) {\n  .panel .roster-title .groups-open svg { display: none; }\n}\n.roster-add { display: grid; grid-template-columns: 1fr auto; gap: 8px; }\n.roster-add button { padding-inline: 9px; gap: 6px; }\n.turn { color: var(--gold); border-bottom: 1px solid var(--edge); padding-bottom: 15px; overflow-wrap: anywhere; }\n.turn svg { color: var(--gold); }\n.turn small { color: inherit; font-weight: 500; }\n.turn strong { display: block; color: #fff; }\n.turn button { margin-left: auto; }\n.list { min-height: 90px; flex: 1; overflow-y: auto; }\n.person { flex: 1; min-width: 0; text-align: left; justify-content: flex-start; padding: 10px 8px; gap: 14px; }\n.person > span:nth-child(2) { display: grid; min-width: 0; gap: 3px; }\n.person strong { text-overflow: ellipsis; overflow: hidden; white-space: nowrap; font-size: 16px; }\n.person small { font-weight: 400; font-size: 13px; }\n.row { border: 1px solid transparent; border-bottom-color: #2b3839; padding-right: 6px; }\n.row.chosen { background: #33342c; border-color: #9e8355; border-radius: 10px; }\n.row .icon { color: var(--muted); }\n.details { border-top: 1px solid var(--edge); padding-top: 10px; }\n.details > p { max-height: 82px; overflow-y: auto; overflow-wrap: anywhere; white-space: pre-wrap; }\n.details .actions { margin-top: 8px; flex-wrap: wrap; gap: 4px; }\n.details .actions button { padding-inline: 7px; gap: 5px; font-size: 13px; }\n.board {\n  position: relative;\n  width: min(100cqw, 100cqh * var(--cols) / var(--rows));\n  aspect-ratio: var(--cols) / var(--rows);\n  container-type: size;\n  isolation: isolate;\n  user-select: none;\n  -webkit-user-select: none;\n  background: #203b38;\n  box-shadow: 0 0 0 1px #847456, 0 8px 36px #0008;\n}\n.workspace .board { cursor: crosshair; }\n.board > img, .board > canvas, .board > .grid {\n  position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none;\n}\n.board > img, .board > canvas { object-fit: contain; }\n.board > .grid { box-shadow: inset 0 0 min(5cqw, 9cqh) #07131ba1; }\n.avatar {\n  position: relative;\n  width: 42px;\n  aspect-ratio: 1;\n  font: 700 22px/1 Georgia, serif;\n  flex-shrink: 0;\n  border-radius: 50%;\n  background: radial-gradient(#314444, #131b1b);\n  border: 2px solid;\n  display: grid;\n  place-items: center;\n  box-shadow: 0 0 0 2px #121819, 0 3px 6px #0007;\n}\n.avatar img, .avatar canvas { border-radius: inherit; position: absolute; width: 100%; height: 100%; pointer-events: none; }\n.avatar.mob { background: radial-gradient(#54342c,#251b1a); }\n.avatar .hero-symbol, .piece > .hero-symbol {\n  position: absolute; pointer-events: none; color: #fff; fill: none; stroke: currentColor;\n  background: #0e1516; border-radius: 50%; forced-color-adjust: none;\n}\n.avatar .hero-symbol { bottom: -15%; right: -15%; width: 53%; height: 53%; padding: 5%; }\n/* The upper corner leaves the faction, HP, conditions and caption free.\n   Switch corners if the bearing points here and the other corner is clear. */\n.piece > .hero-symbol { top: 0; right: 0; width: 36%; height: 36%; padding: 4%; }\n.piece:has(.hero-symbol) .avatar .badge { top: auto; bottom: 0; }\n.piece:has(.token-health) > .hero-symbol { width: 27%; height: 27%; padding: 2.5%; }\n.piece:not(.area-hit):not(:has(.token-locked)) > .hero-symbol[data-flip] { left: 0; right: auto; }\n.eye { position: absolute; bottom: -5%; right: -10%; color: white; background: #191e1f; border-radius: 50%; padding: 2px; width: 46%; height: 46%; }\n.piece, .spot {\n  position: absolute; width: calc(100% / var(--cols)); height: calc(100% / var(--rows));\n  display: grid; place-items: center; grid-template: 100% / 100%;\n  /* Descendant cqw units follow the figure's footprint, including tiny quarters. */\n  container-type: inline-size;\n  /* Leave time for the server round trip within the 150 ms movement budget. */\n  transition: top 40ms, left 40ms;\n}\n.piece .avatar { width: 85%; font-size: 45.6cqw; border-width: max(min(2px, 6cqw), 3.52cqw); }\n.piece > * { pointer-events: none; }\n.workspace .piece { cursor: grab; touch-action: none; }\n.workspace .piece:active { cursor: grabbing; z-index: 5; }\n.piece.hidden { opacity: .65; }\n.piece.hidden .avatar { border-style: dashed; }\n.piece.selected { z-index: 2; box-shadow: inset 0 0 0 2px #ffe7a0; background: #fdd06835; }\n.piece.active .avatar { outline: 4.16cqw solid #ffdc74; outline-offset: 3.2cqw; box-shadow: 0 0 24cqw 6.4cqw #fca73d; }\n/* The silhouette marks allegiance even if the portrait frame uses the same\n   colour. Only the portrait and the white bearing marker turn with the piece. */\n.piece .avatar img { transform: rotate(var(--facing)); }\n.piece .avatar::after {\n  content: ''; position: absolute; inset: -10%; transform: rotate(var(--facing));\n  background: white; clip-path: polygon(50% 0, 60% 15%, 50% 12%, 40% 15%);\n}\n.figure-side {\n  position: absolute; bottom: 10%; left: 7%; width: 25%; aspect-ratio: 1;\n  background: #111d1f;\n}\n.figure-side::after { content: ''; position: absolute; inset: 14%; }\n.piece[data-side=party] .figure-side,\n.piece[data-side=party] .figure-side::after { clip-path: polygon(0 0, 100% 0, 96% 66%, 50% 100%, 4% 66%); }\n.piece[data-side=party] .figure-side::after { background: #6be7ed; }\n.piece[data-side=enemy] .figure-side { transform: rotate(45deg); width: 21%; left: 9%; }\n.piece[data-side=enemy] .figure-side::after { background: #ff8265; }\n.piece[data-side=neutral] .figure-side,\n.piece[data-side=neutral] .figure-side::after { border-radius: 50%; }\n.piece[data-side=neutral] .figure-side::after { background: #f5eedc; }\n.piece:not([data-span=\"1\"])::before {\n  content: ''; position: absolute; inset: 1px; pointer-events: none;\n  border: clamp(1px, 1.5cqw, 4px) solid #fff1ccad; border-radius: 6%;\n  box-shadow: inset 0 0 0 1px #000a; background: #18222340;\n}\n.piece.hidden:not([data-span=\"1\"])::before { border-style: dashed; }\n.piece:not([data-span=\"1\"]) .avatar { width: 77%; font-size: 35cqw; }\n.piece:not([data-span=\"1\"]) .figure-side { width: 15%; }\n.piece[data-side=enemy]:not([data-span=\"1\"]) .figure-side { width: 12%; }\n.piece.area-hit:not([data-span=\"1\"])::after {\n  width: min(16%, 34px); border-width: min(3px, 2.4cqw); box-shadow: 0 0 0 min(2px, 1.92cqw) #371918;\n}\n.piece[data-size=tiny] .avatar { box-shadow: 0 0 0 max(.5px, 4cqw) #121819; }\n.tag {\n  display: none;\n  position: absolute; top: 95%; z-index: 3;\n  white-space: nowrap; max-width: max(100px, 208cqw); text-overflow: ellipsis; overflow: hidden;\n  padding: .1em .5em; background: #0e181bed; font-weight: 600; font-size: clamp(12px, 20.8cqw, 20px); border-radius: 5px;\n}\n.workspace .piece:hover .tag { display: block; }\n.workspace .piece:hover { z-index: 4; }\n.invitation small { max-width: 100%; overflow-wrap: anywhere; user-select: text; }\n.invitation { display: grid; justify-items: center; gap: .7em; text-align: center; padding-block: 1em; }\n.invitation img { width: 180px; border-radius: 12px; }\n.invitation strong { font: 600 2em/1 system-ui; color: var(--gold); letter-spacing: .16em; }\n.entry, dialog, .phone { width: min(100%,460px); margin: auto; padding: 24px; }\n.entry { padding-top: clamp(18px,6vh,80px); }\n.entry .brand { justify-content: center; margin-bottom: 28px; }\n.entry .sheet-link { text-decoration: none; margin-bottom: 16px; min-height: 48px; color: var(--gold); width: 100%; }\n.entry h2 { margin-bottom: 10px; }\n.entry p { margin-bottom: 20px; }\n.entry + .toast { position: static; transform: none; margin: 0 auto 16px; }\ndialog { background: var(--panel); color: inherit; border: 1px solid #45504d; border-radius: 18px; max-height: 96dvh; box-shadow: 0 24px 90px #000b; }\ndialog::backdrop { background: #030708bb; }\ndialog header, dialog p { margin-bottom: 16px; }\ndialog small[role=alert] { display: block; margin-top: 8px; }\n.editor { display: grid; gap: 15px; }\nlabel:not(.button,.check) { display: grid; gap: 6px; }\ninput, textarea { width: 100%; color: #fff; font-size: 16px; min-width: 0; }\ninput[type=checkbox] { width: 20px; min-height: 20px; }\ninput[type=range] { padding: 0; }\ninput[type=number] { appearance: textfield; }\ninput::-webkit-inner-spin-button { appearance: none; }\n.editor button.primary, .phone button { min-height: 48px; }\n.upload { position: relative; overflow: hidden; }\n.upload input { position: absolute; inset: 0; height: 100%; opacity: 0; cursor: pointer; }\n.crop { width: 106px; font-size: 50px; border-width: 4px; }\n.crop canvas { touch-action: none; cursor: grab; pointer-events: auto; }\n.portraitRow { justify-content: center; gap: 20px; }\n.portraitRow small { font-size: 12px; }\n.colors { display: flex; justify-content: space-between; }\n.colors button { background: transparent; border: 0; padding: 0; width: 12%; height: 44px; }\n.colors span { background: currentColor; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; }\n.colors svg { color: #142223; stroke-width: 3; }\n.pair { display: grid; grid-template-columns: 2fr 1fr; gap: 18px; }\n.mob-stats { grid-template-columns: 1fr 64px 136px; gap: 12px; }\n@media (max-height: 850px) {\n  dialog:has(.mob-stats) { padding-block: 16px; }\n  .editor:has(.mob-stats) { gap: 8px; }\n  .editor:has(.mob-stats) .crop { width: 84px; }\n}\n@media (max-width: 450px) {\n  .mob-stats { grid-template-columns: 1fr 64px; }\n  .mob-stats label:last-child { grid-column: 1 / -1; }\n}\n.counter { gap: 4px; }\n.initial-health { display: grid; gap: 6px; min-width: 0; }\n.counter input { text-align: center; padding-inline: 3px; }\n.mapPreview { width: 100%; }\n.phone { padding: 16px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }\n.phone header { justify-content: flex-start; }\n.phone h2 { min-width: 0; }\n.phone .turn { font-weight: 600; padding: 6px 0 10px; }\n.phone p { text-align: center; }\n.phone .icon { min-width: 48px; }\n.scroller { width: 100%; max-height: min(48dvh, 432px); overscroll-behavior: contain; max-width: calc(100vw - 32px); overflow: auto; border-radius: 6px; }\n.scroller .board { margin-inline: auto; width: auto; max-height: inherit; }\n.scroller .enlarged { width: calc(48px * var(--cols)); max-height: none; }\n.phone footer { margin-top: -10px; }\n.phone footer > span { min-width: 0; white-space: nowrap; }\n.phone footer .phone-location { display: block; overflow: hidden; text-overflow: ellipsis; }\n.phone footer button { flex-shrink: 0; }\n.toast { position: fixed; bottom: 22px; left: 50%; transform: translateX(-50%); background: #2c2522; border: 1px solid #94583d; border-radius: 10px; padding: 10px 18px; width: max-content; max-width: 90%; box-shadow: 0 4px 20px #0008; z-index: 10; }\n@media (max-width: 980px) {\n  .gm { display: flex; flex-direction: column; height: auto; }\n  .top, .scene { flex-wrap: wrap; }\n  .workspace .stage { flex: none; width: 100%; aspect-ratio: 16/9; }\n  .workspace, .top { padding: 12px; }\n  .list { max-height: 360px; }\n  .panel { border: 0; }\n}\n@media (max-width: 480px) {\n  .entry, dialog { padding: 16px; }\n  .portraitRow { gap: 12px; }\n  .crop { width: 88px; }\n  .brand small { display: none; }\n}\n@media (prefers-reduced-motion: reduce) {\n  .piece { transition: none; }\n}\n\n.editor details > summary { cursor: pointer; color: var(--gold); }\n.editor details[open] > * + * { margin-top: 10px; }\n.editor input[readonly] { color: var(--muted); }\n.editor .pair > label { min-width: 0; }\n.phone .portraitButton { gap: 14px; width: 100%; justify-content: flex-start; padding: 0; background: none; border: 0; }\n.portraitButton > svg { margin-left: auto; color: var(--gold); }\n.phone footer .plain { padding-inline: 2px; }\n.phone .scroller { touch-action: pan-x pan-y; }\n.phone .scroller .board { touch-action: manipulation; }\n.board svg.path { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }\n.spot { font-weight: bold; border: 2px solid var(--gold); background: #ffdb7540; z-index: 3; pointer-events: none; }\n.spot span { background: #192726; color: var(--gold); padding: .12em .25em; border-radius: 4px; font-size: 29.6cqw; }\n.spot.denied { border-color: #ff947f; background: #ff63442e; }\n.spot.denied span { color: #ff947f; font-size: 51.2cqw; line-height: 1; }\n.board.figure-route .path:has(polyline, text) { z-index: 3; }\n.board.figure-route .spot span { font-size: clamp(10px, 14cqw, 22px); }\n.meter { display: grid; gap: 8px; margin-block: 6px; }\n.meter header, .phone .meter header { justify-content: space-between; }\n.meter header span { display: flex; align-items: center; gap: 8px; color: var(--muted); }\n.meter strong { color: #a0ebd2; font-variant-numeric: tabular-nums; }\n.track { display: flex; background: #2d3939; height: 8px; border-radius: 8px; overflow: hidden; }\n.track i { background: #6edbbb; }\n.track .planned { background: var(--gold); }\n.track .short { background: #ff947f; }\n.preview { display: flex; justify-content: space-between; align-items: center; gap: 12px; }\n.preview > div:first-child { display: grid; gap: 2px; font-variant-numeric: tabular-nums; }\n.preview span { color: #9fe5cd; font-size: 14px; }\n.preview.refused span { color: #ffac98; }\n.preview .icon { background: #233030; }\n.workspace .preview, .workspace footer { min-height: 50px; }\n.phone .preview { flex-wrap: wrap; padding: 14px; border: 1px solid #344747; border-radius: 12px; background: var(--panel); }\n.phone .preview .actions:has(.primary) { width: 100%; }\n.phone .preview .primary { flex: 1; }\n.phone .preview strong { font-size: 18px; }\n.phone .preview.refused { border-color: #8d5548; }\n@media (max-height: 700px) {\n  .phone .scroller { max-height: 39dvh; }\n  .phone { gap: 7px; padding-block: 8px; }\n}\n.avatar .badge {\n  position: absolute; top: -18%; right: -18%; min-width: 1.45em; border-radius: 1em;\n  border: 1px solid; text-align: center; background: #111c1e; font: 700 .6em/1.35 system-ui;\n}\n\n/* Keep the status distinct from hidden tokens and the current-turn ring. */\n.avatar.defeated { background: #242728; }\n.avatar.defeated img { filter: grayscale(1) brightness(.6); }\n.avatar .defeated-mark {\n  position: absolute; inset: 0; width: 100%; height: 100%;\n  color: #f9b19c; background: #24110c77; border-radius: inherit;\n  filter: drop-shadow(0 1px 2px #141517); stroke-width: 2;\n}\n.avatar.defeated .badge { z-index: 1; }\n.defeated-note { color: #f2b6a6; font-size: 14px; }\n.details .defeated-note { font-size: 12px; }\n.row { gap: 4px; padding-right: 3px; }\n.row .person { gap: 8px; padding-inline: 5px; }\n.row .person small { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }\n.row .icon { min-width: 32px; padding-inline: 5px; }\n.row .health-button:not(:has(.health-button-values)) { color: var(--muted); border-color: transparent; background: none; }\n.row .health-button:not(:has(.health-button-values)):hover { color: #b4e5ca; background: #26312e; }\n.row .health-button:not(:has(.health-button-values)) > span { display: none; }\n.row .health-button { min-width: 35px; }\n.health-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-block: 6px; }\n.health-actions .inspiration { order: 1; flex-basis: 100%; }\n.inspiration[aria-pressed=true], .phone .inspiration { color: #ffdf8d; }\n.health-actions button { min-height: 37px; }\n.defeat-button { margin-left: auto; font-size: 13px; padding: 6px 9px; gap: 6px; color: var(--muted); }\n.defeat-button svg { width: 16px; height: 16px; }\n.defeat-button.at-zero { color: #ffb29f; border-color: #985b4a; }\n.defeat-button[aria-pressed=true] { color: var(--gold); border-color: #826d48; }\n.hp-undo { min-width: 0; gap: 6px; font-size: 13px; padding: 6px; white-space: nowrap; }\n.hp-undo span { display: block; max-width: 26ch; text-overflow: ellipsis; overflow: hidden; }\n.phone > header .portraitButton { min-width: 0; gap: 8px; }\n.phone > header .portraitButton h2 { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n@media (max-width: 419px) {\n  .phone > header .portraitButton h2 { font-size: 20px; }\n  .phone > header .portraitButton > svg { display: none; }\n}\n\n.invite-network { display: grid; gap: 6px; min-width: 0; margin-bottom: 14px; }\n.invite-network select {\n  width: 100%; min-width: 0; min-height: 44px; padding: 6px 10px;\n  color: inherit; border: 1px solid var(--edge); background: var(--panel); border-radius: 8px; font: inherit;\n}\n.invite-network small { line-height: 1.4; font-weight: 400; }\n/* Keep the lower rim free for the TV caption, the faction and condition\n   badges. Container units follow the actual footprint, even a Tiny quarter. */\n.piece .token-health {\n  position: absolute;\n  top: 13%;\n  left: 22%;\n  width: 56%;\n  height: min(7cqw, 10px);\n  overflow: hidden;\n  border-radius: 10px;\n  background: #572630;\n  box-shadow: 0 0 0 min(3cqw, 1.5px) #0b111b;\n  forced-color-adjust: none;\n}\n.token-health > span { display: block; height: 100%; background: #8df2be; }\n/* The public gauge only has ten steps. Mark them when there is enough room. */\n@container (width >= 64px) {\n  .token-health[data-mode=bar]::after {\n    content: '';\n    position: absolute;\n    inset: 0;\n    background: repeating-linear-gradient(to right, transparent 0 calc(10% - 1px), #0b111ba6 calc(10% - 1px) 10%);\n  }\n}\n.piece .token-locked {\n  position: absolute;\n  left: 3%;\n  top: 3%;\n  width: min(29cqw, 26px);\n  height: min(29cqw, 26px);\n  padding: min(4cqw, 4px);\n  color: #ffdc93;\n  stroke-width: 2.6;\n  background: #11191d;\n  border-radius: 50%;\n}\n.workspace .piece .tag:has(.token-summary) {\n  max-width: 240px;\n  width: max-content;\n  white-space: normal;\n  overflow-wrap: anywhere;\n  padding: 5px 9px;\n  background: #0e181b;\n}\n.token-summary, .token-summary span {\n  display: block;\n  margin-top: 3px;\n  color: #f4efdf;\n  font-size: 13px;\n  line-height: 1.35;\n}\n.token-summary span { color: #ffdc93; }\n/* The native picker lists every budget. Its closed face leaves room for the meter. */\n.meter .movement-mode {\n  display: flex;\n  position: relative;\n  align-items: center;\n  min-height: 34px;\n  padding: 4px 9px;\n  box-shadow: inset 0 0 0 1px var(--edge);\n  border-radius: 9px;\n  background: var(--surface, #222e2f);\n}\n.meter .movement-mode span {\n  color: var(--gold);\n  font-size: 14px;\n  line-height: 1.25;\n  font-weight: 600;\n  gap: 5px;\n}\n.movement-mode svg { width: 16px; height: 16px; }\n.movement-mode select {\n  position: absolute;\n  inset: 0;\n  width: 100%;\n  height: 100%;\n  cursor: pointer;\n  opacity: 0;\n  font: inherit;\n  font-size: 16px;\n}\n.movement-mode:focus-within { outline: 2px solid var(--gold); outline-offset: 2px; }\n.movement-mode:has(:disabled) { opacity: .6; }\n.phone .movement-mode { min-height: 48px; padding-inline: 12px; }\n.meter:has(.movement-mode) header { flex-wrap: wrap; gap: 6px; }\n.meter:has(.movement-mode) strong { margin-left: auto; white-space: nowrap; }\n.movement-notes { font-size: 13px; line-height: 1.35; overflow-wrap: anywhere; }\n\n.speed-buttons { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px; }\n.speed-buttons button { min-height: 34px; font-size: 13px; padding: 5px 7px; gap: 6px; }\n.speed-buttons svg { width: 16px; height: 16px; }\n.movement-guide { display: grid; grid-template-columns: minmax(0, 1fr); gap: 9px; }\n.movement-guide input[type=search] { color-scheme: dark; }\n.movement-guide ul {\n  margin: 0;\n  padding: 0 8px 0 0;\n  list-style: none;\n  max-height: clamp(100px, 96dvh - 215px, 480px);\n  overflow: auto;\n  overscroll-behavior: contain;\n}\n.movement-guide li { padding-block: 12px; border-top: 1px solid var(--edge); }\n.movement-guide h3 { font: 600 16px/1.3 system-ui, sans-serif; color: var(--gold); }\n.movement-guide p { color: inherit; margin: 4px 0; font-size: 14px; line-height: 1.45; }\n.movement-guide li small { font-size: 12px; }\n.editor.speed-editor { grid-template-columns: minmax(0, 1fr); gap: 11px; }\n.speed-editor strong { overflow-wrap: anywhere; }\n.speed-editor label { min-width: 0; }\n.speed-editor select {\n  min-width: 0;\n  border: 1px solid #3d4a4b;\n  border-radius: 9px;\n  padding: 6px;\n  min-height: 38px;\n  font: inherit;\n  color: #f4efdf;\n  background: #222e2f;\n}\n.speed-editor .speed-values, .speed-limits, .speed-effects, .speed-footer {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 8px;\n}\n.speed-editor .speed-values { grid-template-columns: repeat(auto-fit, minmax(86px, 1fr)); }\n.speed-values label { font-size: 13px; }\n.speed-values input { padding: 5px 8px; min-height: 36px; }\n.speed-values input:disabled { color: var(--muted); }\n.speed-effects { gap: 3px 8px; }\n.speed-effects label {\n  min-height: 33px;\n  padding: 4px 6px;\n  gap: 6px;\n  border-radius: 6px;\n  color: inherit;\n  cursor: pointer;\n}\n.speed-effects input { margin: 0; }\n.speed-effects label:has(:checked) { color: var(--gold); background: #302d24; }\n.speed-editor output { color: #a0ebd2; }\n@media (max-width: 420px) {\n  .speed-editor .speed-values { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n  .speed-editor .check { font-size: 13px; padding-inline: 0; }\n  .speed-editor select { font-size: 16px; }\n  .speed-footer button { padding-inline: 6px; }\n}\n.initiative-person { display: flex; align-items: center; gap: 12px; min-width: 0; }\n.initiative-person > div { display: grid; min-width: 0; gap: 2px; }\n.initiative-person strong { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }\n.initiative-person small { color: var(--muted); font-weight: 400; }\n.initiative-current strong { color: #fff; }\n.initiative-next strong { color: #ced9d3; }\n.initiative-gm.turn, .initiative-phone.turn { display: grid; gap: 12px; }\n.initiative-gm header, .initiative-phone header { display: flex; justify-content: space-between; gap: 10px; }\n.initiative-gm header > span { display: flex; align-items: center; gap: 8px; }\n.initiative-gm header .plain { margin: 0; min-height: 34px; padding: 4px; font-size: 13px; color: var(--muted); }\n.initiative-gm .initiative-current strong { font-size: 16px; }\n.initiative-gm.turn { gap: 8px; }\n.initiative-gm .initiative-person { gap: 7px; }\n.initiative-gm .initiative-current .avatar { width: 34px; font-size: 19px; }\n.initiative-gm .actions { gap: 5px; }\n.initiative-gm .actions button { padding: 7px 5px; font-size: 13px; gap: 5px; white-space: nowrap; margin: 0; }\n.initiative-gm .actions .plain { width: auto; }\n.initiative-gm .initiative-next small, .initiative-phone .initiative-next small { color: var(--muted); }\n.initiative-gm .initiative-next .avatar { width: 32px; font-size: 18px; margin-inline: 5px; }\n.initiative-gm .initiative-next strong { font-size: 15px; }\n.initiative-editor { display: grid; gap: 14px; }\n.initiative-opportunities { color: inherit; cursor: pointer; padding-bottom: 10px; border-bottom: 1px solid var(--edge); }\n.initiative-opportunities input { flex-shrink: 0; }\n.initiative-opportunities small { display: block; font-size: 12px; }\n.initiative-editor p { margin: 0; font-size: 14px; }\n.end-combat-list { margin-top: 8px; max-height: 42dvh; overflow-y: auto; }\n.end-combat-list label {\n  padding: 8px; border: 1px solid transparent; border-bottom-color: var(--edge);\n  cursor: pointer; color: inherit; overflow-wrap: anywhere;\n}\n.end-combat-list label:hover { background: #222e2f; }\n.end-combat-list label:has(:checked) { background: #3c2b26; border-color: #94583d; border-radius: 9px; }\n.end-combat-list input { flex-shrink: 0; }\n.end-combat-list .avatar { width: 34px; font-size: 20px; }\n.end-combat-list small { display: block; font-size: 12px; }\n.initiative-conflict { display: grid; gap: 10px; padding: 12px; background: #3c2b26; border: 1px solid #94583d; border-radius: 9px; }\n.initiative-queue { list-style: none; padding: 0; margin: 0; max-height: 49dvh; overflow: auto; }\n.initiative-queue li { display: flex; align-items: center; gap: 10px; padding: 9px 2px; border-bottom: 1px solid var(--edge); }\n.initiative-queue .is-current { background: #f0c57c0d; }\n.initiative-queue .is-skipped .avatar { opacity: .6; }\n.initiative-skipped { display: block; color: var(--muted); font-size: 12px; margin-block: 2px 5px; }\n.initiative-position { width: 1.5em; flex-shrink: 0; color: var(--muted); text-align: center; font-variant-numeric: tabular-nums; }\n.initiative-queue .avatar { width: 34px; font-size: 20px; }\n.initiative-queue label { flex: 1; min-width: 0; }\n.initiative-queue label span { overflow-wrap: anywhere; }\n.initiative-queue input { max-width: 110px; min-height: 38px; padding-block: 5px; font-variant-numeric: tabular-nums; }\n.initiative-queue input[aria-invalid=true] { border-color: #ffac98; }\n.initiative-reorder { display: grid; gap: 2px; }\n.initiative-reorder button.icon { min-height: 30px; padding: 4px; }\n.phone .initiative-phone { padding: 0 0 8px; font-weight: 400; gap: 4px; }\n.phone:has(.initiative-phone) .scroller { max-height: clamp(180px, 100dvh - 440px, 432px); }\n.phone .initiative-phone .initiative-pair button { gap: 4px; padding-inline: 4px; font-size: 13px; }\n.initiative-pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; }\n.initiative-phone .initiative-person { gap: 9px; }\n.initiative-phone .avatar { width: 32px; font-size: 18px; }\n.initiative-phone small { font-size: 12px; }\n.initiative-phone strong { font-size: 15px; }\n.initiative-phone header .initiative-your-turn { color: #a0ebd2; }\n.initiative-you-next { color: var(--gold); font-size: 13px; }\n@media (max-height: 780px) and (min-width: 981px) {\n  .panel:has(.initiative-gm) { gap: 9px; padding-block: 12px; }\n  .panel:has(.initiative-gm) .person { padding-block: 7px; }\n  .panel:has(.initiative-gm) .person .avatar { width: 34px; font-size: 18px; }\n}\n@media (max-width: 360px) {\n  .initiative-phone .initiative-pair { gap: 10px; }\n  .initiative-phone .initiative-person { gap: 7px; }\n  .initiative-phone .avatar { width: 27px; }\n  .initiative-queue li { gap: 7px; }\n}\n.enemy-identity {\n  display: flex; align-items: center; gap: .6em;\n  overflow-wrap: anywhere; min-width: 0;\n}\n.enemy-face {\n  width: 2.7em; aspect-ratio: 1; border: .1em solid; border-radius: 50%;\n  display: grid; place-items: center; overflow: hidden;\n  background: #2b2420; font-weight: 700; flex-shrink: 0;\n}\n.enemy-face img { width: 100%; height: 100%; object-fit: cover; }\n.enemy-name { min-width: 0; flex: 1; display: grid; gap: .08em; }\n.enemy-name > span { color: var(--muted); font-variant-numeric: tabular-nums; }\n.enemy-life { font-variant-numeric: tabular-nums; white-space: nowrap; font-weight: 600; }\n.enemy-bar {\n  display: block; width: 4.3em; height: .65em; overflow: hidden;\n  border-radius: 1em; background: #0b1213; box-shadow: 0 0 0 1px #758583;\n}\n.enemy-bar span { display: block; background: #8be6c5; height: 100%; }\n.enemy-facts { overflow-wrap: anywhere; }\n.enemy-facts strong { color: var(--accent-text, var(--gold)); }\n\n/* The sheet mounts this dialog in the map's shadow root. Keep native modal\n   focus and inertness, and let the body scroll independently of the board. */\ndialog.enemy-modal {\n  width: min(calc(100% - 24px), 460px); padding: 0;\n  max-height: 86dvh; overflow: hidden; color: var(--text, #f4efdf);\n  font: 16px/1.45 system-ui, sans-serif; text-align: left;\n  user-select: text; -webkit-user-select: text; cursor: auto;\n}\n.enemy-modal[open] { display: flex; flex-direction: column; }\n.enemy-heading { display: flex; align-items: flex-start; gap: 4px; padding: 12px; border-bottom: 1px solid var(--edge); }\n.enemy-heading .enemy-identity { flex: 1; flex-wrap: wrap; }\n.enemy-heading .enemy-name { flex-basis: calc(100% - 4em); }\n.enemy-heading .enemy-name strong { font: 600 22px/1.2 Georgia, serif; }\n.enemy-heading .icon { width: 48px; height: 48px; flex-shrink: 0; color: inherit; }\n.enemy-heading .enemy-life { padding-left: 3.3em; }\n.enemy-heading .enemy-bar { width: 8em; }\n.enemy-modal .enemy-facts, .enemy-empty {\n  padding: 14px 16px 18px; overflow: auto; overscroll-behavior: contain;\n}\n.enemy-empty { color: var(--muted); }\n.enemy-modal .enemy-facts { display: grid; gap: 12px; }\n.enemy-modal .enemy-facts strong { display: block; font-size: 14px; margin-bottom: 2px; }\n\n/* The overview can put four creatures in a single small square. This list\n   provides a full-size touch target for each without enlarging the map. */\n.phone footer .enemy-list-open { min-width: 48px; min-height: 48px; padding-inline: 7px; gap: 5px; }\n@media (max-width: 560px) {\n  .phone .enemy-list-open span { display: none; }\n}\n@media (max-width: 420px) {\n  .phone footer:has(.enemy-list-open) { gap: 6px; }\n  .phone footer:has(.enemy-list-open) > span { gap: 3px; }\n}\ndialog.enemy-list {\n  padding: 0; width: min(460px, 100% - 24px); max-height: 86dvh;\n  color: var(--text, #f4efdf); font: 16px/1.4 system-ui, sans-serif;\n  overflow: hidden; text-align: left;\n}\n.enemy-list[open] { display: flex; flex-direction: column; }\n.enemy-list header { margin: 0; padding: 8px 12px 8px 16px; }\n.enemy-list .icon { min-width: 48px; min-height: 48px; color: inherit; }\n.enemy-list input {\n  margin: 0 12px 10px; width: auto; min-height: 48px;\n  background: var(--surface, #222e2f); color: inherit; border-color: var(--edge);\n}\n.enemy-list-rows { padding: 4px 12px 14px; overflow-y: auto; overscroll-behavior: contain; }\n.enemy-list-rows button {\n  width: 100%; min-height: 64px; padding: 8px;\n  color: inherit; text-align: left; border: none; border-top: 1px solid var(--edge);\n  background: transparent; border-radius: 0;\n}\n.enemy-list-rows button:hover { background: var(--surface, #253335); }\n.enemy-list-rows button:focus-visible { outline-offset: -2px; }\n.enemy-list-rows button > span:nth-child(2) { display: grid; flex: 1; min-width: 0; overflow-wrap: anywhere; }\n.enemy-list-rows button strong { font-size: 16px; }\n.enemy-list-rows small { font-weight: 400; }\n.preview .move-risk,\n.move-pending div > span,\n.move-decision h3 {\n  display: flex; align-items: center; gap: 6px; color: var(--gold);\n}\n.preview .move-risk { width: 100%; font-weight: 600; }\n.move-risk svg { width: 16px; height: 16px; }\n.phone .preview:has(.move-risk), .move-pending { border-color: #86663b; background: #29251c; }\n.phone .preview:has(.move-risk) > div:first-child {\n  display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between;\n  width: 100%; gap: 4px 8px;\n}\n.phone .preview:has(.move-risk) strong { font-size: 16px; }\n.move-pending {\n  display: grid; gap: 8px; border: 1px solid #86663b; border-radius: 12px; padding: 10px;\n}\n.move-pending div { display: grid; grid-template-columns: 1fr auto; gap: 5px; align-items: center; }\n.move-pending div > span { grid-column: 1 / -1; font-weight: 600; }\n.move-pending strong { font-variant-numeric: tabular-nums; }\n.move-pending small { font-size: 12px; }\n\n.move-decision { display: flex; flex: 1; flex-direction: column; gap: 10px; min-height: 320px; }\n.move-decision p { font-size: 14px; }\n.move-route { display: flex; flex-wrap: wrap; gap: 3px 10px; justify-content: space-between; margin-top: 10px; }\n.move-route span, .move-exits strong { overflow-wrap: anywhere; }\n.move-route strong, .move-exits small { font-variant-numeric: tabular-nums; }\n.move-route strong { color: #a0ebd2; }\n.move-exits { flex: 1; overflow: auto; min-height: 74px; }\n.move-exits label {\n  cursor: pointer; padding: 10px; margin-bottom: 6px; color: inherit;\n  background: #131c1d; border: 1px solid var(--edge); border-radius: 10px;\n}\n.move-exits label:hover { border-color: #778280; }\n.move-exits label:has(:checked) { border-color: var(--gold); background: #302d24; }\n.move-exits label:has(:disabled) { cursor: default; color: var(--muted); }\n.move-exits label > span:nth-child(2) { display: grid; min-width: 0; gap: 2px; }\n.move-exits .avatar { width: 36px; font-size: 18px; }\n.move-exits small { font-size: 13px; }\n.move-exits input { margin-left: auto; flex-shrink: 0; }\n@media (max-width: 1120px) {\n  .workspace .preview .actions { flex-wrap: wrap; gap: 6px; justify-content: flex-end; }\n  .workspace .preview .actions button { font-size: 13px; padding-inline: 7px; gap: 6px; }\n}\n.area-toolbar { display: flex; align-items: center; gap: 2px; }\n.area-toolbar button { padding-inline: 11px; gap: 7px; white-space: nowrap; }\n.area-toolbar:has(.icon) button:first-child { color: #ffd0ad; border-color: #8f6152; }\n.area-toolbar button[aria-pressed=true], .area-shapes button[aria-pressed=true] {\n  background: #393327; color: var(--gold); border-color: var(--gold);\n}\n.area-editor { gap: 14px; }\n.area-editor p, .area-editor small { font-size: 13px; line-height: 1.45; }\n.area-editor .area-private {\n  display: flex; align-items: center; gap: 7px; color: var(--gold); margin-top: -7px;\n}\n.area-private svg { width: 16px; height: 16px; }\n.area-shapes, .area-fields { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 8px; }\n.area-shapes { gap: 4px; }\n.area-shapes button { flex-direction: column; gap: 5px; padding: 9px 0; font-size: 12px; }\n.area-shapes svg { width: 22px; height: 22px; }\n.area-origin { display: grid; grid-template-columns: 1.2fr 1fr 1fr; align-items: end; gap: 8px; }\n.area-origin strong { align-self: center; font-size: 14px; }\n.area-editor label { min-width: 0; font-size: 13px; white-space: nowrap; }\n.area-editor input { min-height: 38px; padding: 6px 9px; }\n.area-editor input[aria-invalid=true] { border-color: #ff957a; }\n.area-count { padding-top: 13px; border-top: 1px solid var(--edge); }\n.area-count b { margin-left: 4px; }\n.area-targets { flex: 1; overflow-y: auto; min-height: 60px; overscroll-behavior: contain; }\n.area-targets > div { display: flex; align-items: center; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--edge); }\n.area-targets span { flex: 1; overflow-wrap: anywhere; }\n.area-targets small:first-child { min-width: 28px; color: #ffc5a7; }\n.area-targets small:last-child { display: flex; align-items: center; gap: 5px; }\n.area-targets svg { width: 15px; height: 15px; }\n.area-editor .actions button { padding-inline: 10px; }\n.area-editor .primary { flex: 1; }\n.area-layer, .area-aim { position: absolute; inset: 0; width: 100%; height: 100%; }\n.area-layer { overflow: hidden; pointer-events: none; }\n.area-cell { fill: #ff693e62; stroke: #ffd5ae9e; stroke-width: .022; }\n.area-aim { z-index: 6; touch-action: none; cursor: crosshair; }\n.area-hit::after {\n  content: ''; position: absolute; top: 4%; left: 4%; width: 20%; aspect-ratio: 1;\n  pointer-events: none; background: #ff7145; border: max(1px, 2.4cqw) solid #fff4e0;\n  box-shadow: 0 0 0 max(1px, 1.92cqw) #371918; transform: rotate(45deg);\n}\n@media (max-height: 800px) {\n  .panel.area-editor { gap: 11px; padding-block: 15px; }\n}\n.scene .fog-open { padding-inline: 10px; min-width: 42px; gap: 7px; }\n.scene .fog-open[aria-pressed=true], .fog-editor button[aria-pressed=true] {\n  background: #393327; color: var(--gold); border-color: var(--gold);\n}\n.fog-layer, .fog-aim { position: absolute; inset: 0; width: 100%; height: 100%; }\n.fog-layer { pointer-events: none; overflow: hidden; }\n/* Shade the GM's tokens too. Public views contain only visible tokens and keep their labels legible. */\n.fog-layer.master { z-index: 5; }\n.fog-aim { z-index: 6; cursor: crosshair; touch-action: none; }\n.fog-editor p, .fog-editor small { font-size: 13px; line-height: 1.45; }\n.fog-editor .fog-note { display: flex; align-items: center; color: var(--gold); gap: 7px; margin-top: -7px; }\n.fog-note svg { width: 16px; height: 16px; }\n.fog-options { display: grid; gap: 12px; }\n.fog-options[inert] { opacity: .6; }\n.fog-row { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 6px; }\n.fog-row button { padding-inline: 5px; gap: 7px; }\n.fog-tools { grid-template-columns: 1fr 1.45fr 1fr; }\n.fog-tools button { flex-direction: column; padding-inline: 2px; gap: 5px; font-size: 12px; }\n.fog-tools svg { width: 22px; height: 22px; }\n.fog-width { display: flex; align-items: center; gap: 6px; }\n.fog-width small { flex: 1; }\n.fog-width button { width: 42px; min-height: 36px; padding: 5px; }\n.fog-editor .fog-count { padding-top: 14px; border-top: 1px solid var(--edge); }\n.fog-editor .fog-warning { color: #ffcc9f; overflow-wrap: anywhere; }\n.fog-editor .actions { margin-top: auto; }\n.fog-editor .primary { flex: 1; }\n@media (max-width: 1440px) {\n  .fog-open span { display: none; }\n}\n@media (max-height: 800px) {\n  .panel.fog-editor { gap: 11px; padding-block: 15px; }\n  .fog-options { gap: 9px; }\n}\n.scene .mark-open { min-width: 42px; padding-inline: 10px; gap: 7px; }\n.scene .mark-open[aria-pressed=true], .mark-kinds button[aria-pressed=true] {\n  background: #393327; color: var(--gold); border-color: var(--gold);\n}\n.mark-editor p, .mark-editor small, .mark-editor label { font-size: 13px; line-height: 1.45; }\n.mark-editor textarea { resize: vertical; }\n.mark-editor input[aria-invalid=true] { border-color: #ffac98; }\n.mark-editor .check { cursor: pointer; gap: 6px; }\n.mark-kinds { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px; }\n.mark-kinds button { font-size: 12px; gap: 5px; flex-direction: column; padding-inline: 0; }\n.mark-kinds svg { width: 22px; height: 22px; }\n.mark-editor .mark-info { display: flex; gap: 8px; color: var(--gold); align-items: center; }\n.mark-list { flex: 1; overflow-y: auto; min-height: 80px; padding: 4px; margin: -4px; }\n.mark-list button { width: 100%; padding: 12px; margin-bottom: 6px; }\n.mark-list span { flex: 1; text-align: left; overflow-wrap: anywhere; }\n.mark-list svg:last-child { color: var(--muted); width: 16px; }\n.mark-editor .mark-submit { margin-top: auto; }\n.mark-editor .primary { flex: 1; }\n\n.map-mark, .mark-aim > span {\n  position: absolute; width: calc(100% / var(--cols)); height: calc(100% / var(--rows));\n  display: grid; place-items: center; container-type: inline-size; pointer-events: none;\n}\n.map-mark { z-index: 1; grid-template: 100% / 100%; color: #89f1d3; }\n.workspace .map-mark { z-index: 5; }\n.map-mark.secret { color: #ffd48e; }\n.map-mark.draft { box-shadow: inset 0 0 0 2px currentColor; background: #eed09222; }\n.map-mark svg {\n  width: 54%; height: 54%; padding: 6%; margin-bottom: 18%; background: #112023;\n  border: 1px solid currentColor; border-radius: 50%; box-shadow: 0 2px 4px #0009;\n}\n.map-mark.secret svg { border-style: dashed; }\n.map-mark.occupied svg { place-self: start end; width: 40%; height: 40%; padding: 3%; }\n.map-mark span {\n  position: absolute; bottom: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;\n  background: #10191ef5; padding: .12em .4em; border-radius: 4px;\n  font: 600 clamp(10px, 22cqw, 24px)/1.2 system-ui, sans-serif; max-width: min(290cqw, 220px);\n}\n.map-mark.occupied span { bottom: 100%; }\n.map-mark.occupied.top-row span { bottom: auto; top: 100%; }\n.board .mark-aim, .board .mark-aim:hover {\n  position: absolute; inset: 0; min-height: 0; padding: 0; border: 0; border-radius: 0;\n  z-index: 6; cursor: crosshair; background: transparent; touch-action: manipulation;\n}\n.mark-aim > span { visibility: hidden; }\n.mark-aim:focus-visible > span {\n  visibility: visible; background: #0c191bd9; box-shadow: inset 0 0 0 2px var(--gold); color: var(--gold);\n}\n@media (max-width: 1440px) {\n  .mark-open span { display: none; }\n}\n@media (max-height: 800px) {\n  .panel.mark-editor { gap: 11px; padding-block: 15px; }\n}\n.tile-layer { position: absolute; inset: 0; overflow: clip; pointer-events: none; }\n.tile-layer img { position: absolute; display: block; }\n/* The arrow approaches the pulse diagonally. Its tip meets the outer ring\n   at radius / sqrt(2) on both axes. Cap the offset at extreme zoom. */\n.signal-anchor {\n  --offset: clamp(5px, 31.82cqw / var(--cols), min(10cqmin, 8vh));\n  --arrow: clamp(23px, 55cqw / var(--cols), 54px);\n  --sx: 1;\n  --sy: 1;\n  position: absolute; width: 0; height: 0;\n}\n.signal-anchor[data-west=true] { --sx: -1; }\n.signal-anchor[data-north=true] { --sy: -1; }\n.signal-anchor .signal-arrow {\n  width: var(--arrow); height: var(--arrow); transform-origin: 0 0;\n  transform: scale(var(--sx), var(--sy)) translate(var(--offset), var(--offset));\n  filter: drop-shadow(0 1px 2px #0009);\n}\n.signal-anchor .signal-label {\n  display: flex; width: max-content; gap: .25em; left: 0; top: 0;\n  margin-block: calc(var(--offset) + var(--arrow) + 3px);\n}\n.signal-anchor[data-west=true] .signal-label { left: auto; right: 0; }\n.signal-anchor[data-north=true] .signal-label { top: auto; bottom: 0; }\n.signal-anchor .signal-label > span { min-width: 0; text-overflow: ellipsis; overflow: hidden; }\n.display .signal-label { font-size: var(--tv-text); }\n.display .signal-anchor { --arrow: clamp(1.35em, 55cqw / var(--cols), 2em); }\n.phone .signal-label { font-size: clamp(14px, 1.8cqw, 18px); }\n.scene .ruler-open { min-width: 42px; padding-inline: 10px; gap: 7px; }\n.ruler-open[aria-pressed=true] { background: #393327; color: var(--gold); border-color: var(--gold); }\n.phone footer .ruler-open { min-width: 48px; min-height: 48px; margin-left: auto; padding-inline: 7px; gap: 5px; }\n@media (max-width: 1440px) { .scene .ruler-open span { display: none; } }\n@media (max-width: 410px) { .phone .ruler-open span { display: none; } }\n.ruler-panel { display: flex; gap: 6px; align-items: center; }\n.ruler-panel [role=status] { display: flex; flex: 1; flex-wrap: wrap; gap: 2px 12px; align-items: baseline; }\n.ruler-panel strong { white-space: nowrap; color: var(--gold); font-variant-numeric: tabular-nums; }\n.ruler-panel button { padding-inline: 10px; gap: 6px; }\n.phone .ruler-panel { display: grid; grid-template-columns: 48px 48px minmax(0, 1fr) 48px; }\n.phone .ruler-panel button { min-height: 48px; padding: 4px; }\n.phone .ruler-panel [role=status] { grid-column: 1 / -1; }\n.phone .ruler-panel small { flex: 1; }\n@media (max-width: 400px) { .phone .ruler-panel .primary svg { display: none; } }\n\n.board { -webkit-touch-callout: none; }\n.workspace .board.measuring .piece { cursor: crosshair; }\n.signal-layer { position: absolute; z-index: 6; inset: 0; overflow: hidden; pointer-events: none; }\n.signal-layer svg { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; stroke-linejoin: round; }\n.signal-layer polyline { vector-effect: non-scaling-stroke; stroke-width: clamp(4px, 14.5cqw / var(--cols), 15px); }\n.signal-layer polyline:last-of-type { stroke-width: clamp(2px, 7.8cqw / var(--cols), 8px); }\n.signal-layer.draft polyline:last-of-type { stroke-dasharray: 10px 4px; }\n.signal-ring, .signal-ring.pulse::after {\n  position: absolute; border: 3px solid; border-radius: 50%;\n  box-shadow: 0 0 0 2px #10191e, inset 0 0 0 1px #10191e, 0 0 12px currentColor;\n}\n.signal-ring { width: max(14px, 90% / var(--cols)); aspect-ratio: 1; transform: translate(-50%, -50%); }\n.signal-ring.pulse::after { content: ''; inset: -3px; animation: signal-pulse 1.1s ease-out infinite; }\n@keyframes signal-pulse { to { transform: scale(2.1); opacity: 0; } }\n@media (prefers-reduced-motion: reduce) { .signal-ring.pulse::after { animation: none; transform: scale(1.4); } }\n.signal-label {\n  position: absolute; margin-block: calc(55cqw / var(--cols)); padding: .18em .55em;\n  color: inherit; background: #10191ef5; border: 1px solid; border-radius: .5em;\n  font: 650 clamp(12px, 1.8cqw, 32px)/1.2 system-ui, sans-serif;\n  white-space: nowrap; text-overflow: ellipsis; overflow: hidden;\n}\n.scene .terrain-open { min-width: 42px; padding-inline: 10px; gap: 7px; }\n.scene .terrain-open[aria-pressed=true], .terrain-editor button[aria-pressed=true] {\n  background: #393327; color: var(--gold); border-color: var(--gold);\n}\n@container (max-width: 1150px) {\n  .terrain-open span { display: none; }\n}\n\n.terrain-editor > * { flex-shrink: 0; }\n.terrain-editor [inert] { opacity: .6; }\n.terrain-editor p, .terrain-editor small, .terrain-editor label { font-size: 13px; line-height: 1.45; }\n.terrain-editor .check { gap: 6px; cursor: pointer; min-height: 30px; }\n.terrain-editor button { padding-inline: 8px; gap: 6px; }\n.terrain-tools, .terrain-row { display: grid; gap: 6px; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); }\n.terrain-tools { grid-auto-flow: row; grid-template-columns: repeat(3, minmax(0, 1fr)); }\n.terrain-tools button { flex-direction: column; font-size: 12px; gap: 4px; padding: 8px 2px; }\n.terrain-tools svg { width: 22px; height: 22px; }\n.terrain-fields, .terrain-rules, .terrain-end { display: grid; gap: 9px; }\n.terrain-editor .actions { justify-content: space-between; gap: 6px; }\n.terrain-editor .actions button:last-child { margin-left: auto; }\n.terrain-editor .actions .primary { flex: 1; }\n.terrain-editor .terrain-pick, .terrain-radius { display: flex; gap: 6px; align-items: center; }\n.terrain-pick small, .terrain-radius small { flex: 1; }\n.terrain-pick small { text-align: center; font-variant-numeric: tabular-nums; }\n.terrain-pick strong { display: block; color: var(--gold); }\n.terrain-radius button { min-width: 42px; }\n.terrain-rules { border-top: 1px solid var(--edge); padding-top: 12px; }\n.terrain-rules select {\n  color-scheme: dark; background: #222e2f; border: 1px solid #3d4a4b; color: #fff;\n  font: 14px system-ui, sans-serif; border-radius: 9px; padding: 8px; min-height: 42px;\n}\n.terrain-end { margin-top: auto; }\n.terrain-end .plain { font-size: 13px; padding-inline: 3px; }\n.terrain-end .actions .plain { color: var(--muted); }\n@media (max-height: 800px) {\n  .panel.terrain-editor { gap: 11px; padding-block: 15px; }\n  .terrain-rules, .terrain-end, .terrain-fields { gap: 6px; }\n  .terrain-tools button { padding-block: 6px; }\n}\n\n.board .terrain-layer, .board .terrain-aim {\n  position: absolute; inset: 0; width: 100%; height: 100%;\n  pointer-events: none; overflow: hidden;\n}\n.terrain-layer.editing { z-index: 6; }\n.board .terrain-aim, .board .terrain-aim:hover {\n  z-index: 7; cursor: crosshair; min-height: 0; margin: 0; padding: 0;\n  border: 0; border-radius: 0; background: transparent; touch-action: none; pointer-events: auto;\n}\n.terrain-aim[aria-disabled=true] { cursor: default; }\n/* Keep lines thin on a dense phone overview. Wide windows have two rails,\n   closed doors have jambs and a solid span, open doors have a dashed span. */\n.terrain-ink { --ink: clamp(.7px, 7cqw / var(--cols), 3.5px); fill: none; }\n.terrain-ink path, .terrain-line, .terrain-glow, .terrain-point { vector-effect: non-scaling-stroke; }\n.terrain-ink .edge { stroke: #13191b; stroke-width: calc(1.8 * var(--ink)); }\n.terrain-ink .stone { stroke: #ffe9cd; stroke-width: var(--ink); }\n.terrain-ink .stone, .terrain-ink .edge:not(.gap) { stroke-linecap: round; }\n.terrain-ink .frame { stroke: #13191b; stroke-width: calc(2.8 * var(--ink)); }\n.terrain-ink .glass { stroke: #8eeaff; stroke-width: calc(2 * var(--ink)); }\n.terrain-ink .pane { stroke: #13313e; stroke-width: calc(.8 * var(--ink)); }\n.terrain-ink .closed { stroke: #ffac51; stroke-width: calc(2 * var(--ink)); }\n.terrain-ink .post { stroke: #ffd188; stroke-width: var(--ink); }\n.terrain-ink .open { stroke: #79ffca; stroke-width: var(--ink); }\n.terrain-ink .gap { stroke-dasharray: calc(1.5 * var(--ink)) calc(1.2 * var(--ink)); }\n.terrain-glow { stroke: #73f5c593; stroke-width: 15px; stroke-linecap: round; }\n.terrain-line, .terrain-point { stroke: #fff5ad; stroke-width: 2px; fill: none; }\n.terrain-line { filter: drop-shadow(0 1px 1px #142421); }\n.terrain-line.extending { stroke-dasharray: 5 4; }\n.terrain-point { fill: #0f2a29; }\n.board .relief-ink {\n  position: absolute; inset: 0; width: 100%; height: 100%;\n  pointer-events: none; overflow: hidden;\n}\n.board .relief-ink.editing { z-index: 5; }\n.relief-seams {\n  fill: none; stroke: #ffad5f; stroke-linecap: round; stroke-linejoin: round;\n  stroke-width: .065;\n}\n.relief-seams [data-edge=cliff] { stroke: #ff8b63; }\n.relief-seams [data-edge=ask] { stroke: #f7b3ff; }\n.relief-seams [data-edge=steep] { stroke: #ffdf6e; }\n.relief-seams :is([data-edge=forward], [data-edge=back], [data-edge=pass], [data-edge=gentle]) { stroke: #85f1c5; }\n.relief-seams [data-edge=stairs] { stroke: #94e7ff; }\n.relief-seams .backing { stroke: #18211c; stroke-width: .135; }\n.relief-seams .hit { stroke: #fff9c2; stroke-width: .28; }\n.route-preview .relief-note { display: block; max-width: 35ch; color: inherit; line-height: 1.3; }\n\n/* Only the GM's editing layer carries survey marks and height plaques.\n   Vector strokes stay fine at high zoom and legible on a dense grid. */\n.board .relief-ink.editing {\n  --rim: clamp(1px, 3.1cqw / var(--cols), 2.4px);\n  --mark: clamp(.9px, 2.7cqw / var(--cols), 2px);\n}\n.relief-ink.editing .zone-rim {\n  fill: none; stroke: #ffcf58; stroke-linecap: square;\n  stroke-width: var(--rim); vector-effect: non-scaling-stroke;\n}\n.relief-ink.editing .zone-rim.low { stroke: #96dcff; }\n.relief-ink.editing .elevation-badge {\n  font-family: Georgia, 'Times New Roman', serif; font-variant-numeric: lining-nums tabular-nums;\n  filter: drop-shadow(0 .025px .03px #0916159c);\n}\n.relief-ink.editing .relief-seams { stroke: #ffdf89; }\n.relief-ink.editing .relief-seams path {\n  vector-effect: non-scaling-stroke; stroke-width: var(--mark);\n}\n.relief-ink.editing .relief-seams .backing {\n  stroke: #23190ec9; stroke-width: calc(2.6 * var(--mark));\n}\n.relief-ink.editing .relief-seams .hit {\n  stroke: #fff3a9; stroke-opacity: .75; stroke-width: calc(5.5 * var(--mark));\n}\n.relief-ink.editing [data-edge=cliff] { stroke: #ffae6f; }\n.relief-ink.editing [data-edge=stairs] { stroke: #b0f1ff; }\n.relief-ink.editing .relief-seams :is([data-edge=stairs], [data-edge=pass], [data-edge=forward], [data-edge=back]) path:not(.backing) {\n  stroke-width: calc(1.45 * var(--mark));\n}\n.board .relief-cursor {\n  position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 6;\n  fill: #ffde7344; stroke: #ffeb94; stroke-width: .04; overflow: hidden;\n  filter: drop-shadow(0 1px 1px #051213b3);\n}\n.board .terrain-aim.relief-aim[data-brush=true] { cursor: none; }\n.relief-cursor .trial-path { fill: none; stroke-width: .055; stroke-linecap: round; stroke-linejoin: round; }\n.relief-cursor .relief-brush { fill: none; stroke: #fffdf3; stroke-linecap: round; }\n.relief-cursor .relief-brush > * { vector-effect: non-scaling-stroke; stroke-width: 1.8px; }\n.relief-cursor .relief-brush circle { filter: drop-shadow(0 0 .016px #081112); }\n.relief-cursor .relief-edge-preview { stroke: #fff0bd; stroke-linecap: round; stroke-dasharray: .10 .07; }\n.relief-cursor .relief-box, .relief-cursor .footprint-rim {\n  vector-effect: non-scaling-stroke; stroke-width: 1.3px; stroke-linecap: square;\n}\n.relief-cursor .relief-footprint, .relief-cursor .relief-box { fill: #ffca4e55; stroke: #ffdf8c; }\n.relief-cursor [data-low=true] { fill: #449bfa66; stroke: #b5e4ff; }\n.relief-cursor [data-erase=true] { fill: #ff807555; stroke: #ffac8d; }\n.relief-tip {\n  display: grid; gap: 2px; padding: 6px 9px; max-width: min(230px, 60%);\n  font-size: 12px; color: #d2ddd9; border-radius: 5px; border: 1px solid #b6a47080;\n  position: absolute; z-index: 6; pointer-events: none; background: #0a1716ed;\n}\n.relief-tip strong { color: #ffdc9d; font-size: 14px; }\n.route-preview .waypoint-add { font-variant-numeric: tabular-nums; }\n.workspace .route-preview .actions { flex-wrap: wrap; gap: 6px; justify-content: flex-end; }\n.workspace .route-preview .actions button { padding-inline: 9px; gap: 6px; }\n.workspace .route-preview > div:first-child { flex-shrink: 0; }\n\n.phone .preview.route-preview { gap: 6px; padding: 8px; }\n.phone .preview.route-preview > div:first-child {\n  display: flex; align-items: baseline; justify-content: space-between;\n  width: 100%; flex-wrap: wrap; gap: 2px 6px; line-height: 1.25;\n}\n.phone .preview.route-preview strong { font-size: 15px; }\n.phone .route-preview small { width: 100%; }\n.phone .route-preview.overrun { background: var(--warn-bg, #29251c); border-color: var(--warn, #86663b); }\n.phone .route-preview.overrun span { color: var(--warn, var(--gold)); }\n.phone .route-preview .actions { width: 100%; gap: 6px; }\n.phone .route-preview .actions button { min-width: 48px; min-height: 48px; padding: 4px; gap: 4px; }\n.phone .route-preview .waypoint-add { flex-direction: column; gap: 1px; line-height: 1.15; font-size: 12px; }\n.phone .route-preview .actions .primary { line-height: 1.2; text-wrap: balance; }\n.phone .route-preview .actions .icon:last-child { margin-left: auto; }\n\n/* The sheet keeps reactions and tab navigation pinned below the board. */\n:host .route-preview { scroll-margin-bottom: calc(116px + env(safe-area-inset-bottom)); }\n\n@media (max-width: 410px) {\n  .phone .route-preview .actions .primary { font-size: 13px; }\n  .phone .route-preview .actions .primary svg { display: none; }\n  .phone .preview.route-preview :is(span, small) { font-size: 13px; }\n}\n\n/* On short phones keep the route and confirmation together with the board. */\n@media (max-height: 700px) {\n  .phone:has(.route-preview) .turn-controls { order: 1; }\n  .phone:has(.route-preview):has(.turn-controls) { gap: 5px; padding-block: 6px; }\n}\n/* The board lives in a shadow root. Values shared with BattleHud.css include\n   the safe areas, so all controls continue to frame the map on rotation. */\n.phone.full-map[data-hud] {\n  display: block;\n  height: 100%;\n  position: relative;\n  --pad-top: calc(var(--hud-top) + 55px);\n  --pad-bottom: var(--hud-bottom);\n  --pad-left: var(--hud-left);\n  --pad-right: var(--hud-right);\n  --combat-preview-margin: 0;\n}\n.phone.full-map[data-hud] .scroller {\n  position: absolute;\n  inset: 0;\n  width: 100%;\n  height: 100%;\n  max-height: none;\n  overflow: auto;\n  scrollbar-width: none;\n  /* The camera and keyboard cursor use these insets when framing a cell. */\n  scroll-padding-top: var(--pad-top);\n  scroll-padding-bottom: calc(var(--pad-bottom) + 64px);\n  overscroll-behavior: contain;\n  border-radius: 0;\n  display: flex;\n  background: radial-gradient(ellipse at 50% 60%, #284044 10%, #0b171d 90%);\n}\n.phone.full-map[data-hud] .scroller:is([data-map-scaled], :has(.enlarged)) {\n  /* Reserve half a viewport for pan and the two-finger gesture anchor. The\n     camera clamps initial focus to the map, never to this extra space. */\n  padding: 49dvh 49vw;\n}\n.phone.full-map[data-hud] .scroller .board {\n  flex: none;\n  max-height: none;\n  margin: auto;\n}\n.phone.full-map[data-hud] .scroller:not([data-map-scaled]) .board.enlarged {\n  width: max(100vw, calc(48px * var(--cols)), min(60px * var(--cols), (100dvh - 22px) * var(--cols) / var(--rows)));\n}\n.phone.full-map[data-hud] .scroller:not([data-map-scaled]):has(.board:not(.enlarged)) {\n  padding: var(--pad-top) var(--pad-right) calc(var(--pad-bottom) + 54px) var(--pad-left);\n}\n.phone.full-map[data-hud] .scroller:not([data-map-scaled]) .board:not(.enlarged) {\n  width: min(100%, (100dvh - var(--pad-top) - var(--pad-bottom) - 54px) * var(--cols) / var(--rows));\n}\n.phone.full-map[data-hud] > :is(.turn, .meter, .preview, .move-pending, .ruler-panel),\n.phone.full-map[data-hud] footer button {\n  position: absolute;\n  visibility: var(--hud-command, visible);\n  background: var(--hud-plate);\n  border: var(--hud-line);\n  border-radius: 11px;\n  color: var(--hud-ink);\n  box-shadow: var(--hud-shadow);\n}\n.phone.full-map[data-hud] > .turn {\n  top: var(--hud-top);\n  left: calc(var(--hud-left) + 105px);\n  right: var(--hud-right);\n  z-index: 1;\n  display: grid;\n  grid-template-columns: auto minmax(0, 1fr);\n  max-width: 535px;\n  align-items: center;\n  min-height: 48px;\n  padding: 0 3px 0 10px;\n  gap: 12px;\n  margin-inline: auto;\n}\n.phone.full-map[data-hud] .initiative-phone header { display: grid; gap: 0; font-size: 13px; }\n.phone.full-map[data-hud] .initiative-phone header .initiative-your-turn { color: #99edbe; }\n.phone.full-map[data-hud] .initiative-phone .initiative-pair { gap: 6px; align-items: center; }\n.phone.full-map[data-hud] .initiative-person { gap: 6px; }\n.phone.full-map[data-hud] .initiative-person strong { color: var(--hud-ink); font-size: 14px; }\n.phone.full-map[data-hud] .initiative-person small, .phone.full-map[data-hud] .initiative-you-next { color: var(--hud-gold); }\n.phone.full-map[data-hud] .initiative-pair button { background: #274c44; color: #e2ffea; border: 1px solid #8dcdac6b; min-height: 46px; }\n.phone.full-map[data-hud] footer {\n  position: absolute;\n  bottom: var(--pad-bottom);\n  right: var(--hud-right);\n  margin: 0;\n  display: flex;\n  gap: 4px;\n}\n.phone.full-map[data-hud] footer button { position: static; color: var(--hud-gold); padding: 0; width: 48px; min-width: 48px; }\n.phone.full-map[data-hud] footer > span, .phone.full-map[data-hud] footer button > span { display: none; }\n.phone.full-map[data-hud] footer button:hover:enabled, .phone.full-map[data-hud] .initiative-pair button:hover:enabled { background: #3a5150; }\n.phone.full-map[data-hud] > .meter { bottom: var(--pad-bottom); left: var(--hud-left); display: grid; gap: 0; margin: 0; padding: 0 6px 3px 0; }\n.phone.full-map[data-hud] > .waiting-meter {\n  color: #d2e6ee; padding: 6px 10px; line-height: 1.3; font-size: 12px;\n}\n.phone.full-map[data-hud] .meter header { gap: 6px; display: flex; align-items: center; }\n.phone.full-map[data-hud] .meter strong { color: #a4ebef; font-size: 13px; white-space: nowrap; }\n.phone.full-map[data-hud] .meter .track { margin-left: 6px; height: 4px; background: #486167; }\n.phone.full-map[data-hud] .meter .track i { background: #8edeeb; }\n.phone.full-map[data-hud] .meter .track .planned { background: var(--hud-gold); }\n.phone.full-map[data-hud] .movement-mode { background: none; box-shadow: none; min-height: 42px; padding: 4px 4px 4px 7px; }\n.phone.full-map[data-hud] .movement-mode span { color: var(--hud-gold); font-size: 13px; }\n.phone.full-map[data-hud] .movement-mode select { min-height: 48px; }\n.phone.full-map[data-hud] .movement-notes { color: var(--hud-ink); max-width: 180px; max-height: 40px; overflow: auto; padding-left: 6px; }\n.phone.full-map[data-hud] > p { display: none; }\n.phone.full-map[data-hud] > :is(.defeated-note, [role=alert], [role=status]) {\n  display: block; position: absolute; left: var(--hud-left); bottom: var(--hud-bottom); max-width: min(46%, 320px);\n  margin: 0; border-radius: 10px; background: var(--surface); padding: 8px;\n}\n.phone.full-map[data-hud] > :is(.preview, .move-pending, .ruler-panel) {\n  bottom: var(--hud-edge);\n  left: var(--hud-left);\n  right: var(--hud-right);\n  max-width: 630px;\n  margin: auto;\n  padding: 5px;\n  color: var(--text);\n  background: var(--surface);\n  max-height: 46dvh;\n  overflow: auto;\n}\n.phone.full-map[data-choosing] > .meter:not(:has(.movement-notes)),\n.phone.full-map[data-choosing] > footer { display: none; }\n.phone.full-map[data-choosing] > .meter { top: var(--pad-top); bottom: auto; left: auto; right: var(--hud-right); }\n\n@media (min-width: 568px) {\n  .phone.full-map[data-hud] .preview.route-preview { display: grid; grid-template-columns: minmax(0, 1fr) minmax(272px, 54%); }\n}\n@media (max-width: 567px) {\n  .phone.full-map[data-hud] > .turn { left: var(--hud-left); gap: 5px; padding-left: 6px; }\n  .phone.full-map[data-hud] .scroller {\n    scroll-padding-top: calc(var(--pad-top) + 48px);\n    scroll-padding-bottom: calc(var(--pad-bottom) + 102px);\n  }\n  .phone.full-map[data-hud] .initiative-person .avatar, .phone.full-map[data-hud] .initiative-pair button svg { display: none; }\n  /* Keep the hero's shape legible beside short names, even when there is\n     no space for portraits or two players share the same name and colour. */\n  .phone.full-map[data-hud] .initiative-person { gap: 4px; }\n  .phone.full-map[data-hud] .initiative-person .avatar:has(.hero-symbol) {\n    display: grid; width: 22px; font-size: 0; box-shadow: none;\n  }\n  .phone.full-map[data-hud] .initiative-person .avatar img { display: none; }\n  .phone.full-map[data-hud] .initiative-person .avatar .hero-symbol {\n    inset: 0; width: 100%; height: 100%; padding: 2px;\n  }\n  .phone.full-map[data-hud] .initiative-pair button, .phone.full-map[data-hud] .initiative-phone header { font-size: 12px; }\n  .phone.full-map[data-hud] > footer { display: grid; grid-template-columns: 48px 48px; }\n  .phone.full-map[data-hud] .scroller:not([data-map-scaled]):has(.board:not(.enlarged)) {\n    padding-block: calc(var(--pad-top) + 48px) calc(var(--pad-bottom) + 102px);\n  }\n  .phone.full-map[data-hud] .scroller:not([data-map-scaled]) .board:not(.enlarged) {\n    width: min(100%, (100dvh - var(--pad-top) - var(--pad-bottom) - 150px) * var(--cols) / var(--rows));\n  }\n}\n.spell-targeting .aim-rays {\n  pointer-events: none;\n  position: absolute;\n  inset: 0;\n  width: 100%;\n  height: 100%;\n}\n.aim-rays line, .aim-rays circle {\n  vector-effect: non-scaling-stroke;\n  stroke-linecap: round;\n  stroke: #0d1c23;\n  fill: #ffd991;\n  stroke-width: 5;\n}\n.aim-rays circle { stroke-width: 1.5; }\n.aim-rays line + line { stroke: #ffda7d; stroke-width: 2.5; }\n.aim-rays [data-distant=true] line + line { stroke: #ffa19b; stroke-dasharray: 5 7; }\n.spell-targeting .piece[data-aim-risk][data-id] { --target-colour: #ff8874; }\n.spell-targeting .piece[data-aim-risk] > .aim-warning-badge {\n  pointer-events: none;\n  position: absolute;\n  bottom: 0;\n  right: 0;\n  z-index: 1;\n  display: grid;\n  place-items: center;\n  width: clamp(12px, 40cqw, 26px);\n  aspect-ratio: 1;\n  border-radius: 50%;\n  font: 900 clamp(10px, 32cqw, 20px)/1 system-ui, sans-serif;\n  background: #7c191c;\n  box-shadow: 0 0 0 1px #fff;\n  color: #fff;\n}\n.phone.spell-targeting .aim-summary { display: flex; justify-content: center; gap: 6px; align-items: center; }\n.phone.spell-targeting .aim-summary p { flex: 1; }\n.phone.spell-targeting p.aim-risk {\n  font-weight: 700;\n  padding: 5px;\n  background: var(--bad-bg);\n  color: var(--bad);\n  border-radius: 8px;\n}\n.spell-targeting .aim-options > summary {\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  cursor: pointer;\n  min-height: 44px;\n  font-size: 14px;\n  color: var(--accent-text);\n  background: var(--surface-2);\n  border-radius: 8px;\n}\n.aim-options > summary::after { content: \"▴\"; margin-inline-start: 8px; }\n.aim-options[open] > summary::after { content: \"▾\"; }\n.aim-options > summary::-webkit-details-marker { display: none; }\n:host(:not([data-immersive])) .aim-options > summary { display: none; }\n/* Frame the live board with two floating rails. No command column and\n   no second scrollable page around the pan/zoom target. */\n:host([data-immersive]) .phone.spell-targeting {\n  position: relative;\n  display: grid;\n  padding: var(--aim-top) var(--aim-right) var(--aim-edge) var(--aim-left);\n  width: 100%; height: 100%;\n  align-content: start;\n  align-items: center;\n  justify-content: end;\n  grid-template-columns: auto auto auto;\n  grid-template-rows: 56px;\n  gap: 4px;\n  --safe-top: calc(var(--aim-top) + var(--aim-title-height) + var(--aim-toolbar) + 5px);\n  --safe-bottom: calc(var(--aim-edge) + var(--aim-bar-height) + 6px);\n}\n:host([data-immersive]) .phone.spell-targeting:has(.aim-summary) { --safe-bottom: calc(var(--aim-edge) + var(--aim-bar-height) + 47px); }\n:host([data-immersive]) .phone.spell-targeting > :is(.modes, footer, .aim-options) { z-index: 1; }\n:host([data-immersive]) .phone.spell-targeting .scroller {\n  position: absolute;\n  inset: 0;\n  width: 100%; height: 100%;\n  max-height: none;\n  display: flex;\n  background: radial-gradient(ellipse at 50% 60%, #284044 10%, #0b171d 90%);\n  overscroll-behavior: contain;\n  scrollbar-width: none;\n  border-radius: 0;\n  scroll-padding: var(--safe-top) var(--aim-right) var(--safe-bottom) var(--aim-left);\n}\n:host([data-immersive]) .phone .scroller:is([data-map-scaled], :has(.enlarged)) { padding: 49dvh 49vw; }\n:host([data-immersive]) .phone .scroller .board { flex: none; max-height: none; margin: auto; }\n:host([data-immersive]) .phone .scroller:not([data-map-scaled]) .board.enlarged {\n  width: max(100vw, calc(48px * var(--cols)), min(60px * var(--cols), (100dvh - 22px) * var(--cols) / var(--rows)));\n}\n:host([data-immersive]) .phone .scroller:not([data-map-scaled]):has(.board:not(.enlarged)) {\n  padding: var(--safe-top) var(--aim-right) var(--safe-bottom) var(--aim-left);\n}\n:host([data-immersive]) .phone .scroller:not([data-map-scaled]) .board:not(.enlarged) {\n  width: min(100%, (100dvh - var(--safe-top) - var(--safe-bottom)) * var(--cols) / var(--rows));\n}\n:host([data-immersive]) .phone.spell-targeting footer {\n  grid-column: 3; grid-row: 1; margin: 0; gap: 4px; justify-content: end;\n}\n:host([data-immersive]) .phone.spell-targeting footer > span,\n:host([data-immersive]) .phone.spell-targeting .aim-hint { display: none; }\n:host([data-immersive]) .phone.spell-targeting .modes { grid-column: 1; grid-row: 1; gap: 4px; }\n:host([data-immersive]) .phone.spell-targeting .aim-options { grid-column: 2; grid-row: 1; }\n:host([data-immersive]) .phone.spell-targeting :is(.modes,footer) button,\n:host([data-immersive]) .phone.spell-targeting .aim-options > summary {\n  padding: 6px; min-height: 46px; min-width: 46px;\n  font-size: 13px; text-align: center; border-radius: 11px;\n  background: var(--aim-plate); border: var(--aim-line); box-shadow: var(--aim-shadow);\n  color: var(--text); line-height: 1.2; max-width: 128px;\n}\n:host([data-immersive]) .phone.spell-targeting :is(.modes,footer) button[aria-pressed=true],\n:host([data-immersive]) .phone.spell-targeting .aim-options[open] > summary {\n  color: #ffdf9c; border-color: #ffc766; background: #473823;\n}\n:host([data-immersive]) .phone.spell-targeting .aim-options[open] { z-index: 4; }\n:host([data-immersive]) .phone.spell-targeting .aim-options[open] > :not(summary) {\n  position: absolute;\n  top: var(--safe-top);\n  right: var(--aim-right);\n  width: min(360px, calc(100vw - var(--aim-left) - var(--aim-right)));\n  padding: 8px; overflow: auto;\n  background: var(--surface); border: var(--aim-line); border-radius: 12px;\n  box-shadow: var(--aim-shadow);\n  max-height: calc(100dvh - var(--safe-top) - var(--safe-bottom));\n}\n:host([data-immersive]) .phone.spell-targeting .aim-summary {\n  position: absolute;\n  left: var(--aim-left); right: var(--aim-right);\n  bottom: calc(var(--aim-edge) + var(--aim-bar-height) + 4px);\n  margin-inline: auto; max-width: min(92%, 860px); width: fit-content;\n  font-size: 13px;\n}\n:host([data-immersive]) .phone.spell-targeting .aim-summary p {\n  flex: 0 1 auto; max-height: 40px; overflow: auto;\n  padding: 4px 8px; margin: 0;\n  background: var(--aim-plate); color: var(--text);\n  border: var(--aim-line); border-radius: 10px;\n  font-size: 13px; line-height: 1.18;\n}\n:host([data-immersive]) .phone.spell-targeting .aim-summary .aim-risk {\n  border-color: #ff8779; color: #ffdcc8; background: #641f26;\n}\n:host([data-immersive]) .phone.spell-targeting .aim-missing {\n  position: absolute; top: var(--safe-top); left: var(--aim-left); right: var(--aim-right);\n  display: flex; max-width: 500px; margin: auto; align-items: center; gap: 6px;\n  background: var(--surface); padding: 6px; border-radius: 10px;\n}\n@media (max-width: 729px) {\n  :host([data-immersive]) .phone.spell-targeting {\n    padding-top: calc(var(--aim-top) + var(--aim-title-height) + 3px);\n    grid-template-rows: 46px;\n  }\n}\n@media (max-width: 450px) {\n  :host([data-immersive]) .phone.spell-targeting {\n    grid-template-columns: minmax(0,1fr) minmax(0,1fr);\n    grid-template-rows: 46px 46px;\n  }\n  :host([data-immersive]) .phone.spell-targeting .modes { display: flex; grid-column: 1 / -1; justify-content: center; }\n  :host([data-immersive]) .phone.spell-targeting .modes button:last-child { flex: 1; max-width: 200px; }\n  :host([data-immersive]) .phone.spell-targeting .aim-options { grid-column: 1; grid-row: 2; }\n  :host([data-immersive]) .phone.spell-targeting footer { grid-column: 2; grid-row: 2; }\n  :host([data-immersive]) .phone.spell-targeting:not(:has(.modes)) { grid-template-rows: 0 46px; --aim-toolbar: 56px; }\n  :host([data-immersive]) .phone.spell-targeting .aim-options > summary { max-width: 128px; }\n}\n@media (orientation: landscape) and (min-width: 530px) and (max-width: 729px) {\n  :host([data-immersive]) .phone.spell-targeting { padding-top: var(--aim-top); grid-template-rows: 56px; }\n  :host([data-immersive]) .phone.spell-targeting:has(.modes) .aim-options > summary { max-width: 76px; }\n  :host([data-immersive]) .phone.spell-targeting:has(.modes) .modes button:nth-child(2) { max-width: 94px; }\n  :host([data-immersive]) .phone.spell-targeting:has(.modes) footer [data-testid=hud-focus] { display: none; }\n  :host([data-immersive]) .phone.spell-targeting .aim-options > summary::after { margin-inline-start: 2px; }\n}\n/* Player-only navigation. Keep the GM's editor, preview and TV untouched. */\n.phone .board .relief-ink:not(.editing) .relief-seams .hit { stroke: #fff3cd; stroke-width: .32; }\n.phone .board .relief-seams :is([data-edge=ledge], [data-edge=cliff]) { stroke: #ffa24d; stroke-width: .085; }\n.phone .board .relief-seams :is([data-edge=ledge], [data-edge=cliff]) .backing { stroke-width: .17; }\n.board .spot.route-target {\n  --route-mark: #5c1876;\n  background: none;\n  border: 0;\n  overflow: visible;\n}\n.board .spot.route-target.denied { --route-mark: #a63129; }\n.board .spot.route-target[data-over-budget] { --route-mark: #924013; }\n.board .spot.route-target > span {\n  display: grid;\n  place-items: center;\n  box-sizing: border-box;\n  width: 70%;\n  aspect-ratio: 1;\n  border-radius: 50%;\n  padding: 0;\n  color: #fff9e9;\n  background: var(--route-mark);\n  border: clamp(1px, 5cqw, 3px) solid #fff9e9;\n  box-shadow: 0 0 0 1px var(--route-mark), 0 2px 6px #0007;\n  font: 700 clamp(8px, 25cqw, 16px)/1 system-ui, sans-serif;\n}\n.board .spot.route-target.denied:not([data-over-budget]) > span { font-size: clamp(11px, 40cqw, 24px); }\n.board .spot.route-target .route-height {\n  position: absolute;\n  top: 88%;\n  left: 75%;\n  display: inline-flex;\n  align-items: center;\n  gap: 4px;\n  padding: 3px 6px;\n  border: 1px solid #fff3d2;\n  border-radius: 6px;\n  box-shadow: 0 2px 5px #19102466;\n  background: #311e39f5;\n  color: #fff8eb;\n  font: 700 clamp(11px, 25cqw, 15px)/1.1 system-ui, sans-serif;\n  white-space: nowrap;\n}\n.route-height svg { width: 1.05em; height: 1.05em; }\n.board .route-target .route-height[data-left] { left: auto; right: 75%; }\n.board .route-target .route-height[data-above] { top: auto; bottom: 88%; }\n\n.phone .preview[data-player-route] {\n  --route-line: var(--border, #657877);\n  --route-muted: var(--text-2, #c4d6cf);\n  --route-focus: var(--accent-text, #ffda93);\n  --route-alert: var(--bad, #ffaf97);\n  box-sizing: border-box;\n  font-variant-numeric: tabular-nums;\n  border-radius: 14px;\n}\n.phone .preview[data-player-route] .route-facts { align-items: center; gap: 4px 8px; }\n.phone .preview[data-player-route] .route-facts > strong { font-weight: 700; }\n.phone .preview[data-player-route] .route-facts > strong:has(.route-full) {\n  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;\n  width: 100%; gap: 3px 6px;\n}\n.phone .preview[data-player-route] .route-full,\n.phone .preview[data-player-route] .route-budget {\n  display: inline-flex; gap: 7px; align-items: center;\n  color: var(--route-muted); white-space: nowrap; font-size: 14px;\n}\n.phone .preview[data-player-route] :is(.route-full, .route-budget)::before {\n  content: ''; width: 25px; height: 8px;\n  background: repeating-linear-gradient(90deg, #924013 0 6px, transparent 6px 10px) center / 23px 4px no-repeat #fff8e7;\n  border-radius: 4px;\n}\n.phone .preview[data-player-route] .route-budget::before {\n  background: radial-gradient(circle at center, #5c1876 2px, transparent 2.5px) left / 6px 8px repeat-x #fff8e7;\n}\n.phone .preview[data-player-route] .route-balance { font-weight: 600; }\n.phone .preview[data-player-route] .relief-note {\n  max-width: none;\n  font-size: 13px;\n  color: inherit;\n  border-top: 1px solid var(--route-line);\n  padding-top: 4px;\n}\n.phone .preview[data-player-route] .move-risk { width: 100%; color: var(--route-alert); }\n.phone .preview[data-player-route] .route-portion {\n  position: relative;\n  justify-content: center;\n  display: flex;\n  gap: 8px;\n  align-items: center;\n  padding: 4px 8px;\n  margin-top: 2px;\n  min-height: 48px;\n  box-sizing: border-box;\n  width: 100%;\n  font-size: 14px;\n  font-weight: 700;\n  border: 1px solid #d2a6f9;\n  border-radius: 9px;\n  background: linear-gradient(#833e9e, #612679);\n  color: #fff;\n  box-shadow: inset 0 1px #ffffff28, 0 2px 5px #1207203b;\n  cursor: pointer;\n}\n.phone .preview[data-player-route] .route-portion svg { flex: none; }\n.phone .preview[data-player-route] .actions .route-portion {\n  margin: 0; flex: 1; min-width: 0; text-align: center; text-wrap: balance;\n}\n.phone .preview[data-player-route] .route-portion:has(:focus-visible) { outline: 2px solid var(--route-focus); }\n.phone .preview[data-player-route] .route-portion:has(:checked) {\n  background: transparent; border-color: var(--route-line); color: var(--route-muted); box-shadow: none;\n}\n.phone .preview[data-player-route] .route-portion:has(:disabled) { opacity: .6; }\n.phone .preview[data-player-route] .route-portion input {\n  position: absolute; inset: 0; width: 100%; height: 100%;\n  margin: 0; padding: 0; opacity: 0; cursor: inherit;\n}\n.phone .preview[data-player-route] .route-rest { color: var(--route-muted); }\n.phone .preview[data-player-route] .actions { min-width: 0; }\n.phone .preview[data-player-route] .actions :is(.icon, .waypoint-add) { flex: none; }\n.phone .preview[data-player-route] .actions .primary { font-weight: 700; }\n:host([data-hud]) .phone > .preview[data-player-route] {\n  --route-line: #8c7d5c80;\n  --route-muted: #e4decf;\n  --route-focus: var(--hud-gold);\n  --route-alert: #ffb09c;\n  background: var(--hud-plate);\n  color: var(--hud-ink);\n  border: var(--hud-line);\n  padding: 8px;\n}\n:host([data-hud]) .phone .preview[data-player-route] .route-facts > strong { color: var(--hud-ink); }\n:host([data-hud]) .phone .preview[data-player-route] .route-budget { color: var(--route-muted); }\n:host([data-hud]) .phone .preview[data-player-route] .route-balance { color: #98ecbc; }\n:host([data-hud]) .phone .preview[data-player-route]:is(.refused, .overrun) .route-balance,\n:host([data-hud]) .phone .preview[data-player-route] .move-risk { color: var(--route-alert); }\n:host([data-hud]) .phone .preview[data-player-route] .actions button {\n  color: var(--hud-ink);\n  border: var(--hud-line);\n  background: #21343c;\n}\n:host([data-hud]) .phone .preview[data-player-route] .actions .primary { background: var(--hud-gold); color: #211b14; }\n@media (min-width: 568px) and (max-height: 540px) {\n  :host([data-hud]) .phone .preview[data-player-route] .route-facts {\n    max-height: calc(46dvh - 18px);\n    gap: 2px 5px;\n    overflow-y: auto;\n  }\n  :host([data-hud]) .phone .preview[data-player-route] .route-facts :is(small, span) { font-size: 13px; }\n}\n@media (max-width: 360px) {\n  .phone .preview[data-player-route] .actions .route-portion { padding: 4px; font-size: 13px; }\n  .phone .preview[data-player-route] .actions .route-portion svg { display: none; }\n}\n/* Keep the existing board palette and inherit the sheet's light/dark controls. */\n:host {\n  display: block;\n  min-width: 0;\n  max-width: 100%;\n  --muted: var(--text-2);\n  --gold: var(--accent-text);\n  --edge: var(--border);\n  --panel: var(--surface-2);\n  color: var(--text);\n  accent-color: var(--accent);\n}\n.phone { width: 100%; padding: 0; gap: 8px; }\n.phone > * { min-width: 0; }\n.phone p { font-size: 14px; overflow-wrap: anywhere; }\n.phone button, .phone input, .phone .preview .icon { background: var(--surface); border-color: var(--border); color: var(--text); }\n.phone button { padding-inline: 8px; overflow-wrap: anywhere; }\n.phone button:hover:enabled { background: var(--surface-2); }\n.phone button[aria-pressed=true] { background: var(--accent-bg); border-color: var(--accent); color: var(--accent-text); }\n.phone button.primary, .phone button.primary:hover { background: var(--accent); border-color: var(--accent); color: var(--surface); }\n.phone .plain { background: transparent; border-color: transparent; color: var(--accent-text); }\n.phone :focus-visible { outline-color: var(--accent); }\n.phone .turn, .phone .turn strong { color: var(--text); }\n.phone .initiative-phone header { justify-content: space-between; }\n.phone .initiative-phone header .initiative-your-turn, .phone .meter strong, .phone .preview span { color: var(--good); }\n.phone .meter { margin: 0; gap: 4px; }\n.phone .track { background: var(--surface-2); }\n.phone .track i { background: var(--good); }\n.phone .track .planned { background: var(--accent); }\n.phone .track .short { background: var(--bad); }\n.phone .preview { padding: 10px; gap: 8px; border-color: var(--border); }\n.phone .preview > div { min-width: 0; }\n.phone .move-pending, .phone .preview:has(.move-risk) { background: var(--warn-bg); border-color: var(--warn); }\n.phone .move-pending div { grid-template-columns: auto; }\n.phone .move-pending div > span, .phone .preview .move-risk { color: var(--warn); }\n.phone .preview.refused { background: var(--bad-bg); border-color: var(--bad); }\n.phone .preview.refused span, .phone .defeated-note, .phone [role=alert] { color: var(--bad); }\n\n/* The sheet itself scrolls vertically. Allow page scrolling at map edges. */\n.phone .scroller, .phone:has(.initiative-phone) .scroller {\n  max-width: 100%;\n  max-height: var(--combat-board-height, min(38dvh, 432px));\n  overscroll-behavior: auto;\n  touch-action: pan-x pan-y;\n  overflow-anchor: none;\n}\n.phone .scroller .board { touch-action: pan-x pan-y; }\n.phone .scroller[data-map-scaled] .board { width: var(--pinch-width); max-height: none; }\n.phone .board { --gold: #f0c57c; color: #f4efdf; }\n/* The temporary camera also works from the overview. Restore the previous\n   zoom simply by dropping its attribute, including after cancellation. */\n:host([data-hud][data-choosing]) .phone > footer { display: none; }\n:host([data-hud]) .phone .scroller[data-battle][data-route-camera]:has(.board) {\n  padding: 49dvh 49vw;\n}\n:host([data-hud]) .phone .scroller[data-battle][data-route-camera] .board {\n  width: var(--route-width);\n}\n.phone .scroller.pan { cursor: grab; }\n.phone .scroller.pan .area-aim { pointer-events: none; }\n.phone footer { margin-block: -6px; gap: 6px; }\n.phone footer button { gap: 4px; padding: 5px; }\n/* Keep the path and its confirmation together on short screens. */\n:host([data-testid=table-map]) .phone:has(.route-preview) > :is(footer, .meter) { order: 1; }\n:host([data-testid=table-map]) .route-preview {\n  scroll-margin-bottom: var(--combat-preview-margin, calc(116px + env(safe-area-inset-bottom)));\n}\n.phone:not(.spell-targeting) { container-type: inline-size; }\n@container (max-width: 450px) {\n  .phone footer :is(.ruler-open, .enemy-list-open) span { display: none; }\n  .phone footer > span { gap: 3px; }\n}\n@media (orientation: landscape) and (max-height: 540px) {\n  @container (min-width: 248px) {\n    .phone .initiative-phone {\n      grid-template-columns: auto minmax(0, 1fr);\n      gap: 10px;\n      padding: 0;\n      min-height: 48px;\n      border-bottom: 0;\n    }\n    .phone .initiative-phone header { display: grid; gap: 0; font-size: 13px; }\n    .phone .initiative-phone .initiative-pair { gap: 6px; }\n    .phone .initiative-phone .initiative-person { gap: 5px; }\n    .phone .initiative-phone .avatar { width: 28px; }\n    .phone .initiative-phone strong { font-size: 14px; }\n  }\n  @container (min-width: 248px) and (max-width: 379px) {\n    .phone .initiative-phone { grid-template-columns: 66px minmax(0, 1fr); gap: 4px; line-height: 1.15; }\n    .phone .initiative-phone header, .phone .initiative-phone strong { font-size: 13px; }\n    .phone .initiative-phone .initiative-you-next { font-size: 11px; }\n    .phone .initiative-phone .avatar, .phone .initiative-phone button svg { display: none; }\n    .phone .initiative-phone .initiative-pair button { width: 100%; padding: 4px; line-height: 1.15; }\n  }\n}\n.modes { display: grid; grid-template-columns: auto 1fr; gap: 6px; }\n.targets {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(min(134px, 100%), 1fr));\n  gap: 6px;\n  max-height: 166px;\n  overflow: auto;\n  padding: 4px;\n}\n.phone .targets button { min-width: 0; padding: 5px 4px; gap: 4px; font-size: 13px; text-align: start; }\n.targets small { display: block; font-size: 12px; color: inherit; font-weight: 400; }\n.targets small strong { color: var(--warn); }\n.targets button svg { width: 16px; }\n.phone.spell-targeting .scroller { max-height: min(42dvh, 432px); }\n.spell-targeting footer > span { gap: 2px; }\n.spell-targeting .phone-location { min-width: 0; }\n.spell-targeting [role=status] .phone-location { color: var(--accent-text); font-weight: 600; }\n.spell-targeting .area-summary { color: var(--text); font-weight: 600; }\n/* The original avatar border and side shape retain the participant's colour\n   and allegiance under the targeting ring. The badge cannot take a tap. */\n.spell-targeting .piece[data-spell-target] { cursor: crosshair; }\n.spell-targeting .piece[data-spell-target=available] .avatar {\n  outline: clamp(1px, 3cqw, 2px) solid #9cfff2;\n  outline-offset: 1px;\n}\n.spell-targeting .piece[data-spell-target=distant] .avatar {\n  outline: clamp(1px, 3cqw, 2px) dashed #e8ded0;\n  outline-offset: 1px;\n}\n.spell-targeting .piece[data-spell-target=selected] { --target-colour: #4fffd7; }\n.spell-targeting .piece.area-hit { --target-colour: #ffb55c; }\n.spell-targeting .piece:is([data-spell-target=selected],.area-hit) .avatar {\n  outline: clamp(2px, 6cqw, 5px) solid var(--target-colour);\n  outline-offset: 1px;\n  box-shadow: 0 0 0 clamp(4px, 10cqw, 8px) #121819;\n}\n.spell-targeting .piece[data-spell-target=selected] > .hero-symbol[data-flip] { left: auto; right: 0; }\n.spell-targeting .piece[data-spell-target=selected]::after,\n.spell-targeting .piece.area-hit[data-span]::after {\n  content: '✓';\n  display: grid;\n  place-items: center;\n  position: absolute;\n  top: 0;\n  left: 0;\n  transform: none;\n  pointer-events: none;\n  background: var(--target-colour);\n  color: #091c1e;\n  width: clamp(10px, 38cqw, 25px);\n  aspect-ratio: 1;\n  font: 900 clamp(8px, 29cqw, 18px)/1 system-ui, sans-serif;\n  border: 0;\n  box-shadow: 0 0 0 1px #091c1e;\n  border-radius: 50%;\n}\n@media (hover: hover) {\n  .spell-targeting .piece[data-spell-target]:hover { z-index: 4; }\n  .spell-targeting .piece[data-spell-target]:hover .tag { display: block; }\n  .spell-targeting .piece[data-spell-target]:hover .avatar { outline-color: white; }\n}\n.aim-controls { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; font-size: 14px; }\n.aim-controls label { flex: 1; min-width: 96px; }\n.aim-controls input { padding: 4px; width: 100%; min-height: 48px; }\n.aim-angle {\n  display: grid;\n  grid-template-columns: 48px minmax(0, 1fr) 48px;\n  gap: 2px 4px;\n  flex: 1 1 180px;\n  min-width: 0;\n  font-variant-numeric: tabular-nums;\n}\n.aim-angle span { grid-column: 1 / -1; text-align: center; }\n.aim-angle input { min-width: 0; margin: 0; }\n.aim-angle button { font-size: 20px; padding-block: 0; }\n@media (orientation: landscape) and (max-height: 540px) {\n  .phone.spell-targeting { gap: 5px; }\n  .phone.spell-targeting .scroller { max-height: min(53dvh, 300px); }\n  .phone.spell-targeting > p { font-size: 13px; }\n}\n" }), /* @__PURE__ */ jsx("section", {
			className: spell ? "phone spell-targeting" : "phone full-map",
			"data-hud": hud || void 0,
			"data-choosing": hud && choosing || void 0,
			"aria-label": spell ? msg("Выбор целей на карте") : msg("Карта и очередь"),
			children
		})] }), root)
	});
}
function MapBoard({ me, hint, immersive, onArrow, focusTarget, focusArea, previewArea, ...board }) {
	const { view, placement } = board;
	const grid = view.grid ?? defaultGrid;
	const hud = !!board.signals;
	const camera = view.initiative && (hud || immersive) ? {
		key: JSON.stringify([
			view.locationId,
			view.art?.id,
			view.map,
			grid.cols,
			grid.rows,
			me.id,
			me.x,
			me.y
		]),
		session: combatFeed(view).session,
		aiming: !!immersive
	} : void 0;
	const { scroller, zoom, toggleZoom, pinching } = useMapZoom(grid.cols, grid.rows, camera);
	const [pan, setPan] = useState(false);
	const title = view.locationName ?? (view.map || view.art ? ru.custom : ru.scene);
	useRouteCamera(scroller, hud && !view.pendingMove ? board.plan?.path?.cells : void 0, span(me), grid.cols, grid.rows, zoom, board.plan?.reason === "range");
	function centreOnHero() {
		if (!zoom) {
			toggleZoom();
			return;
		}
		const frame = scroller.current;
		const piece = frame?.querySelector(".piece[data-id=\"" + CSS.escape(me.id) + "\"]");
		if (!frame || !piece) return;
		const box = piece.getBoundingClientRect();
		const outer = frame.getBoundingClientRect();
		const style = getComputedStyle(frame);
		const top = parseFloat(style.scrollPaddingTop) || 0;
		const bottom = parseFloat(style.scrollPaddingBottom) || 0;
		frame.scrollBy(box.left + box.width / 2 - outer.left - frame.clientWidth / 2, box.top + box.height / 2 - outer.top - (frame.clientHeight + top - bottom) / 2);
	}
	useEffect(() => {
		setPan(false);
	}, [placement?.preview?.kind]);
	const focusId = focusTarget?.id;
	useLayoutEffect(() => {
		const frame = scroller.current;
		if (!zoom || !focusId && !focusArea) return;
		function reveal() {
			if (frame.hasAttribute("data-map-gesture") || frame.querySelector(".area-aim:active")) return;
			const rect = frame.getBoundingClientRect();
			const styles = getComputedStyle(frame);
			const l = rect.left + (parseFloat(styles.scrollPaddingLeft) || 0);
			const r = rect.left + frame.clientWidth - (parseFloat(styles.scrollPaddingRight) || 0);
			const t = rect.top + (parseFloat(styles.scrollPaddingTop) || 0);
			const b = rect.top + frame.clientHeight - (parseFloat(styles.scrollPaddingBottom) || 0);
			const piece = focusId && frame.querySelector(".piece[data-id=\"" + CSS.escape(focusId) + "\"]");
			if (piece) {
				const box = piece.getBoundingClientRect();
				if (box.left >= l && box.right <= r && box.top >= t && box.bottom <= b) return;
				frame.scrollBy((box.left + box.right - l - r) / 2, (box.top + box.bottom - t - b) / 2);
			} else if (focusArea) {
				const map = frame.querySelector(".board").getBoundingClientRect();
				let left = map.left + focusArea.origin.x * map.width / grid.cols;
				let top = map.top + focusArea.origin.y * map.height / grid.rows;
				let right = left, bottom = top;
				for (const hit of frame.querySelectorAll(".piece.area-hit")) {
					const box = hit.getBoundingClientRect();
					left = Math.min(left, box.left);
					top = Math.min(top, box.top);
					right = Math.max(right, box.right);
					bottom = Math.max(bottom, box.bottom);
				}
				if (left >= l && right <= r && top >= t && bottom <= b) return;
				frame.scrollBy((left + right - l - r) / 2, (top + bottom - t - b) / 2);
			}
		}
		reveal();
		const observer = new ResizeObserver(reveal);
		observer.observe(frame);
		return () => observer.disconnect();
	}, [
		zoom,
		focusId,
		focusArea,
		grid.cols,
		grid.rows,
		scroller
	]);
	const touch = useRef(null);
	function endAim(commit) {
		const area = touch.current?.area;
		touch.current = null;
		previewArea?.();
		if (commit && area) placement?.change({
			x: String(area.origin.x),
			y: String(area.origin.y),
			angle: String(area.angle)
		});
	}
	const aim = placement && {
		...placement,
		change(fields) {
			if (pinching.current) return;
			if (!touch.current || !placement.preview) return placement.change(fields);
			const { x, y, angle } = fields;
			const previous = touch.current.area;
			const next = {
				...previous ?? placement.preview,
				...x != null && y != null ? { origin: {
					x: Number(x),
					y: Number(y)
				} } : {},
				...angle != null ? { angle: Number(angle) } : {}
			};
			if (previous) previewArea?.(next);
			touch.current.area = next;
		}
	};
	function navigate(event) {
		if (!onArrow || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
		const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
		const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
		if (!dx && !dy) return;
		event.preventDefault();
		const cell = onArrow(dx, dy);
		if (!zoom) return;
		const scroller = event.currentTarget;
		const map = scroller.querySelector(".board").getBoundingClientRect();
		const frame = scroller.getBoundingClientRect();
		const { cols, rows } = view.grid ?? defaultGrid;
		const delta = placement ? 0 : .5;
		function reveal(p, span, size) {
			return Math.min(0, p - span / 2) + Math.max(0, p + span / 2 - size);
		}
		const style = getComputedStyle(scroller);
		const top = parseFloat(style.scrollPaddingTop) || 0;
		const bottom = parseFloat(style.scrollPaddingBottom) || 0;
		scroller.scrollBy(reveal(map.left - frame.left + (cell.x + delta) * map.width / cols, map.width / cols, scroller.clientWidth), reveal(map.top - frame.top - top + (cell.y + delta) * map.height / rows, map.height / rows, scroller.clientHeight - top - bottom));
	}
	return /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("div", {
		ref: scroller,
		className: "scroller" + (pan && zoom && placement ? " pan" : ""),
		"data-battle": hud || immersive || void 0,
		role: "group",
		tabIndex: 0,
		"aria-label": title + " · " + coord(me) + ". " + hint + msg(" Масштаб меняется двумя пальцами."),
		onKeyDown: navigate,
		onPointerDownCapture: (event) => {
			if (event.pointerType !== "touch") return;
			if (!event.isPrimary || pinching.current) {
				if (touch.current) endAim(false);
				event.stopPropagation();
			} else if (placement && event.target instanceof Element && event.target.closest(".area-aim")) touch.current = { id: event.pointerId };
		},
		onPointerUp: (event) => {
			if (touch.current?.id === event.pointerId) endAim(!pinching.current);
		},
		onPointerCancel: (event) => {
			if (touch.current?.id === event.pointerId) endAim(false);
		},
		onLostPointerCapture: (event) => {
			if (touch.current?.id === event.pointerId) endAim(false);
		},
		children: /* @__PURE__ */ jsx(Board, {
			...board,
			placement: aim,
			zoom
		})
	}), /* @__PURE__ */ jsxs("footer", { children: [
		focusTarget ? /* @__PURE__ */ jsxs("span", {
			role: "status",
			"data-testid": "spell-focus",
			children: [/* @__PURE__ */ jsx("span", {
				className: "phone-location",
				children: focusTarget.name
			}), msg` · ${targetDistance(me, focusTarget, void 0, view.alternating).feet} фт`]
		}) : /* @__PURE__ */ jsxs("span", { children: [
			/* @__PURE__ */ jsx("span", {
				className: "phone-location",
				children: board.selected === me.id ? msg("Вы") : title
			}),
			" · ",
			coord(me)
		] }),
		(hud || immersive) && /* @__PURE__ */ jsx("button", {
			type: "button",
			onClick: centreOnHero,
			"data-testid": "hud-focus",
			"aria-label": msg("К герою"),
			title: msg("К герою"),
			children: /* @__PURE__ */ jsx(LocateFixed, {})
		}),
		board.signals?.controls,
		board.signals && /* @__PURE__ */ jsx(EnemyList, {
			view,
			images: board.images
		}, view.locationId),
		placement && zoom && /* @__PURE__ */ jsx("button", {
			type: "button",
			title: msg("Сдвигать карту, сохраняя область"),
			"aria-pressed": pan,
			onClick: () => setPan(!pan),
			children: msg("Сдвиг")
		}),
		/* @__PURE__ */ jsxs("button", {
			type: "button",
			className: "plain",
			onClick: () => {
				toggleZoom();
				setPan(false);
			},
			"aria-label": zoom ? ru.overview : ru.closer,
			title: zoom ? ru.overview : ru.closer,
			children: [zoom ? /* @__PURE__ */ jsx(Minimize, {}) : /* @__PURE__ */ jsx(Maximize, {}), !hud && !immersive && (zoom ? ru.overview : ru.closer)]
		})
	] })] });
}
function offset(from, dx, dy, view, crossing = false) {
	const { cols, rows } = view.grid ?? defaultGrid;
	const edge = crossing ? 0 : 1;
	return {
		x: Math.max(0, Math.min(cols - edge, from.x + dx)),
		y: Math.max(0, Math.min(rows - edge, from.y + dy))
	};
}
/** Both ways of joining use the same map, camera, turn queue and movement preview.
* A guest without a sheet supplies manual action counters in the bottom dock. */
function PlayerMap({ view, images, disabled, send, me, setChoosing, manualTurn }) {
	const [at, place] = useState();
	const [waypoints, setWaypoints] = useState([]);
	function cancelPlan() {
		place(void 0);
		setWaypoints([]);
	}
	const pending = view.pendingMove;
	const allowed = !me.defeated && (!view.initiative || view.turn === me.id);
	const signals = useSignals(view, send, disabled);
	const canChoose = allowed && !disabled && !pending && !signals.active;
	useEffect(cancelPlan, [
		me.x,
		me.y,
		view.turn,
		me.defeated,
		pending?.request,
		view.art?.id
	]);
	const destination = pending?.at ?? at;
	const showPlan = allowed || !!manualTurn && !me.defeated;
	const plan = useMemo(() => showPlan ? planMove(view.tokens, me, view.turn, destination, false, view.grid, view.fog, {
		ground: view.ground,
		strictness: view.strictness,
		alternating: view.alternating,
		waypoints: pending ? pending.waypoints : waypoints
	}) : void 0, [
		showPlan,
		view.tokens,
		me,
		view.turn,
		destination,
		view.grid,
		view.fog,
		view.ground,
		view.strictness,
		view.alternating,
		pending,
		waypoints
	]);
	const previewing = !!plan && !!at && (!sameCell(at, me) || waypoints.length > 0);
	const choosing = previewing || !!pending || signals.active;
	useLayoutEffect(() => {
		setChoosing(choosing);
		return () => setChoosing(false);
	}, [choosing, setChoosing]);
	function select(cell) {
		place(sameCell(cell, me) && !waypoints.length ? void 0 : cell);
		return cell;
	}
	return /* @__PURE__ */ jsxs(Fragment, { children: [
		view.turn && view.initiative ? /* @__PURE__ */ jsx(PhoneInitiative, {
			view,
			send,
			images,
			disabled: disabled || !!pending
		}) : /* @__PURE__ */ jsxs("div", {
			className: "turn",
			children: [/* @__PURE__ */ jsx(Swords, {}), view.initiative ? msg("Ход мастера") : ru.free]
		}),
		/* @__PURE__ */ jsx(MapBoard, {
			view,
			images,
			me,
			signals: signals.board,
			plan: !allowed || signals.active ? void 0 : plan,
			selected: me.id,
			at: allowed && !signals.active ? destination : void 0,
			target: canChoose ? select : void 0,
			hint: canChoose ? msg("Выберите клетку касанием или стрелками.") : "",
			onArrow: canChoose ? (dx, dy) => select(offset(at ?? me, dx, dy, view)) : void 0
		}),
		!manualTurn && !allowed && !me.defeated && view.initiative && /* @__PURE__ */ jsxs("div", {
			className: "meter waiting-meter",
			children: [/* @__PURE__ */ jsx("span", { children: msg("Скорость") }), /* @__PURE__ */ jsxs("strong", { children: [
				effectiveSpeed(me),
				" ",
				ru.feet
			] })]
		}),
		plan && !signals.active && (manualTurn ? manualTurn(plan) : /* @__PURE__ */ jsx(Meter, {
			actor: me,
			plan,
			view,
			send,
			disabled: disabled || !!pending
		})),
		signals.active ? signals.panel : pending ? /* @__PURE__ */ jsx(PendingMove, {
			actor: me,
			pending,
			send,
			disabled
		}) : me.defeated ? /* @__PURE__ */ jsx("p", {
			className: "defeated-note",
			children: msg("Вы повержены. Мастер может вернуть вас в бой.")
		}) : !plan ? /* @__PURE__ */ jsx("p", { children: ru.waiting }) : previewing ? /* @__PURE__ */ jsx(MovePreview, {
			actor: me,
			view,
			plan,
			at,
			send,
			disabled,
			setWaypoints,
			cancel: cancelPlan
		}) : /* @__PURE__ */ jsxs("p", { children: [
			ru.phoneHint,
			" ",
			plan.mine ? ru.reach : ru.freeHint
		] })
	] });
}
function TableMap(props) {
	const { view, error } = props;
	const me = view.tokens.find((token) => token.id === view.self);
	const [choosing, setChoosing] = useState(false);
	return /* @__PURE__ */ jsxs(MapContainer, {
		hud: true,
		choosing,
		children: [view.paused || !me?.movement ? /* @__PURE__ */ jsx("p", {
			role: "status",
			children: ru.paused
		}) : /* @__PURE__ */ jsx(PlayerMap, {
			...props,
			me,
			setChoosing
		}, view.locationId + ":" + me.id), error && /* @__PURE__ */ jsx("p", {
			role: "alert",
			children: error
		})]
	});
}
var shapeNames = {
	sphere: msg("Сфера"),
	cylinder: msg("Цилиндр"),
	cube: msg("Куб"),
	line: msg("Линия"),
	cone: msg("Конус")
};
/** The spell card owns this draft. No network commands, even while dragging. */
function SpellMap({ view, images, disabled, aoe, range, value, onChange, harmful, single, immersive, spellId, ability }) {
	const { area: template, targets } = value;
	const grid = view.grid ?? defaultGrid;
	const tokens = useMemo(() => visibleSpellTokens(view), [view]);
	const me = tokens.find((token) => token.id === view.self);
	const visible = targets.filter((id) => tokens.some((token) => token.id === id));
	const [draft, setDraft] = useState();
	const preview = template && !disabled ? draft ?? template : template;
	const rule = spellId ? spellRule(spellId) : void 0;
	const cells = useMemo(() => {
		if (!preview || !me) return [];
		if (!rule?.area && !ability) return areaCells(preview, grid);
		if (!canPlace(view, me, preview)) return [];
		return effectCells(view, preview, spellId === "fireball");
	}, [
		preview,
		me,
		view,
		grid,
		rule,
		spellId,
		ability
	]);
	if (view.paused || !me) return /* @__PURE__ */ jsx("p", {
		role: "status",
		children: ru.paused
	});
	const initialWidth = spellId === "gust-of-wind" ? 10 : 5;
	const preset = aoe && area.safeParse({
		kind: aoe.type,
		size: aoe.size,
		width: initialWidth,
		angle: 0,
		origin: {
			x: me.x,
			y: me.y
		}
	}).data;
	const footprint = aoe?.name === msg("квадрат на земле") ? msg("Квадрат на земле") : aoe?.name === msg("круг на земле") ? msg("Круг на земле") : aoe?.name === msg("купол") ? msg("Купол") : void 0;
	const directed = preview && preview.kind !== "sphere" && preview.kind !== "cylinder";
	function aim(fields) {
		if (template && !disabled) onChange({
			targets: [],
			area: {
				...template,
				...fields
			}
		});
	}
	const placement = preview && {
		grid,
		preview,
		cells,
		directed: !!directed,
		change: ({ x, y, angle }) => {
			aim({
				...x != null && y != null ? { origin: {
					x: Number(x),
					y: Number(y)
				} } : {},
				...angle != null ? { angle: Number(angle) } : {}
			});
		}
	};
	const exclude = (ability ? range : rule?.range) === "self" ? me.id : void 0;
	const hits = areaTargets(tokens, cells).filter((t) => t.id !== exclude);
	const selected = tokens.filter((t) => visible.includes(t.id));
	function unavailable(t) {
		if (t.id === me?.id && (single && !spellId && !ability || spellId === "hellish-rebuke")) return true;
		if (rule?.maxTargets && selected.length >= rule.maxTargets) return true;
		const gap = rule?.targetGap;
		if (gap && selected.some((a) => targetDistance(a, t, gap, view.alternating).distant)) return true;
		return distance(t).distant || !clearPath(view, me, t);
	}
	const risk = harmful ? friendlyFire(me, preview ? hits : selected) : [];
	const focusTarget = tokens.find((t) => t.id === visible.at(-1));
	const distance = (t) => targetDistance(me, t, range, view.alternating);
	function toggle(id) {
		if (!disabled) onChange({ targets: targets.includes(id) ? targets.filter((other) => other !== id) : single ? [id] : [...targets, id] });
	}
	function select(cell, id) {
		const matches = tokens.filter((t) => (id === void 0 || t.id === id) && contains(t, cell));
		if (matches.length === 1) toggle(matches[0].id);
	}
	const hint = !template ? msg("Коснитесь фигуры для выбора. Повторное касание снимет выбор.") : msg("Укажите начало на сетке касанием или стрелками.") + (directed ? msg(" Потяните для поворота.") : "");
	return /* @__PURE__ */ jsxs(MapContainer, {
		spell: true,
		immersive,
		children: [
			preset && /* @__PURE__ */ jsxs("div", {
				className: "modes",
				role: "group",
				"aria-label": msg("Выбор целей"),
				children: [/* @__PURE__ */ jsx("button", {
					type: "button",
					disabled,
					"aria-pressed": !template,
					onClick: () => template && onChange({ targets: [] }),
					children: msg("Цели")
				}), /* @__PURE__ */ jsxs("button", {
					type: "button",
					disabled,
					"aria-pressed": !!template,
					onClick: () => !template && onChange({
						targets: [],
						area: preset
					}),
					children: [
						footprint ?? shapeNames[preset.kind],
						" · ",
						preset.size,
						msg(" фт")
					]
				})]
			}),
			/* @__PURE__ */ jsx("p", {
				className: "aim-hint",
				children: aoe && !preset ? msg("Для этой области нет шаблона. Укажите цели вручную.") : hint
			}),
			/* @__PURE__ */ jsx(MapBoard, {
				view,
				immersive,
				spellTokens: tokens,
				images,
				me,
				placement,
				focusTarget,
				focusArea: template,
				previewArea: setDraft,
				aimOverlay: (center) => /* @__PURE__ */ jsx(AimLayer, {
					actor: me,
					targets: selected,
					origin: preview?.origin,
					grid,
					range,
					alternating: view.alternating,
					center
				}),
				aimRisk: new Set(risk.map((t) => t.id)),
				aimExclude: exclude,
				getTargetState: template ? void 0 : (t) => visible.includes(t.id) ? "selected" : unavailable(t) ? "distant" : "available",
				hint,
				target: !disabled && !template ? select : void 0,
				onArrow: !disabled && template ? (dx, dy) => {
					const origin = offset(template.origin, dx, dy, view, true);
					aim({ origin });
					return origin;
				} : void 0
			}),
			(preview || risk.length > 0) && /* @__PURE__ */ jsxs("div", {
				className: "aim-summary",
				children: [risk.length > 0 && /* @__PURE__ */ jsxs("p", {
					className: "aim-risk",
					role: "status",
					"data-testid": "aim-risk",
					children: [msg("Риск для своих · "), risk.map((t) => t.id === me.id ? msg("вы") : t.name).join(", ")]
				}), preview && /* @__PURE__ */ jsx("p", {
					role: "status",
					className: "area-summary",
					"data-testid": "spell-hits",
					children: hits.length ? msg("В области · ") + hits.map((t) => t.name).join(", ") : msg("В области нет видимых фигур")
				})]
			}),
			preview ? /* @__PURE__ */ jsx(Fragment, { children: /* @__PURE__ */ jsxs("details", {
				className: "aim-options",
				open: !immersive,
				children: [immersive && /* @__PURE__ */ jsx("summary", { children: directed ? msg`Угол ${preview.angle}°` : msg("Начало") }), /* @__PURE__ */ jsxs("div", {
					className: "aim-controls",
					children: [
						/* @__PURE__ */ jsxs("span", {
							"aria-live": "polite",
							children: [
								"X ",
								preview.origin.x,
								" · Y ",
								preview.origin.y
							]
						}),
						directed && /* @__PURE__ */ jsxs("div", {
							className: "aim-angle",
							children: [
								/* @__PURE__ */ jsxs("span", { children: [
									msg("Угол "),
									preview.angle,
									"°"
								] }),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									"aria-label": msg("Уменьшить угол на один градус"),
									disabled,
									onClick: () => aim({ angle: (preview.angle + 359) % 360 }),
									children: "−"
								}),
								/* @__PURE__ */ jsx("input", {
									type: "range",
									min: "0",
									max: "359",
									value: preview.angle,
									disabled,
									"aria-label": msg("Угол"),
									"aria-valuetext": preview.angle + "°",
									onChange: (e) => aim({ angle: e.target.valueAsNumber })
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									"aria-label": msg("Увеличить угол на один градус"),
									disabled,
									onClick: () => aim({ angle: (preview.angle + 1) % 360 }),
									children: "+"
								})
							]
						}),
						preview.kind === "line" && /* @__PURE__ */ jsxs("label", { children: [msg("Ширина, фт"), /* @__PURE__ */ jsx("input", {
							type: "number",
							min: "1",
							max: "999",
							required: true,
							defaultValue: preview.width,
							disabled,
							onChange: (e) => {
								if (e.target.validity.valid) aim({ width: e.target.valueAsNumber });
							},
							onBlur: (e) => {
								e.target.value = String(preview.width);
							}
						})] })
					]
				})]
			}) }) : /* @__PURE__ */ jsxs(Fragment, { children: [visible.length !== targets.length && /* @__PURE__ */ jsxs("div", {
				className: "aim-missing",
				children: [/* @__PURE__ */ jsx("p", {
					role: "alert",
					children: msg("Часть выбранных целей больше не видна. Проверьте выбор перед применением.")
				}), /* @__PURE__ */ jsx("button", {
					type: "button",
					disabled,
					onClick: () => onChange({ targets: visible }),
					children: msg("Убрать недоступные цели")
				})]
			}), /* @__PURE__ */ jsxs("details", {
				className: "aim-options",
				open: !immersive,
				children: [immersive && /* @__PURE__ */ jsx("summary", { children: msg("Выбрать из списка") }), /* @__PURE__ */ jsx("div", {
					className: "targets",
					role: "group",
					"aria-label": msg("Видимые участники"),
					children: tokens.map((token) => {
						const { feet, distant } = distance(token);
						const selected = visible.includes(token.id);
						return /* @__PURE__ */ jsxs("button", {
							type: "button",
							"aria-pressed": selected,
							disabled,
							onClick: (event) => {
								toggle(token.id);
								if (immersive) event.currentTarget.closest("details")?.removeAttribute("open");
								if (!selected) event.currentTarget.closest(".spell-targeting")?.querySelector(".scroller")?.scrollIntoView({ block: "nearest" });
							},
							children: [selected && /* @__PURE__ */ jsx(Check, { "aria-hidden": "true" }), /* @__PURE__ */ jsxs("span", { children: [
								token.name,
								" · ",
								coord(token),
								/* @__PURE__ */ jsxs("small", { children: [
									feet,
									" ",
									ru.feet,
									distant && /* @__PURE__ */ jsxs("strong", { children: [" · ", range === "self" ? msg("На себя") : range === "touch" ? msg("Касание") : msg("Вне дальности")] }),
									!clearPath(view, me, token) && /* @__PURE__ */ jsx("strong", { children: msg(" · Преграда") })
								] })
							] })]
						}, token.id);
					})
				})]
			})] })
		]
	});
}
// packages/web/src/table/SpellDistance.tsx
var descriptions = {
	self: msg("От себя"),
	touch: msg("Касание"),
	sight: msg("В пределах видимости"),
	unlimited: msg("Без ограничений"),
	special: msg("Особая дальность")
};
function SpellDistance({ actor, targets, origin, range, alternating, describe }) {
	if (!origin && !targets.length) return null;
	const limit = typeof range === "number" ? range : range === "self" ? 0 : void 0;
	const label = typeof range === "number" ? msg`Дальность ${range} фт` : range && descriptions[range];
	const rows = origin ? [{
		id: "origin",
		name: msg("До начала области"),
		feet: distanceToOrigin(actor, origin, alternating)
	}] : targets.map((t) => ({
		id: t.id,
		name: describe?.(t) ?? t.name,
		feet: distanceToTarget(actor, t, alternating)
	}));
	return /* @__PURE__ */ jsxs("div", {
		className: "spell-distances",
		"data-testid": "spell-distances",
		"aria-live": "polite",
		children: [label && /* @__PURE__ */ jsx("strong", { children: label }), rows.map(({ id, name, feet }) => {
			const warning = limit !== void 0 && feet > limit ? limit ? msg`Дальше на ${feet - limit} фт` : msg("Проверьте точку отсчёта") : range === "touch" && feet > 5 ? msg("Проверьте досягаемость") : void 0;
			return /* @__PURE__ */ jsxs("div", {
				className: "spell-distance",
				children: [
					/* @__PURE__ */ jsx("span", { children: name }),
					" ",
					/* @__PURE__ */ jsxs("b", { children: [feet, msg(" фт")] }),
					warning && /* @__PURE__ */ jsx("small", {
						"data-testid": "distance-warning",
						children: warning
					})
				]
			}, id);
		})]
	});
}
// packages/web/sheet/spellRange.ts
function sheetRange(value) {
	const label = value.trim().toLowerCase().replace(/\s+/gu, " ");
	if (/^на себя(?:$| \()/.test(label)) return "self";
	if (/^касание$/.test(label)) return "touch";
	if (/^(видимость|область видимости|в пределах видимости)$/.test(label)) return "sight";
	if (/^(неограниченная|без ограничений)$/.test(label)) return "unlimited";
	const match = /^(\d+) (фут(?:а|ов)?|фт\.?|мил(?:я|и|ь))$/.exec(label);
	if (!match) return "special";
	const feet = Number(match[1]) * (/^мил/.test(match[2]) ? 5280 : 1);
	return feet > 0 && feet <= 1e7 ? feet : "special";
}
// packages/web/sheet/ability-target.ts
function wireRequest(request) {
	return request.kind === "abilities" ? {
		kind: request.kind,
		cards: request.cards
	} : request;
}
function abilityTarget(view, actor, choice, selection) {
	const { card, spec } = choice;
	const { area, targets } = selection;
	const { range } = spec;
	const visible = visibleSpellTokens(view);
	const selected = visible.filter((token) => targets.includes(token.id));
	const distant = area ? originDistance(actor, area.origin, range, view.alternating).distant : selected.some((target) => targetDistance(actor, target, range, view.alternating).distant);
	const blocked = area ? !canPlace(view, actor, area) : selected.some((target) => !clearPath(view, actor, target));
	return {
		selected,
		aim: visible.some((t) => t.id === actor.id) && !view.paused && (area ? !blocked && !targets.length && area.kind === spec.aoe?.type && area.size === spec.aoe.size : !!targets.length && targets.length <= 128 && targets.length === selected.length) ? {
			label: card.name.trim().slice(0, 120),
			range,
			targets,
			...area ? { area } : {}
		} : void 0,
		blocked,
		distant
	};
}
// packages/web/sheet/AimDialog.tsx
function AimDialog({ title, cost, back, children, collapse, cancel }) {
	const dialog = useRef(null);
	const contact = useRef(null);
	const size = () => window.innerWidth + "x" + window.innerHeight;
	useLayoutEffect(() => {
		const el = dialog.current;
		el.showModal();
		const header = el.querySelector("header");
		const bar = el.querySelector(".aim-aside");
		const measure = () => {
			el.style.setProperty("--aim-title-height", header.offsetHeight + "px");
			el.style.setProperty("--aim-bar-height", bar.getBoundingClientRect().height + "px");
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(header);
		observer.observe(bar);
		return () => {
			observer.disconnect();
			el.close();
		};
	}, []);
	const root = document.fullscreenElement;
	return createPortal(/* @__PURE__ */ jsxs("dialog", {
		ref: dialog,
		"data-testid": "aim-dialog",
		className: "table-aim",
		"aria-label": title,
		onCancel: (e) => {
			e.preventDefault();
			back();
		},
		onKeyDown: (e) => e.stopPropagation(),
		onPointerDownCapture: () => {
			contact.current = size();
		},
		onClickCapture: (e) => {
			if (e.detail && contact.current && contact.current !== size()) {
				e.preventDefault();
				e.stopPropagation();
			}
			contact.current = null;
		},
		children: [/* @__PURE__ */ jsxs("header", { children: [
			/* @__PURE__ */ jsxs("button", {
				type: "button",
				"data-testid": "aim-back",
				onClick: back,
				"aria-label": collapse ? msg("К заклинанию") : msg("Отменить"),
				children: [/* @__PURE__ */ jsx(ArrowLeft, {
					size: 19,
					"aria-hidden": true
				}), /* @__PURE__ */ jsx("span", { children: collapse ? msg("Назад") : msg("Отмена") })]
			}),
			/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("strong", { children: title }), /* @__PURE__ */ jsx("span", { children: cost })] }),
			cancel && /* @__PURE__ */ jsx("button", {
				type: "button",
				"data-testid": "sheet-cast-cancel",
				onClick: cancel,
				"aria-label": msg("Отменить выбор и вернуться на карту"),
				children: /* @__PURE__ */ jsx(X, {
					size: 20,
					"aria-hidden": "true"
				})
			})
		] }), /* @__PURE__ */ jsx("div", {
			className: "aim-grid",
			children
		})]
	}), root && root !== document.documentElement ? root : document.body);
}
function RollOptions({ value, change, attack, disabled }) {
	return /* @__PURE__ */ jsxs("div", {
		className: "aim-roll",
		children: [attack && /* @__PURE__ */ jsxs("select", {
			"aria-label": msg("Бросок атаки"),
			"data-testid": "aim-mode",
			value: value.mode,
			disabled,
			onChange: (e) => change({
				...value,
				mode: e.target.value
			}),
			children: [
				/* @__PURE__ */ jsx("option", {
					value: "normal",
					children: msg("Обычный бросок")
				}),
				/* @__PURE__ */ jsx("option", {
					value: "advantage",
					children: msg("С преимуществом")
				}),
				/* @__PURE__ */ jsx("option", {
					value: "disadvantage",
					children: msg("С помехой")
				})
			]
		}), /* @__PURE__ */ jsxs("button", {
			type: "button",
			className: "aim-privacy",
			disabled,
			"data-testid": "aim-private",
			"aria-pressed": !!value.private,
			"aria-label": value.private ? msg("Мне и мастеру. Показать броски всем") : msg("Видят все. Оставить броски мне и мастеру"),
			title: value.private ? msg("Броски видны только вам и мастеру") : msg("Броски видны всем"),
			onClick: () => change({
				...value,
				private: !value.private
			}),
			children: [value.private ? /* @__PURE__ */ jsx(EyeOff, {
				size: 18,
				"aria-hidden": true
			}) : /* @__PURE__ */ jsx(Eye, {
				size: 18,
				"aria-hidden": true
			}), value.private ? msg("Мне и мастеру") : msg("Видят все")]
		})]
	});
}
function AbilityDialog({ ability, actor, view, images, disabled, close, submit }) {
	const [value, change] = useState({ targets: [] });
	const { card, spec } = ability;
	const { selected, aim, blocked, distant } = abilityTarget(view, actor, ability, value);
	const hint = blocked && value.area ? msg("На пути преграда. Переместите начало области.") : blocked ? msg("На пути преграда. Согласуйте действие с мастером.") : distant ? msg("Вне дальности. Согласуйте действие с мастером.") : spec.range === "special" ? msg("Особую дальность проверяет мастер.") : value.targets.length > 128 ? msg("Выберите не больше 128 целей.") : void 0;
	const price = [
		ECONOMY_RU[card.economy],
		card.cost?.label,
		card.range,
		card.area
	].filter(Boolean).join(" · ");
	return /* @__PURE__ */ jsxs(AimDialog, {
		title: card.name,
		cost: price,
		back: close,
		children: [/* @__PURE__ */ jsx(SpellMap, {
			view,
			images,
			disabled,
			value,
			onChange: change,
			range: spec.range,
			aoe: spec.aoe,
			harmful: spec.harmful,
			ability: true,
			immersive: true
		}), /* @__PURE__ */ jsxs("aside", {
			className: "aim-aside",
			children: [/* @__PURE__ */ jsxs("div", {
				className: "aim-details",
				children: [
					/* @__PURE__ */ jsx("span", {
						"data-testid": "ability-ruling",
						children: msg("Стол спишет стоимость. Эффект определит мастер.")
					}),
					hint && /* @__PURE__ */ jsx("span", {
						className: "aim-warning",
						role: "status",
						children: hint
					}),
					/* @__PURE__ */ jsx(SpellDistance, {
						actor,
						targets: selected,
						origin: value.area?.origin,
						range: spec.range,
						alternating: view.alternating
					})
				]
			}), /* @__PURE__ */ jsx("button", {
				type: "button",
				className: "primary",
				"data-testid": "ability-submit",
				disabled: disabled || !aim,
				onClick: () => {
					if (aim && !disabled) submit(aim);
				},
				children: msg("Применить умение")
			})]
		})]
	});
}
/** A local draft. The manual branch opens the existing dice/rider flow
* only after the server confirms the attack cost. */
function AttackDialog({ attack, offer, actor, view, images, disabled, close, submit }) {
	const [value, change] = useState({ targets: [] });
	const [roll, setRoll] = useState({ mode: "normal" });
	const range = attack.ranged?.long ?? attack.ranged?.normal ?? attack.reach;
	const target = visibleSpellTokens(view).find((t) => t.id === value.targets[0]);
	const dist = target && targetDistance(actor, target, range, view.alternating);
	const long = dist && attack.ranged && dist.feet > attack.ranged.normal;
	const blocked = !!target && !clearPath(view, actor, target);
	const manual = !attack.damageType;
	const unavailable = manual || disabled || !target || target.id === actor.id || dist?.distant || range == null || blocked;
	const warning = manual ? msg("Для этого оружия выберите «Вручную». Последствия определит мастер.") : !target ? value.targets.length ? msg("Цель больше не видна.") : msg("Коснитесь цели на карте.") : target.id === actor.id ? msg("Выберите другое существо.") : blocked ? msg("Между вами и целью преграда.") : range == null ? msg("Дальность определит мастер.") : dist?.distant ? msg("Вне дальности оружия.") : long ? msg("Дальняя дистанция даёт помеху.") : null;
	const bonus = attack.toHit.value;
	const price = (offer?.price ?? msg("Атака")) + " · " + (bonus >= 0 ? "+" : "") + bonus + msg(" к попаданию") + (manual ? "" : " · " + formatDice(attack.damage) + msg(" урона"));
	return /* @__PURE__ */ jsxs(AimDialog, {
		title: attack.name,
		cost: price,
		back: close,
		children: [/* @__PURE__ */ jsx(SpellMap, {
			view,
			images,
			disabled,
			range,
			value,
			onChange: change,
			harmful: true,
			immersive: true,
			single: true
		}), /* @__PURE__ */ jsxs("aside", {
			className: "aim-aside",
			children: [
				/* @__PURE__ */ jsxs("div", {
					className: "aim-details",
					children: [
						target ? /* @__PURE__ */ jsx(SpellDistance, {
							actor,
							targets: [target],
							range,
							alternating: view.alternating
						}) : /* @__PURE__ */ jsx("span", { children: attack.range }),
						warning && /* @__PURE__ */ jsx("span", {
							className: "aim-warning",
							"data-testid": "attack-hint",
							role: "status",
							children: warning
						}),
						actor.raging && attack.melee && /* @__PURE__ */ jsx("span", { children: msg("При попадании в ярости урон определит мастер.") }),
						offer?.offHand && /* @__PURE__ */ jsx("span", { children: msg("Вторая рука учтена в уроне. Отдельный бонусный удар согласуйте с мастером.") })
					]
				}),
				/* @__PURE__ */ jsxs("div", {
					className: "aim-settings",
					children: [!manual && /* @__PURE__ */ jsx(RollOptions, {
						value: roll,
						change: setRoll,
						attack: true,
						disabled
					}), /* @__PURE__ */ jsx("button", {
						type: "button",
						"data-testid": "attack-manual",
						disabled,
						title: msg("Дополнительные эффекты и особые условия после броска вручную"),
						onClick: () => submit(),
						children: msg("Вручную")
					})]
				}),
				/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "primary",
					"data-testid": "attack-submit",
					disabled: unavailable,
					onClick: () => {
						if (target && !unavailable) submit({
							...roll,
							target: target.id
						});
					},
					children: msg("Атаковать")
				})
			]
		})]
	});
}
// packages/web/sheet/Spell.tsx
function cost({ access, result, source, sheet }) {
	const level = result.slot + msg(" ур.");
	if (access.resourceId) return (sheet.resources.find((row) => row.id === access.resourceId)?.unlimited ? msg("Без ограничений") : msg("Особое использование")) + " · " + level;
	if (!result.spell.level) return msg("Заговор · без ячейки");
	switch (source?.kind) {
		case "spellcasting": return msg("Ячейка ") + level;
		case "pact": return msg("Ячейка договора ") + level;
		case "mastery": return msg("Мастерство · без ячейки");
		case "signature": return msg("Фирменное · одно использование без ячейки");
		default: return msg("Выберите источник");
	}
}
function Spell(props) {
	const { view, send, error, disabled, images } = useSession();
	const { c, access, result, source } = props;
	const [sent, setSent] = useState();
	const profile = view?.sheet;
	const me = view?.tokens.find((token) => token.id === view.self && token.kind === "hero");
	const slotRevision = me?.slots?.revision;
	if (!view?.locationId || view.paused || !me || !profile || profile.characterId !== c.id || slotRevision === void 0) return /* @__PURE__ */ jsx("div", {
		className: "warn-box table-spell",
		role: "status",
		children: error || (view?.paused ? ru.paused : msg("Дождитесь подтверждения героя и его ресурсов за столом."))
	});
	if (sent && profile.operation === sent) return /* @__PURE__ */ jsx("div", {
		className: "info-box table-spell",
		role: "status",
		children: msg("Стол подтвердил применение заклинания.")
	});
	const key = JSON.stringify([
		view.locationId,
		view.art?.id,
		view.map,
		view.grid,
		me.id,
		c.id,
		profile.revision,
		slotRevision,
		spellListKey(access),
		source?.id,
		result.slot
	]);
	const submit = (value, ritual, onAck, resolve) => {
		const request = {
			spellId: result.spell.id,
			classId: access.classId,
			resourceId: access.resourceId ?? null,
			source: ritual ? null : source?.id ?? null,
			ritual
		};
		const operation = operationId();
		setSent(operation);
		send({
			type: "cast",
			id: me.id,
			operation,
			revision: profile.revision,
			initiativeRevision: view.initiative?.revision ?? null,
			actionRevision: actionsOf(me).revision,
			slotRevision,
			request,
			targets: value.targets,
			area: value.area,
			label: result.spell.name,
			range: sheetRange(result.spell.range),
			resolve
		}, onAck);
	};
	const unavailable = me.defeated ? msg("Герой повержен.") : incapacitated(me.movement?.conditions) ? ru.incapacitated : view.pendingMove?.id === me.id ? ru.pending : null;
	return /* @__PURE__ */ jsx(Draft, {
		...props,
		view,
		images,
		disabled,
		error,
		unavailable,
		submit
	}, key);
}
function Draft(props) {
	const { view, images, disabled, error, unavailable, result, access, ritual, c, onClose, submit } = props;
	const [value, setValue] = useState({ targets: [] });
	const [expanded, expand] = useState(false);
	const [auto, setAuto] = useState(true);
	const [roll, setRoll] = useState({ mode: "normal" });
	const close = useRef(void 0);
	useLayoutEffect(() => {
		close.current = onClose;
		return () => {
			close.current = void 0;
		};
	}, [onClose]);
	const { spell } = result;
	const { economy } = spellEconomy(spell.cast);
	const combat = !!view.initiative;
	const blocked = combat && economy === "passive" ? msg("Долгое наложение доступно вне боя.") : props.blocked;
	const ritualBlocked = combat ? msg("Завершить ритуал можно вне боя.") : ritual?.blocked;
	const replacing = spell.conc && c.concentration && catalogFor(c).spells[c.concentration];
	const targets = useMemo(() => visibleSpellTokens(view), [view]).filter((token) => value.targets.includes(token.id));
	const actor = view.tokens.find((t) => t.id === view.self);
	const rule = spellRule(spell.id);
	const range = rule?.range ?? sheetRange(spell.range);
	const locked = disabled || !!unavailable || targets.length !== value.targets.length;
	const distant = actor && (value.area ? originDistance(actor, value.area.origin, range, view.alternating).distant : targets.some((t) => targetDistance(actor, t, range, view.alternating).distant));
	const aimed = !!(actor && (value.area || targets.length));
	const obstacle = actor && (value.area ? !canPlace(view, actor, value.area) : targets.some((t) => !clearPath(view, actor, t)));
	const shapeMismatch = rule?.area && (!value.area || rule.area.kind !== value.area.kind || rule.area.size !== value.area.size || rule.area.width && rule.area.width !== value.area.width);
	const gap = rule?.targetGap;
	const issue = distant ? msg("Вне дальности. Измените цель или согласуйте с мастером.") : obstacle ? msg("На пути преграда. Измените цель или начало области.") : spell.id === "hellish-rebuke" && targets.some((t) => t.id === actor?.id) ? msg("Выберите существо, которое нанесло вам урон.") : shapeMismatch ? msg("Выберите форму области на карте.") : !aimed ? msg("Коснитесь цели на карте.") : rule && !rule.area && (targets.length > (rule.maxTargets ?? 1) || value.area) ? spell.id === "magic-missile" ? msg("Для разделения стрел выберите решение мастера.") : msg`Выберите не больше ${rule.maxTargets ?? 1} целей.` : gap && targets.some((a, i) => targets.slice(i + 1).some((b) => targetDistance(a, b, gap, view.alternating).distant)) ? msg`Цели должны находиться в пределах ${gap} фт друг от друга.` : void 0;
	const calculate = !!rule && !result.manual && auto;
	const canSubmit = !locked && !blocked && !(calculate && issue);
	const cast = (asRitual) => {
		if (locked || (asRitual ? !ritual || ritualBlocked : access.ritualOnly || !canSubmit)) return;
		submit(value, asRitual, () => {
			if (!close.current) return;
			close.current();
			window.dispatchEvent(new Event("dnd:close-combat-panel"));
		}, calculate && !asRitual ? roll : void 0);
	};
	const map = /* @__PURE__ */ jsx(SpellMap, {
		view,
		images,
		disabled,
		range,
		spellId: spell.id,
		harmful: rule ? rule.type !== "heal" : !!(result.attack || result.effects?.some((e) => e.kind === "damage")),
		single: !!rule && !rule.area && !rule.maxTargets && spell.id !== "magic-missile",
		value,
		onChange: setValue,
		aoe: rule?.area ? {
			type: rule.area.kind,
			size: rule.area.size
		} : spell.aoe,
		immersive: expanded
	});
	const price = [combat && economy !== "passive" && ECONOMY_RU[economy], cost(props)].filter(Boolean).join(" · ");
	const settings = !access.ritualOnly && !!rule && !result.manual && /* @__PURE__ */ jsxs("div", {
		className: "aim-settings",
		children: [/* @__PURE__ */ jsxs("label", {
			className: "aim-resolve",
			title: msg("Снять отметку, чтобы мастер определил эффект вручную"),
			children: [/* @__PURE__ */ jsx("input", {
				type: "checkbox",
				"aria-label": msg("Авторасчёт"),
				"data-testid": "aim-resolve",
				checked: auto,
				onChange: (e) => setAuto(e.target.checked),
				disabled
			}), auto ? msg("Авто") : msg("Решает мастер")]
		}), calculate && /* @__PURE__ */ jsx(RollOptions, {
			value: roll,
			change: setRoll,
			attack: !!rule.attack || !!result.attack,
			disabled
		})]
	});
	const details = /* @__PURE__ */ jsxs(Fragment, { children: [
		actor && /* @__PURE__ */ jsx(SpellDistance, {
			actor,
			targets,
			origin: value.area?.origin,
			range,
			alternating: view.alternating
		}),
		!access.ritualOnly && /* @__PURE__ */ jsxs(Fragment, { children: [
			issue && (calculate || aimed) && /* @__PURE__ */ jsx("div", {
				className: "aim-warning",
				role: "status",
				children: issue
			}),
			!calculate && /* @__PURE__ */ jsx("div", {
				className: "tip",
				"data-testid": "spell-ruling",
				children: msg("Стол спишет стоимость. Эффект определит мастер.")
			}),
			calculate && rule?.rider && /* @__PURE__ */ jsx("div", {
				className: "tip",
				"data-testid": "spell-rider",
				children: rule.rider
			}),
			calculate && rule?.maxTargets && !issue && /* @__PURE__ */ jsx("div", { children: msg`Выбрано ${targets.length} из ${rule.maxTargets}` })
		] }),
		replacing && /* @__PURE__ */ jsxs("div", {
			className: "warn-box",
			children: [
				msg("Концентрация на «"),
				replacing.name,
				msg("» закончится.")
			]
		}),
		error && /* @__PURE__ */ jsx("div", {
			className: "bad-box",
			role: "alert",
			children: error
		}),
		unavailable && /* @__PURE__ */ jsx("div", {
			className: "warn-box",
			role: "status",
			children: unavailable
		}),
		disabled && !error && /* @__PURE__ */ jsx("div", {
			className: "tip",
			role: "status",
			children: msg("Ждём ответа стола…")
		}),
		!access.ritualOnly && /* @__PURE__ */ jsxs(Fragment, { children: [!expanded && /* @__PURE__ */ jsx("div", {
			className: "info-box",
			"aria-live": "polite",
			children: price
		}), blocked && /* @__PURE__ */ jsx("div", {
			className: "tip",
			role: "status",
			children: blocked
		})] }),
		ritual && (!expanded || !combat) && /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("div", {
			className: "tip",
			children: ritualBlocked || msg`Нажмите после наложения с концентрацией · ${ritual.result.spell.cast} + 10 минут · ${ritual.result.slot} ур.`
		}), /* @__PURE__ */ jsx("button", {
			type: "button",
			"data-testid": "sheet-ritual",
			disabled: locked || !!ritualBlocked,
			onClick: () => cast(true),
			children: msg("Завершить ритуал · без ячейки")
		})] })
	] });
	const confirm = !access.ritualOnly && /* @__PURE__ */ jsx("button", {
		type: "button",
		className: "primary",
		"data-testid": "sheet-cast",
		disabled: !canSubmit,
		onClick: () => cast(false),
		children: disabled ? msg("Ждём…") : calculate ? msg("Применить") : msg("Списать вручную")
	});
	const cancel = /* @__PURE__ */ jsx("button", {
		type: "button",
		className: "ghost",
		"data-testid": "sheet-cast-cancel",
		onClick: onClose,
		children: msg("Отменить выбор")
	});
	if (expanded) return /* @__PURE__ */ jsxs(AimDialog, {
		title: spell.name,
		cost: price,
		back: () => expand(false),
		collapse: true,
		cancel: () => {
			onClose();
			window.dispatchEvent(new Event("dnd:close-combat-panel"));
		},
		children: [map, /* @__PURE__ */ jsxs("aside", {
			className: "aim-aside",
			children: [
				/* @__PURE__ */ jsx("div", {
					className: "aim-details",
					children: details
				}),
				settings,
				confirm
			]
		})]
	});
	return /* @__PURE__ */ jsxs("section", {
		className: "table-spell",
		"aria-label": msg("Применение за столом"),
		children: [/* @__PURE__ */ jsxs("div", {
			className: "table-spell-preview",
			children: [/* @__PURE__ */ jsxs("button", {
				type: "button",
				"data-testid": "aim-expand",
				className: "primary",
				onClick: () => expand(true),
				children: [
					msg("На карту"),
					" · ",
					cost(props)
				]
			}), map]
		}), /* @__PURE__ */ jsxs("div", {
			className: "table-spell-controls",
			children: [
				details,
				settings,
				confirm,
				cancel
			]
		})]
	});
}
// packages/web/sheet/Rolls.tsx
var modes = {
	normal: msg("Обычный бросок"),
	advantage: msg("С преимуществом"),
	disadvantage: msg("С помехой")
};
function physicalInput(formula) {
	const expr = parseDice(formula);
	const d20 = expr.dice.length === 1 && expr.dice[0].n === 1 && expr.dice[0].d === 20;
	const bonus = d20 ? expr.flat : 0;
	return {
		d20,
		bonus,
		min: Math.max(-physicalLimit, minimum(expr)) - bonus,
		max: Math.min(physicalLimit, maximum(expr)) - bonus
	};
}
/** A local attack may have just submitted an action. Wait for that reply before offering the dice. */
function Rolls() {
	const session = useSession();
	const latest = useRef(session);
	const [pending, setPending] = useState();
	const dialog = useRef(null);
	const { view, disabled, busy, error, send, ready } = session;
	useLayoutEffect(() => {
		latest.current = session;
	});
	useLayoutEffect(() => installTableRolls({ request(formula, mode, resolve) {
		if (!latest.current.ready || !latest.current.view?.sheet) throw Error(msg("Дождитесь ответа стола."));
		if (!parseFormula(formula, mode)) throw Error(msg("Стол не поддерживает эту формулу."));
		setPending({
			formula,
			mode,
			resolve,
			locationId: latest.current.view.locationId,
			input: physicalInput(formula)
		});
	} }), []);
	useLayoutEffect(() => {
		if (pending && !dialog.current?.open) dialog.current?.showModal();
	}, [pending]);
	useEffect(() => {
		if (!pending) return;
		if (!ready || pending.locationId !== view?.locationId || !view?.sheet) {
			setPending(void 0);
			useStore.getState().notify({ text: msg("Связь или сцена изменились. Проверьте историю бросков за столом.") });
			return;
		}
		const { receipt } = pending;
		if (!receipt) return;
		const roll = view.rolls?.find((r) => r.id === receipt.id && r.authorId === view.self);
		if (!roll) return;
		setPending(void 0);
		if (roll.visibility !== receipt.visibility || (roll.kind === "physical" ? roll.total !== receipt.total : receipt.total !== void 0)) {
			useStore.getState().notify({ text: msg("Ответ стола не совпадает с броском. Проверьте историю у мастера.") });
			return;
		}
		pending.resolve(roll.kind === "physical" ? {
			kind: "physical",
			total: roll.total,
			natural: receipt.natural
		} : roll);
	}, [
		pending,
		ready,
		view
	]);
	if (!pending) return null;
	const { amount, input: { min, max, bonus, d20 } } = pending;
	const manual = amount !== void 0;
	const value = Number(amount);
	const valid = !manual || /^[+-]?\d+$/.test(amount) && value >= min && value <= max;
	const locked = disabled || !!pending.receipt;
	const target = view?.tokens.find((t) => t.id === pending.targetId);
	const invalid = !!pending.targetId && !target;
	const blocked = locked || invalid || !valid;
	function roll(visibility) {
		if (!pending || blocked) return;
		const { formula, mode } = pending;
		const total = manual ? value + bonus : void 0;
		const natural = manual && d20 ? value : void 0;
		send({
			type: "roll",
			visibility,
			targetId: pending.targetId,
			roll: total === void 0 ? {
				kind: "digital",
				formula,
				mode
			} : {
				kind: "physical",
				total
			}
		}, (id) => {
			if (id) setPending((p) => p === pending ? {
				...p,
				receipt: {
					id,
					visibility,
					total,
					natural
				}
			} : p);
		});
	}
	return /* @__PURE__ */ jsxs("dialog", {
		ref: dialog,
		className: "session-roll",
		"aria-label": msg("Бросок за столом"),
		"data-testid": "sheet-roll",
		onCancel: (event) => {
			if (busy) event.preventDefault();
			else setPending(void 0);
		},
		children: [
			/* @__PURE__ */ jsx("div", { children: modes[pending.mode] }),
			/* @__PURE__ */ jsx("strong", { children: pending.formula.replaceAll("d", msg("к")) }),
			/* @__PURE__ */ jsxs("div", {
				className: "seg roll-method",
				role: "group",
				"aria-label": msg("Способ броска"),
				children: [/* @__PURE__ */ jsx("button", {
					type: "button",
					disabled: locked,
					"aria-pressed": !manual,
					className: manual ? "" : "on",
					onClick: () => setPending({
						...pending,
						amount: void 0
					}),
					children: msg("По формуле")
				}), /* @__PURE__ */ jsx("button", {
					type: "button",
					disabled: locked || min > max,
					"aria-pressed": manual,
					className: manual ? "on" : "",
					"data-testid": "sheet-roll-physical",
					onClick: () => setPending({
						...pending,
						amount: amount ?? ""
					}),
					children: msg("Вручную")
				})]
			}),
			manual && /* @__PURE__ */ jsxs("div", {
				className: "roll-entry",
				children: [
					/* @__PURE__ */ jsx("label", {
						htmlFor: "sheet-roll-input",
						children: !d20 ? msg("Итог с учётом всех бонусов") : pending.mode === "advantage" ? msg("Большее значение к20 без бонусов") : pending.mode === "disadvantage" ? msg("Меньшее значение к20 без бонусов") : msg("Значение к20 без бонусов")
					}),
					/* @__PURE__ */ jsxs("div", {
						className: "row",
						children: [/* @__PURE__ */ jsx("input", {
							id: "sheet-roll-input",
							"data-testid": "sheet-roll-input",
							inputMode: "numeric",
							autoFocus: true,
							disabled: locked,
							autoComplete: "off",
							placeholder: min + "…" + max,
							value: amount,
							"aria-invalid": !!amount && !valid,
							onChange: (event) => setPending({
								...pending,
								amount: event.target.value.replace("−", "-")
							})
						}), min < 0 && /* @__PURE__ */ jsx("button", {
							type: "button",
							disabled: locked,
							"aria-label": msg("Сменить знак результата"),
							onClick: () => setPending({
								...pending,
								amount: amount.startsWith("-") ? amount.slice(1) : "-" + amount.replace(/^\+/, "")
							}),
							children: "±"
						})]
					}),
					valid && d20 && /* @__PURE__ */ jsxs("output", {
						htmlFor: "sheet-roll-input",
						children: [
							msg("Итог "),
							value,
							" ",
							formatMod(bonus),
							" = ",
							value + bonus
						]
					}),
					amount && amount !== "-" && !valid && /* @__PURE__ */ jsxs("small", {
						role: "alert",
						children: [
							msg("Введите целое число от "),
							min,
							msg(" до "),
							max,
							"."
						]
					})
				]
			}),
			view && /* @__PURE__ */ jsxs("details", {
				className: "roll-target",
				children: [/* @__PURE__ */ jsx("summary", {
					"data-testid": "roll-target",
					children: target ? msg("Цель · ") + target.name : msg("Выбрать цель на карте")
				}), /* @__PURE__ */ jsx(SpellMap, {
					view,
					images: session.images,
					disabled: locked,
					value: { targets: pending.targetId ? [pending.targetId] : [] },
					onChange: ({ targets }) => setPending({
						...pending,
						targetId: targets.at(-1)
					})
				})]
			}),
			invalid && /* @__PURE__ */ jsx("p", {
				role: "alert",
				children: msg("Цель скрыта. Измените или снимите выбор.")
			}),
			error && /* @__PURE__ */ jsx("p", {
				role: "alert",
				children: error
			}),
			/* @__PURE__ */ jsx("button", {
				className: "primary",
				"data-testid": "sheet-roll-public",
				disabled: blocked,
				onClick: () => roll("public"),
				children: manual ? msg("Записать для всех") : msg("Бросить для всех")
			}),
			/* @__PURE__ */ jsx("button", {
				"data-testid": "sheet-roll-private",
				disabled: blocked,
				onClick: () => roll("gm"),
				children: msg("Только мне и мастеру")
			}),
			/* @__PURE__ */ jsx("button", {
				className: "ghost",
				disabled: busy,
				onClick: () => setPending(void 0),
				children: msg("Отмена")
			})
		]
	});
}
// packages/web/sheet/Outcome.tsx
var pending = msg("Последствия определит мастер");
function resultText(effect) {
	const parts = [];
	if (effect.critical) parts.push(msg("Критическое попадание"));
	else if (effect.hit != null) parts.push(effect.hit ? msg("Попадание") : msg("Промах"));
	if (effect.saved != null) parts.push(effect.saved ? msg("Спасбросок успешен") : msg("Спасбросок провален"));
	const amount = effect.applied ?? effect.amount;
	if (amount != null && effect.hit !== false) parts.push(effect.healing ? msg`Лечение ${amount}` : msg`Урон ${amount}`);
	if (effect.absorbed) parts.push(msg`Поглощено ${effect.absorbed}`);
	if (effect.pending || !parts.length) parts.push(pending);
	return parts.join(" · ");
}
/** The socket keeps the last few frames, pruned even when React batches
* updates. Remember only a dismissed key, never a name or a stale roster. */
function Outcome({ view }) {
	const [dismissed, setDismissed] = useState();
	const { events, session } = combatFeed(view);
	const last = events.findLast((event) => event.actor === view.self);
	if (!last || view.paused || view.curtain || view.sessionFinished) return null;
	const key = last.id + (last.undone ? "-undo" : "");
	if (dismissed?.session === session && dismissed.key === key) return null;
	const names = new Map(visibleSpellTokens(view).map((token) => [token.id, token.name]));
	if (!names.has(last.actor)) return null;
	const effects = last.results.filter((r) => names.has(r.id));
	if (!effects.length && last.results.length) return null;
	return /* @__PURE__ */ jsxs("div", {
		className: "table-outcome",
		"data-testid": "aim-outcome",
		children: [/* @__PURE__ */ jsxs("div", {
			role: "status",
			children: [/* @__PURE__ */ jsxs("strong", { children: [last.label, last.private && msg(" · Лично")] }), last.undone ? /* @__PURE__ */ jsx("p", { children: msg("Мастер отменил результат") }) : /* @__PURE__ */ jsxs(Fragment, { children: [
				effects.map((r, i) => /* @__PURE__ */ jsxs("p", { children: [
					names.get(r.id),
					" · ",
					resultText(r)
				] }, i)),
				last.pending && /* @__PURE__ */ jsx("p", { children: pending }),
				!last.pending && !effects.length && /* @__PURE__ */ jsx("p", { children: msg("Действие подтверждено") })
			] })]
		}), /* @__PURE__ */ jsx("button", {
			type: "button",
			"aria-label": msg("Закрыть результат"),
			onClick: () => setDismissed({
				session,
				key
			}),
			children: "×"
		})]
	});
}
// packages/web/sheet/Abilities.tsx
/** Acknowledging a write is not the same as seeing its updated counters.
* Wait for the matching private view before opening dice or the next choice. */
function Abilities() {
	const session = useSession();
	const latest = useRef(session);
	const pending = useRef(void 0);
	const [draft, setDraft] = useState();
	useLayoutEffect(() => {
		latest.current = session;
	});
	function act(request, resolve, confirmed) {
		const { view, error, disabled, send } = latest.current;
		const me = view?.tokens.find((t) => t.id === view.self);
		if (disabled || pending.current || !view?.sheet || !me?.slots) throw Error(error || msg("Дождитесь ответа стола."));
		if (view.pendingMove?.id === me.id) throw Error(msg("Сначала завершите перемещение."));
		if (incapacitated(me.movement?.conditions)) throw Error(ru.incapacitated);
		if (!confirmed && (request.kind === "attack" || request.pick)) {
			const c = useStore.getState().chars[view.sheet.characterId];
			if (!c) throw Error(msg("Выберите героя за столом."));
			const sheet = derive(c);
			const base = {
				request,
				resolve,
				location: view.locationId,
				revision: view.sheet.revision,
				turn: view.initiative?.revision
			};
			if (request.kind === "attack") {
				const attack = sheet.attacks.find((a) => a.uid === request.attackId);
				if (!attack) throw Error(msg("Проверьте оружие и обновите героя за столом."));
				setDraft({
					...base,
					attack,
					offer: view.initiative ? attackOffer(c, sheet, attack) : void 0
				});
			} else {
				const card = request.cards.length === 1 && actCards(c, sheet, actsFor(c)).find((k) => k.id === request.cards[0]?.id);
				const spec = card && abilityAim$1(card, sheet);
				if (!card || !spec) throw Error(msg("Проверьте доступность умения и его дальность."));
				setDraft({
					...base,
					ability: {
						card,
						spec
					}
				});
			}
			return;
		}
		const operation = operationId();
		pending.current = {
			operation,
			resolve: (result) => {
				if (confirmed?.aim || confirmed?.abilityAim) window.dispatchEvent(new Event("dnd:close-combat-panel"));
				if (!confirmed?.aim) resolve(result);
			},
			location: view.locationId,
			pool: view.sheet.turnActs?.pool?.left ?? 0
		};
		send({
			type: "act",
			id: me.id,
			operation,
			request: wireRequest(request),
			...confirmed,
			revision: view.sheet.revision,
			initiativeRevision: view.initiative?.revision ?? null,
			slotRevision: me.slots.revision,
			actionRevision: actionsOf(me).revision
		});
	}
	useLayoutEffect(() => installTableActs(act), []);
	const { view, ready, error, busy } = session;
	const actor = view?.tokens.find((t) => t.id === view.self);
	const current = ready && view?.sheet && !view.paused && actor && draft && view.locationId === draft.location && view.sheet.revision === draft.revision && view.initiative?.revision === draft.turn;
	useEffect(() => {
		if (draft && !current) {
			setDraft(void 0);
			useStore.getState().notify({ text: msg("Стол изменился. Выберите действие заново.") });
		}
	}, [draft, current]);
	useEffect(() => {
		const p = pending.current;
		if (!p) return;
		if (!ready || !view?.sheet || p.location !== view.locationId || error && !busy) {
			pending.current = void 0;
			useStore.getState().notify({ text: error || msg("Стол изменился. Проверьте расход ресурсов перед повтором.") });
		} else if (p.operation === view.sheet.operation && !busy) {
			pending.current = void 0;
			const state = view.sheet.turnActs;
			p.resolve(!view.initiative ? {} : p.pool > (state?.pool?.left ?? 0) ? { from: "pool" } : {
				from: "action",
				n: state?.attacks
			});
		}
	}, [
		view,
		ready,
		error,
		busy
	]);
	function confirm(fields) {
		if (!current || !draft) return;
		setDraft(void 0);
		try {
			act(draft.request, draft.resolve, fields);
		} catch (e) {
			useStore.getState().notify({ text: e instanceof Error ? e.message : msg("Действие недоступно.") });
		}
	}
	const dialog = current && view && actor && {
		actor,
		view,
		disabled: session.disabled,
		images: session.images,
		close: () => setDraft(void 0)
	};
	return /* @__PURE__ */ jsxs(Fragment, { children: [ready && view && /* @__PURE__ */ jsx(Outcome, { view }), dialog && draft && ("attack" in draft ? /* @__PURE__ */ jsx(AttackDialog, {
		...dialog,
		attack: draft.attack,
		offer: draft.offer,
		submit: (aim) => confirm({ aim })
	}) : /* @__PURE__ */ jsx(AbilityDialog, {
		...dialog,
		ability: draft.ability,
		submit: (abilityAim) => confirm({ abilityAim })
	}))] });
}
// packages/web/sheet/Session.tsx
var invite = new URLSearchParams(location.search).get("code")?.match(/^\d{4}$/)?.[0] ?? "";
var resumeKey = "sheet.remote.connected.v1";
var addressKey = "sheet.remote.address.v1";
var accessEnded = msg("Место больше недоступно. На этом устройстве управление героем отключено. Если вы сменили телефон, продолжайте игру на новом.");
function savedAddress() {
	try {
		return parseAddress(localStorage.getItem(addressKey) ?? "")?.origin ?? "";
	} catch {
		return "";
	}
}
function remembered() {
	try {
		return localStorage.getItem(resumeKey) ?? "";
	} catch {
		return "";
	}
}
function remember(id) {
	try {
		if (id) localStorage.setItem(resumeKey, id);
		else localStorage.removeItem(resumeKey);
	} catch {}
}
var Context = createContext(null);
var useSession = () => useContext(Context);
function Invitation({ enter, inCombat }) {
	const { bound, view, disabled, enterCombat, focusInitiative, error, leave } = useSession();
	const ended = useRef(null);
	useLayoutEffect(() => {
		if (error === accessEnded) ended.current?.scrollIntoView({ block: "nearest" });
	}, [error]);
	useLayoutEffect(() => {
		enterCombat.current = enter;
		return () => {
			enterCombat.current = null;
		};
	}, [enterCombat, enter]);
	if (error === accessEnded) return /* @__PURE__ */ jsxs("div", {
		className: "session-banner",
		"data-testid": "sheet-access-ended",
		ref: ended,
		children: [/* @__PURE__ */ jsx("span", {
			role: "alert",
			children: error
		}), /* @__PURE__ */ jsx("button", {
			onClick: () => leave(false),
			children: msg("Понятно")
		})]
	});
	if (view?.sessionFinished && !view.sessionResult && !view.sheet) return /* @__PURE__ */ jsx("div", {
		className: "session-banner",
		"data-testid": "game-result-waiting",
		role: "status",
		children: error
	});
	if (inCombat || !bound || !view || disabled) return null;
	if (focusInitiative && view.self) {
		const result = view.initiativeCall?.entries[view.self];
		return /* @__PURE__ */ jsxs("div", {
			className: "session-banner",
			children: [/* @__PURE__ */ jsxs("span", {
				role: "status",
				children: [/* @__PURE__ */ jsx("b", { children: result ? msg("Инициатива принята · ") + result.total : msg("Мастер собирает инициативу") }), /* @__PURE__ */ jsx("small", { children: view.locationName })]
			}), /* @__PURE__ */ jsx("button", {
				className: result ? void 0 : "primary",
				"data-testid": "sheet-score-enter",
				onClick: focusInitiative,
				children: msg("Открыть «Бой»")
			})]
		});
	}
	if (!view.initiative) return null;
	return /* @__PURE__ */ jsxs("div", {
		className: "session-banner",
		children: [/* @__PURE__ */ jsxs("span", {
			role: "status",
			children: [/* @__PURE__ */ jsx("b", { children: msg("Идёт бой") }), /* @__PURE__ */ jsxs("small", { children: [
				view.locationName,
				msg(" · раунд "),
				view.initiative.round
			] })]
		}), /* @__PURE__ */ jsx("button", {
			className: "primary",
			"data-testid": "sheet-enter",
			onClick: enter,
			children: msg("Вернуться в бой")
		})]
	});
}
function Join({ c, sheet, game, replacing }) {
	const { active, connect, ready, busy, error, send, view, leave, pin, waiting, endpoint, unavailable } = useSession();
	const [address, setAddress] = useState(endpoint);
	const target = parseAddress(address)?.origin;
	const [code, setCode] = useState(invite);
	const [nickname$1, setNickname] = useState(() => {
		return c.name.trim().slice(0, 32);
	});
	const [color, setColor] = useState(colors[0]);
	const [submit, setSubmit] = useState();
	const [importError, setImportError] = useState("");
	const notice = useRef(null);
	useEffect(() => {
		if (!error || !active) return;
		if (unavailable) setSubmit(void 0);
		const frame = requestAnimationFrame(() => notice.current?.scrollIntoView({ block: "center" }));
		return () => cancelAnimationFrame(frame);
	}, [
		error,
		unavailable,
		active
	]);
	const derived = useMemo(() => {
		try {
			const profile = heroProfile.safeParse(heroProfile$1(c, sheet, false));
			if (profile.success) return {
				profile: profile.data,
				character: void 0
			};
			return { problem: msg("Проверьте характеристики и ресурсы перед подключением.") };
		} catch (err) {
			return { problem: err.message };
		}
	}, [c, sheet]);
	const { profile } = derived;
	useEffect(() => {
		if (!submit || !ready || !profile || view || busy) return;
		setSubmit(void 0);
		if (submit === "recover") return send({
			type: "recover",
			profile
		});
		send({
			type: "join",
			code,
			name: profile.name,
			speed: profile.speed,
			profile,
			color,
			emblem: classEmblem.safeParse(c.classes[0]?.classId).data,
			source: derived.character ? {
				nickname: nickname$1,
				exportedAt: game?.exportedAt ?? c.updatedAt,
				character: derived.character
			} : void 0,
			portrait: c.portrait && /^data:image\/jpeg;base64,\/9j\//.test(c.portrait) && c.portrait.length <= 16e4 ? c.portrait : null
		});
	}, [
		submit,
		ready,
		profile,
		view,
		busy,
		send,
		color,
		code,
		c.classes,
		c.portrait,
		nickname$1,
		derived.character,
		game?.exportedAt,
		c.updatedAt
	]);
	if (view?.paused) return /* @__PURE__ */ jsxs("div", {
		className: "session-card",
		role: "status",
		children: [
			/* @__PURE__ */ jsx("b", { children: msg("Вы за столом") }),
			/* @__PURE__ */ jsxs("p", { children: [error, msg(" Подключение сохранено.")] }),
			/* @__PURE__ */ jsx("button", {
				onClick: () => leave(false),
				children: msg("Отключиться")
			})
		]
	});
	if (view) return /* @__PURE__ */ jsxs("div", {
		className: "session-card",
		children: [
			/* @__PURE__ */ jsx("b", { children: msg("Это место связано с другим героем") }),
			/* @__PURE__ */ jsx("p", { children: msg("Выберите в списке героя, с которым подключались к этому столу.") }),
			/* @__PURE__ */ jsx("button", {
				onClick: () => leave(false),
				children: msg("Отключиться")
			})
		]
	});
	if (active && waiting) return /* @__PURE__ */ jsx(WaitingForGM, {
		waiting,
		send,
		disabled: busy || !ready
	});
	if (active && pin) return /* @__PURE__ */ jsxs("div", {
		className: "session-card",
		role: "status",
		children: [
			/* @__PURE__ */ jsx("b", { children: msg("Покажите код мастеру") }),
			/* @__PURE__ */ jsx("div", {
				className: "session-pin",
				"data-testid": "sheet-pin",
				children: pin
			}),
			error && /* @__PURE__ */ jsx("p", {
				role: "alert",
				children: msg("Передача не удалась. Сверьте с мастером героя и версию листа.")
			}),
			/* @__PURE__ */ jsxs("p", { children: [
				msg("Мастер выберет «"),
				c.name,
				msg("» и введёт код в течение двух минут. Вы продолжите с того же хода. На прежнем телефоне игра отключится.")
			] }),
			/* @__PURE__ */ jsx("button", {
				disabled: busy,
				onClick: () => {
					if (profile) send({
						type: "recover",
						profile
					});
				},
				children: msg("Получить новый код")
			}),
			/* @__PURE__ */ jsx("button", {
				disabled: busy,
				onClick: () => send({ type: "cancelRecovery" }, () => leave(false)),
				children: msg("Отмена")
			})
		]
	});
	const canJoin = !!profile && code.length === 4 && !busy && !submit && target != null && true;
	function join(action = "join") {
		if (!profile || target == null || busy || submit || action === "join" && !canJoin) return;
		if (game) try {
			installGameFile(game);
		} catch (err) {
			setImportError(err.message);
			return;
		}
		setSubmit(action);
		connect(target);
	}
	return /* @__PURE__ */ jsxs("div", {
		className: "session-card",
		"data-testid": game ? "game-preview" : void 0,
		children: [
			/* @__PURE__ */ jsx("p", { children: msg("Подключитесь к Wi-Fi мастера. Он увидит боевые данные этого героя. Заметки останутся у вас.") }),
			replacing && /* @__PURE__ */ jsx("p", {
				className: "warn-box",
				children: msg("В этом браузере уже есть такой герой. При отправке заявки его игровая копия обновится из файла.")
			}),
			profile && /* @__PURE__ */ jsxs("div", {
				className: "session-profile",
				children: [
					/* @__PURE__ */ jsxs("div", {
						className: "session-name",
						children: [
							/* @__PURE__ */ jsx("strong", { children: profile.name }),
							game && /* @__PURE__ */ jsx("span", { children: msg`Уровень ${profile.level}` }),
							/* @__PURE__ */ jsxs("span", {
								role: "status",
								children: [
									msg("Цвет"),
									" · ",
									ru.colors[colors.indexOf(color)]
								]
							})
						]
					}),
					/* @__PURE__ */ jsxs("span", { children: [
						msg("Хиты"),
						" ",
						profile.hp.current,
						"/",
						profile.hp.max,
						profile.hp.temp > 0 ? " +" + profile.hp.temp : ""
					] }),
					/* @__PURE__ */ jsxs("span", { children: [msg("КД "), profile.ac] }),
					/* @__PURE__ */ jsxs("span", { children: [
						msg("Инициатива "),
						profile.initiative >= 0 ? "+" : "",
						profile.initiative
					] }),
					/* @__PURE__ */ jsxs("span", { children: [profile.speed, msg(" фт")] }),
					profile.money && /* @__PURE__ */ jsx("span", { children: msg`Золото ${profile.money.gp} зм · Опыт ${profile.xp}` })
				]
			}),
			/* @__PURE__ */ jsx("div", {
				className: "session-colors",
				role: "group",
				"aria-label": msg("Цвет миниатюры"),
				children: colors.map((value, i) => /* @__PURE__ */ jsx("button", {
					type: "button",
					"aria-label": msg("Цвет ") + (i + 1),
					title: ru.colors[i],
					"aria-pressed": color === value,
					onClick: () => setColor(value),
					children: /* @__PURE__ */ jsx("span", {
						"aria-hidden": "true",
						style: { background: value },
						children: color === value ? "✓" : ""
					})
				}, value))
			}),
			false,
			/* @__PURE__ */ jsx(TableAddress, {
				address,
				setAddress,
				setCode,
				disabled: active && !unavailable || busy || !!submit
			}),
			/* @__PURE__ */ jsxs("label", { children: [msg("Код с экрана стола"), /* @__PURE__ */ jsx("input", {
				type: "text",
				inputMode: "numeric",
				enterKeyHint: "go",
				"data-testid": "sheet-code",
				autoComplete: "off",
				maxLength: 4,
				value: code,
				onKeyDown: (event) => {
					if (event.key === "Enter" && !event.repeat && !event.nativeEvent.isComposing) join();
				},
				placeholder: "0000",
				onChange: (event) => setCode(event.target.value.replace(/\D/g, ""))
			})] }),
			(derived.problem || importError || error) && /* @__PURE__ */ jsx("p", {
				ref: notice,
				role: "alert",
				children: derived.problem || importError || error
			}),
			/* @__PURE__ */ jsx("button", {
				className: "primary",
				"data-testid": "sheet-join",
				disabled: !canJoin,
				onClick: () => join(),
				children: submit ? msg("Подключаемся…") : unavailable ? msg("Повторить подключение") : game ? msg("Отправить заявку") : msg("Подключиться")
			}),
			/* @__PURE__ */ jsx("button", {
				"data-testid": "sheet-recover",
				disabled: !profile || busy || !!submit || target == null,
				onClick: () => join("recover"),
				children: msg("Продолжить с другого телефона")
			}),
			active && /* @__PURE__ */ jsx("button", {
				"data-testid": "sheet-cancel",
				disabled: busy,
				onClick: () => {
					setSubmit(void 0);
					leave(false);
				},
				children: ready ? msg("Изменить адрес") : msg("Отмена")
			})
		]
	});
}
function resourceSummary(c) {
	const used = c.slotsUsed.reduce((n, count) => n + count, c.pactUsed);
	const details = immobilizingConditions.filter(([key]) => c.conditions.includes(key)).map(([, label]) => label);
	return [
		msg`Хиты ${c.hp.current}${c.hp.temp ? " +" + c.hp.temp : ""} · потрачено ячеек ${used}`,
		c.inspiration && msg("Вдохновение"),
		c.conditions.includes("prone") && msg("Лёжа"),
		...details,
		c.concentration && msg("Концентрация"),
		c.toggles.rage && msg("Ярость")
	].filter(Boolean).join(" · ");
}
function SessionDialog({ close, showMap, c, sheet }) {
	const { view, bound, error, leave, busy, waiting, pin, canSave } = useSession();
	const dialog = useRef(null);
	useLayoutEffect(() => {
		const box = dialog.current;
		box.showModal();
		return () => box.close();
	}, []);
	const [confirm, setConfirm] = useState(false);
	const disconnect = useRef(null);
	function cancelExit() {
		setConfirm(false);
		disconnect.current?.focus();
	}
	const storageError = useStore((s) => s.storageError);
	return /* @__PURE__ */ jsxs("dialog", {
		className: "sheet-session-dialog",
		ref: dialog,
		"aria-labelledby": "sheet-session-title",
		"data-testid": "sheet-session",
		onCancel: (e) => {
			if (e.target !== e.currentTarget) return;
			e.preventDefault();
			if (confirm) cancelExit();
			else close();
		},
		children: [/* @__PURE__ */ jsxs("div", {
			className: "session-heading",
			children: [/* @__PURE__ */ jsx("h2", {
				id: "sheet-session-title",
				children: bound ? msg("За столом") : waiting || pin || view ? msg("Игровой стол") : msg("Подключиться к столу")
			}), /* @__PURE__ */ jsx("button", {
				className: "ghost",
				"data-testid": "sheet-close-session",
				"aria-label": msg("Закрыть"),
				onClick: close,
				children: "✕"
			})]
		}), !bound ? /* @__PURE__ */ jsx(Join, {
			c,
			sheet
		}, c.id) : /* @__PURE__ */ jsxs("section", {
			className: "session-card",
			children: [
				/* @__PURE__ */ jsx("div", {
					className: "session-name",
					children: /* @__PURE__ */ jsx("strong", { children: c.name })
				}),
				/* @__PURE__ */ jsx("p", { children: view?.locationName ?? msg("Подключение сохранено.") }),
				error && /* @__PURE__ */ jsx("p", {
					role: "alert",
					children: error
				}),
				!confirm && /* @__PURE__ */ jsx("button", {
					className: "primary",
					"data-testid": "sheet-show-map",
					onClick: showMap,
					children: view?.initiative ? msg("Вернуться в бой") : msg("Открыть карту")
				}),
				/* @__PURE__ */ jsx("button", {
					ref: disconnect,
					"aria-expanded": confirm,
					"data-testid": "sheet-disconnect",
					onClick: () => setConfirm(!confirm),
					children: msg("Отключиться")
				}),
				confirm && /* @__PURE__ */ jsxs("div", {
					className: "session-leave",
					role: "group",
					"aria-label": msg("Выход из сессии"),
					children: [
						/* @__PURE__ */ jsx("p", { children: storageError ?? (!canSave ? msg("При выходе останется последняя сохранённая версия героя.") : msg("Подтверждённые ресурсы сохраняются в этом листе. Позиция и ход остаются на ПК мастера.")) }),
						canSave && /* @__PURE__ */ jsx("button", {
							className: "primary",
							disabled: busy,
							onClick: () => leave(true),
							children: msg("Сохранить и выйти")
						}),
						(!canSave || storageError) && /* @__PURE__ */ jsx("button", {
							disabled: busy,
							onClick: () => leave(false),
							children: msg("Выйти без новых изменений")
						}),
						/* @__PURE__ */ jsx("button", {
							onClick: cancelExit,
							children: msg("Отмена")
						})
					]
				})
			]
		})]
	});
}
var readOnlyWarning = msg("Нет связи. Подтверждённые данные доступны для чтения.");
function Combat(props) {
	const session = useSession();
	const { view, bound, error, disabled, leave, proposed, send, busy, ready, conflict } = session;
	const selected = useStore((s) => s.rollMode);
	const set = useStore((s) => s.setRollMode);
	if (!bound || !view) return null;
	const me = view.tokens.find((t) => t.id === view.self);
	const disconnected = !ready;
	return /* @__PURE__ */ jsxs("section", {
		className: "session-card",
		"data-testid": "sheet-connected",
		children: [
			/* @__PURE__ */ jsx("div", {
				className: "session-heading",
				children: /* @__PURE__ */ jsx("b", { children: view.locationName ?? msg("За столом") })
			}),
			/* @__PURE__ */ jsxs("div", {
				className: "map-alerts",
				"data-offline": disconnected || void 0,
				children: [
					disconnected && /* @__PURE__ */ jsx("p", {
						role: "alert",
						"data-testid": "hud-disconnected",
						children: readOnlyWarning
					}),
					error && (!disconnected || error !== readOnlyWarning) && /* @__PURE__ */ jsx("p", {
						role: "alert",
						children: error
					}),
					incapacitated(me?.movement?.conditions) && /* @__PURE__ */ jsx("p", {
						role: "status",
						"data-testid": "sheet-incapacitated",
						children: ru.incapacitated
					}),
					conflict && /* @__PURE__ */ jsxs("div", {
						className: "session-conflict",
						"data-testid": "sheet-resource-conflict",
						children: [
							/* @__PURE__ */ jsx("b", { children: msg("Лист изменился вне стола") }),
							/* @__PURE__ */ jsxs("p", { children: [
								msg("За столом · "),
								resourceSummary(conflict.table),
								/* @__PURE__ */ jsx("br", {}),
								msg("В листе · "),
								resourceSummary(props.c)
							] }),
							/* @__PURE__ */ jsx("p", { children: msg("На телефоне и у мастера разный остаток ресурсов. Можно принять все значения со стола или выйти с локальными данными.") }),
							/* @__PURE__ */ jsx("button", {
								className: "primary",
								disabled: !ready || busy,
								onClick: conflict.accept,
								children: msg("Принять ресурсы со стола")
							}),
							/* @__PURE__ */ jsx("button", {
								onClick: () => leave(false),
								children: msg("Оставить свои и выйти")
							})
						]
					}),
					proposed && view.sheet && me?.slots && /* @__PURE__ */ jsxs("div", {
						className: "session-conflict",
						"data-testid": "sheet-conflict",
						children: [
							/* @__PURE__ */ jsx("b", { children: msg("На телефоне другая версия героя") }),
							/* @__PURE__ */ jsxs("p", { children: [
								msg("За столом · "),
								view.sheet.level,
								msg(" ур. · Хиты "),
								me.health?.current,
								"/",
								me.health?.max,
								/* @__PURE__ */ jsx("br", {}),
								msg("В листе · "),
								proposed.level,
								msg(" ур. · Хиты "),
								proposed.hp.current,
								"/",
								proposed.hp.max
							] }),
							/* @__PURE__ */ jsx("p", { children: msg("После боя можно обновить параметры и способности. Текущие хиты и потраченные ресурсы останутся со стола.") }),
							/* @__PURE__ */ jsx("button", {
								className: "primary",
								disabled: !!view.initiative || !ready || busy,
								onClick: () => send({
									type: "updateProfile",
									id: me.id,
									revision: view.sheet.revision,
									slotRevision: me.slots.revision,
									healthRevision: me.healthRevision ?? 0,
									profile: proposed
								}),
								children: msg("Обновить параметры за столом")
							})
						]
					}),
					session.focusInitiative && /* @__PURE__ */ jsx(PlayerScore, {
						ref: session.scoreCard,
						view,
						send,
						disabled,
						sheetMode: {
							selected,
							set,
							...contextualRollMode(selected, {
								character: props.c,
								sheet: props.sheet,
								kind: "check",
								ability: "dex"
							})
						}
					})
				]
			}),
			!view.paused && view.self && /* @__PURE__ */ jsx(TableMap, {
				...session,
				view,
				error: ""
			})
		]
	});
}
function Turn({ sheet, c, interactionOnly }) {
	const { view, disabled: busy, send } = useSession();
	const token = view?.tokens.find((t) => t.id === view.self);
	if (!view || !token) return null;
	if (!view.initiative) return interactionOnly ? null : /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(FigureLegend, { view }), /* @__PURE__ */ jsx(SignalSettings, {})] });
	const disabled = busy || incapacitated(token.movement?.conditions);
	const actions = actionsOf(token);
	const mine = view.turn === token.id;
	const extra = c.turn?.extraActions ?? 0;
	const action = extra > 0 ? null : actions.action;
	const interaction = mine && /* @__PURE__ */ jsxs("button", {
		"data-testid": "sheet-interact",
		title: ru.interact,
		"aria-pressed": !!actions.interaction,
		disabled: disabled || token.defeated || !!actions.interaction || view.pendingMove?.id === token.id,
		onClick: () => send({
			type: "action",
			id: token.id,
			revision: actions.revision,
			initiativeRevision: view.initiative.revision,
			change: { kind: "interact" }
		}),
		children: [interactionOnly ? msg("Взаимодействие с предметом") : ru.object, actions.interaction ? " ✓" : ""]
	});
	if (interactionOnly) return interaction || null;
	const buttons = [
		[
			"action",
			msg("Действие"),
			action
		],
		[
			"bonus",
			msg("Бонус"),
			actions.bonus
		],
		[
			"reaction",
			msg("Реакция"),
			actions.reaction
		],
		[
			"dash",
			msg("Рывок"),
			action
		],
		[
			"disengage",
			msg("Отход"),
			action
		],
		[
			actions.prone ? "stand" : "prone",
			actions.prone ? msg("Встать") : msg("Лечь"),
			actions.prone && !canStandUp(token)
		]
	];
	return /* @__PURE__ */ jsxs(Fragment, { children: [
		/* @__PURE__ */ jsxs("div", {
			className: "session-turn",
			role: "group",
			"aria-label": msg("Действия в бою"),
			children: [
				buttons.map(([kind, label, used]) => /* @__PURE__ */ jsxs("button", {
					title: kind === "stand" ? used ? msg("Недостаточно движения") : msg("Встать за ") + standCost(effectiveSpeed(token)) + msg(" фт") : void 0,
					disabled: disabled || token.defeated || !!used || view.pendingMove?.id === token.id || !mine && kind !== "reaction",
					onClick: () => send({
						type: "action",
						id: token.id,
						revision: actions.revision,
						initiativeRevision: view.initiative.revision,
						change: { kind }
					}),
					children: [label, kind === "stand" ? " · " + standCost(effectiveSpeed(token)) + msg(" фт") : used && (kind === "action" || kind === "bonus" || kind === "reaction" || used === kind) ? " ✓" : ""]
				}, kind)),
				interaction,
				actions.ready && /* @__PURE__ */ jsxs("button", {
					className: "session-release",
					title: ru.releaseHint,
					"data-testid": "sheet-release",
					disabled: disabled || token.defeated || actions.reaction || actions.ready === "released" || view.pendingMove?.id === token.id,
					onClick: () => send({
						type: "action",
						id: token.id,
						revision: actions.revision,
						initiativeRevision: view.initiative.revision,
						change: { kind: "release" }
					}),
					children: [
						ru.readyAction,
						" · ",
						actions.ready === "released" ? ru.released : actions.reaction ? ru.noReaction : ru.releaseAction
					]
				})
			]
		}),
		mine && /* @__PURE__ */ jsx("div", {
			role: "status",
			className: "tip",
			"data-testid": "sheet-turn-acts",
			children: [
				c.turn?.attacks ? msg("Атаки ") + c.turn.attacks + msg(" из ") + sheet.attacksPerAction : "",
				c.turn?.pool ? c.turn.pool.label + msg(" · осталось ") + c.turn.pool.left : "",
				extra ? msg("Доп. действий ") + extra : ""
			].filter(Boolean).join(" · ")
		}),
		/* @__PURE__ */ jsx(FigureLegend, { view }),
		/* @__PURE__ */ jsx(SignalSettings, {})
	] });
}
function SessionProvider({ children }) {
	const selected = useCurrent();
	const [game, setGame] = useState();
	const [resume, setResume] = useState(remembered);
	const [endpoint, setEndpoint] = useState(savedAddress);
	const [active, enable] = useState(!!resume && !!endpoint);
	const [seat, setSeat] = useState(resume);
	const [returning, setReturning] = useState();
	const [attempt, retry] = useState(0);
	const local = useStore((s) => s.chars[seat]);
	const credentialId = local?.transferId ? seat + "/" + local.transferId : seat;
	const { view, send: dispatch, images, busy, error, setError, status, pin, waiting, admission } = useTable(active, returning ? "" : credentialId, endpoint, attempt);
	const unavailable = active && status === "offline" && !view;
	const [last, setLast] = useState();
	const ready = status === "ready" || status === "guest";
	const hero = seat;
	const candidate = view?.sheet ? view : status === "guest" ? void 0 : last;
	const confirmed = candidate?.sheet?.characterId === hero && candidate.sheet.transferId === local?.transferId ? candidate : void 0;
	const storageError = useStore((s) => s.storageError);
	const [submitted, setSubmitted] = useState();
	const send = (command, done) => {
		command.type;
		if (command.type === "join" || command.type === "recover" || command.type === "updateProfile" || command.type === "inventory") {
			if (local && command.profile?.characterId === hero) setSubmitted({
				local,
				before: view
			});
		} else if (command.type === "withdraw" || command.type === "cancelRecovery") setSubmitted(void 0);
		dispatch(command, done);
	};
	const bound = !!active && !!local && local.id === selected?.id && !!confirmed?.sheet;
	const result = active && local?.id === selected?.id && local?.transferId && view?.sessionResult?.transferId === local.transferId && view.sessionResult.characterId === hero ? view.sessionResult : void 0;
	const finished = !!result || bound && !!view?.sessionFinished;
	const scoreCard = useRef(null);
	const enterCombat = useRef(null);
	const focusInitiative = bound && playerCall(view) ? () => {
		if (!scoreCard.current) enterCombat.current?.();
		requestAnimationFrame(() => {
			scoreCard.current?.focus({ preventScroll: true });
			scoreCard.current?.scrollIntoView({ block: "center" });
		});
	} : void 0;
	const me = confirmed?.tokens.find((t) => t.id === confirmed.self);
	useEffect(() => {
		if (!active) return;
		if (view?.sheet && view.sheet.characterId === hero && view.sheet.transferId === local?.transferId) {
			setLast(view);
			setResume(view.sheet.characterId);
			try {
				localStorage.setItem(addressKey, endpoint);
			} catch {}
			remember(view.sheet.characterId);
		} else if (status === "guest" && resume) {
			setLast(void 0);
			setResume("");
			remember("");
		}
	}, [
		view,
		status,
		resume,
		active,
		hero,
		endpoint,
		local?.transferId
	]);
	const build = useMemo(() => local && active ? localBuild(local) : void 0, [local, active]);
	const projection = useMemo(() => {
		if (local && confirmed?.sheet && confirmed.self && me) try {
			return { current: projectResources(local, {
				...confirmed.sheet,
				self: confirmed.self,
				turn: confirmed.turn,
				inCombat: !!confirmed.initiative,
				token: me
			}) };
		} catch (e) {
			return { conflict: e.message };
		}
		return {};
	}, [
		local,
		confirmed,
		me
	]);
	const { current } = projection;
	const projectedChange = current && build && confirmed?.sheet?.inventory && confirmed.sheet.build !== build.tag && localBuild(current)?.tag === confirmed.sheet.build;
	const receipt = confirmed?.self && confirmed.sheet ? lastReceipt(hero, confirmed.self, confirmed.sheet.build, {
		transferId: local?.transferId,
		previous: projectedChange ? build.tag : void 0
	}) : void 0;
	const proposed = build && confirmed?.sheet && confirmed.sheet.build !== build.tag && receipt?.local !== build.tag && !projectedChange ? build.profile : void 0;
	const diverged = !!(current && local && !proposed && needsResourceChoice(local, current, receipt, submitted?.local));
	const canSave = bound && !!current && !proposed && !!build && !diverged;
	const canReadResult = finished && !!local && (!!result || !local.transferId && canSave && !!view?.sheet?.inventory);
	const disabled = !canSave || !ready || busy || !view?.sheet || finished;
	const warning = proposed && error || projection.conflict || (view?.sessionFinished && !view.sessionResult && !view.sheet ? msg("Чтобы скачать итоги, попросите мастера снова показать карту и открыть вашу позицию.") : canReadResult ? "" : finished ? msg("Сессия завершена. Сверьте данные героя, чтобы открыть итоги.") : bound && !build ? msg("Проверьте параметры героя в автономном листе.") : view?.fogged ? msg("Миниатюра в тумане. Мастер откроет вашу позицию на карте.") : view?.paused ? msg("Мастер приостановил показ стола.") : active && status === "offline" ? !confirmed ? error || msg("Не удалось подключиться. Проверьте общий Wi-Fi, адрес ПК и разрешение браузера на доступ к локальной сети. Если браузер запрещает HTTP, нужен защищённый адрес стола.") : readOnlyWarning : active && status === "guest" && error === ru.login && !view && local?.id === selected?.id ? accessEnded : error);
	useLayoutEffect(() => {
		if (!bound || !local) return;
		return installTableSession({
			id: local.id,
			read: () => {
				if (disabled || !current) throw Error(warning || msg("Дождитесь ответа стола."));
				return current;
			},
			change: (before, after) => {
				if (disabled || !me || !view) throw Error(msg("Дождитесь ответа стола."));
				changeResource(before, after, view, send);
			}
		});
	}, [
		bound,
		local,
		me,
		current,
		disabled,
		view,
		send,
		warning
	]);
	function checkpoint() {
		if (!bound || !local || !current || !build || proposed || !view?.self || !view.sheet || view !== confirmed) return;
		if (submitted?.before === view) return;
		const next = commitTableResources(local, current);
		if (!next) return;
		if (submitted) setSubmitted(void 0);
		if (next === local && receipt?.updatedAt === next.updatedAt && receipt.local === build.tag) return;
		const tag = next === local ? build.tag : localBuild(next)?.tag;
		if (tag) rememberReceipt(next, view.self, view.sheet.build, tag, !useStore.getState().storageError);
	}
	useLayoutEffect(() => {
		if (!diverged) checkpoint();
	}, [
		bound,
		local,
		current,
		build,
		proposed,
		view,
		confirmed,
		diverged,
		submitted
	]);
	useLayoutEffect(() => {
		if (local && !storageError) flushReceipt(local);
	}, [local, storageError]);
	function leave(save) {
		if (save) {
			if (busy || !canSave) return;
			if (useStore.getState().storageError) useStore.getState().retrySave();
			if (useStore.getState().storageError) return;
			if (local) flushReceipt(local);
		}
		remember("");
		setReturning(void 0);
		enable(false);
		setSubmitted(void 0);
		setLast(void 0);
		setResume("");
	}
	return /* @__PURE__ */ jsxs(Context.Provider, {
		value: {
			view,
			disabled,
			images,
			ready,
			busy,
			active,
			bound,
			error: warning,
			send,
			pin,
			waiting,
			proposed,
			canSave,
			conflict: diverged && view?.sheet && current ? {
				table: current,
				accept: checkpoint
			} : void 0,
			preview: (file) => {
				if (active) leave(false);
				setGame(file);
			},
			request: (borrow) => {
				setSubmitted(void 0);
				setLast(void 0);
				setSeat("");
				setReturning(borrow ? "borrow" : "return");
				enable(true);
			},
			scoreCard,
			enterCombat,
			focusInitiative,
			endpoint,
			unavailable,
			connect: (origin) => {
				if (parseAddress(origin)?.origin !== origin) return;
				if (unavailable) retry((n) => n + 1);
				setSubmitted(void 0);
				setReturning(void 0);
				setEndpoint(origin);
				setSeat(useStore.getState().currentId ?? "");
				enable(true);
			},
			leave
		},
		children: [
			bound && /* @__PURE__ */ jsx(Rolls, {}, hero),
			bound && /* @__PURE__ */ jsx(Abilities, {}, "acts-" + hero),
			false,
			returning && returning !== "connected" && /* @__PURE__ */ jsx(ReturnHero, {
				invite,
				borrow: returning === "borrow",
				admission,
				view,
				waiting,
				send,
				busy,
				ready,
				error: warning,
				close: () => leave(false),
				select: (hero) => {
					setSeat(hero.id);
					setReturning("connected");
					requestAnimationFrame(() => enterCombat.current?.());
				}
			}),
			canReadResult && local && /* @__PURE__ */ jsx(GameResult, {
				result,
				character: current ?? local,
				nickname: savedSeats().find((row) => row.characterId === hero && (!view?.self || row.hero === view.self))?.nickname,
				exit: () => {
					leave(false);
					useStore.getState().select(null);
				}
			}, result?.transferId ?? hero),
			/* @__PURE__ */ jsx(PlayerSignals, {
				view: bound ? view : void 0,
				status,
				children: /* @__PURE__ */ jsx(TableProvider, {
					value: {
						Combat,
						Session: SessionDialog,
						Invitation,
						focusInitiative,
						GameImport: void 0,
						fighting: bound && !!confirmed?.initiative,
						status: !active ? void 0 : waiting || pin ? "waiting" : !ready ? "offline" : !bound || proposed || diverged ? "attention" : view?.paused ? "paused" : "connected",
						...bound ? {
							Turn,
							Spell,
							project: (c) => !proposed && !diverged && current?.id === c.id ? current : c
						} : {}
					},
					children
				})
			})
		]
	});
}
function changeResource(before, after, view, send) {
	const token = view.tokens.find((t) => t.id === view.self);
	const id = token.id;
	const revision = view.sheet.revision;
	const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
	const diff = Object.keys({
		...before,
		...after
	}).filter((k) => !same(before[k], after[k]));
	if (!diff.length) return;
	const only = (...keys) => diff.every((k) => keys.includes(k));
	if (only("inventory", "money") && view.sheet?.inventory && token.slots) {
		const parsed = heroProfile.safeParse(heroProfile$1(after, void 0, true));
		if (!parsed.success || !parsed.data.inventory || !parsed.data.money) throw Error(msg("Проверьте снаряжение и количество монет."));
		return send({
			type: "inventory",
			id,
			revision,
			healthRevision: token.healthRevision ?? 0,
			slotRevision: token.slots.revision,
			inventory: parsed.data.inventory,
			money: parsed.data.money,
			profile: parsed.data
		});
	}
	if (diff.includes("conditions")) throw Error(msg("За столом состояния отмечает мастер. Для положения лёжа используйте кнопки хода."));
	if (only("inspiration")) {
		if (after.inspiration || !token.inspiration) throw Error(ru.inspirationGM);
		return send({
			type: "inspiration",
			id,
			active: false,
			revision: token.inspirationRevision ?? 0
		});
	}
	const atZero = after.hp.current === 0;
	if ((diff.includes("hp") || diff.includes("deathSaves")) && after.hp.maxOverride === before.hp.maxOverride && only("hp", "deathSaves", "concentration", "concentrationSlot", "toggles") && (atZero ? !after.concentration && !after.toggles.rage && same({
		...before.toggles,
		rage: false
	}, {
		...after.toggles,
		rage: false
	}) : only("hp", "deathSaves") && (!diff.includes("deathSaves") || before.hp.current === 0))) return send({
		type: "health",
		id,
		revision: token.healthRevision ?? 0,
		deathSaves: atZero ? after.deathSaves : void 0,
		change: {
			kind: "set",
			max: token.health.max,
			current: after.hp.current,
			temp: after.hp.temp
		}
	});
	if (only("concentration", "concentrationSlot") && before.concentration && !after.concentration) return send({
		type: "adjust",
		id,
		revision,
		change: { kind: "endConcentration" }
	});
	if (only("toggles") && before.toggles.rage && same({
		...before.toggles,
		rage: false
	}, after.toggles)) return send({
		type: "adjust",
		id,
		revision,
		change: { kind: "endRage" }
	});
	if (only("slotsUsed") && after.slotsUsed.length === before.slotsUsed.length) {
		const levels = after.slotsUsed.flatMap((v, i) => v !== before.slotsUsed[i] ? [i] : []);
		if (levels.length === 1) {
			const i = levels[0];
			const delta = after.slotsUsed[i] - before.slotsUsed[i];
			if (Math.abs(delta) === 1) return send({
				type: "slots",
				id,
				revision: token.slots.revision,
				change: {
					kind: delta > 0 ? "spend" : "restore",
					level: i + 1
				}
			});
		}
	}
	if (only("pactUsed")) {
		const delta = after.pactUsed - before.pactUsed;
		if (delta === 1 || delta === -1) return send({
			type: "adjust",
			id,
			revision,
			change: {
				kind: "pact",
				delta
			}
		});
	}
	if (only("used")) {
		const changed = Object.keys({
			...before.used,
			...after.used
		}).filter((k) => before.used[k] !== after.used[k]);
		if (changed.length === 1) {
			const resource = changed[0];
			const delta = (after.used[resource] ?? 0) - (before.used[resource] ?? 0);
			if (delta === 1 || delta === -1) return send({
				type: "adjust",
				id,
				revision,
				change: {
					kind: "counter",
					resource,
					delta
				}
			});
		}
	}
	throw Error(msg("Для этой правки сначала сохраните итоги и выйдите из сессии."));
}
export { SessionProvider };
