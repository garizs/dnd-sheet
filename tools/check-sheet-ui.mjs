import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { parse } from "@babel/parser";

// The parser is already installed by vite-plugin-pwa / Workbox.
// Run with --inventory to print the indexed Russian copy and its source locations.
const root = resolve(import.meta.dirname, "..");
const cyrillic = /[а-яё]/i;
const userAttributes = new Set(["alt", "aria-description", "aria-label", "placeholder", "summary", "title", "label"]);
const referenceNames = /\b(?:CC BY|D&D|SRD|PDF|JSON|PWA|QR|VTT|Wi-Fi)\b/g;
const attribution = /System Reference Document|Wizards of the Coast LLC|Creative Commons Attribution|creativecommons\.org\/licenses\/by\/4\.0|5e-bits\/5e-database|\bMIT\b/g;
const english = /[a-z]{2,}/i;

function sourceFiles(folder) {
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = folder + "/" + entry.name;
    if (entry.isDirectory()) return sourceFiles(path);
    return /(?<!\.test)\.tsx?$/.test(path) ? [path] : [];
  });
}

function walk(node, visit, ancestors = []) {
  if (!node?.type) return;
  visit(node, ancestors);
  const parents = [...ancestors, node];
  for (const [key, child] of Object.entries(node)) {
    if (key === "loc" || key === "extra") continue;
    if (Array.isArray(child)) child.forEach((element) => walk(element, visit, parents));
    else walk(child, visit, parents);
  }
}

function literal(node) {
  if (node?.type === "JSXText" || node?.type === "StringLiteral") return node.value;
  if (node?.type === "TemplateElement") return node.value.cooked;
  return null;
}

function displayedLiterals(node) {
  if (!node) return [];
  if (literal(node) != null) return [node];
  switch (node.type) {
    case "JSXExpressionContainer":
      return displayedLiterals(node.expression);
    case "TemplateLiteral":
      return [...node.quasis, ...node.expressions.flatMap(displayedLiterals)];
    case "ConditionalExpression":
      return [...displayedLiterals(node.consequent), ...displayedLiterals(node.alternate)];
    case "LogicalExpression":
      return [
        ...(node.operator === "&&" ? [] : displayedLiterals(node.left)),
        ...displayedLiterals(node.right),
      ];
    case "BinaryExpression":
      return node.operator === "+" ? [...displayedLiterals(node.left), ...displayedLiterals(node.right)] : [];
    default:
      return [];
  }
}

const uiFiles = ["src/App.tsx", ...sourceFiles("src/ui")];
const files = [...uiFiles, ...sourceFiles("src/rules"), ...sourceFiles("src/data/acts")];
const inventory = [];
const violations = [];
let displayCount = 0;

for (const file of files) {
  const direct = uiFiles.includes(file);
  const code = readFileSync(join(root, file), "utf8");
  const ast = parse(code, { sourceType: "module", plugins: ["typescript", ...(file.endsWith(".tsx") ? ["jsx"] : [])] });
  const location = (node) => file + ":" + node.loc.start.line;

  walk(ast, (node, ancestors) => {
    const text = literal(node)?.trim();
    if (text && cyrillic.test(text)) inventory.push({ location: location(node), text });
    if (!direct) return;
    const parent = ancestors.at(-1);
    const displayed =
      node.type === "JSXText" ||
      (node.type === "JSXExpressionContainer" && ["JSXElement", "JSXFragment"].includes(parent?.type));
    const attribute = node.type === "JSXAttribute" && userAttributes.has(node.name.name);
    for (const part of displayedLiterals(displayed ? node : attribute ? node.value : null)) {
      const copy = literal(part)?.trim();
      if (!copy) continue;
      displayCount++;
      const publicText = file === "src/App.tsx" ? copy.replace(attribution, "") : copy;
      const foreign = publicText.replace(referenceNames, "").replace(/\b[a-z](?=\d)/gi, "");
      if (english.test(foreign)) violations.push(location(part) + " — " + copy);
    }
    if (!["MemberExpression", "OptionalMemberExpression"].includes(node.type)) return;
    const reference = node.computed ? node.property.value : node.property.name;
    if (!["en", "cite"].includes(reference)) return;
    const searchOrLookup = ancestors.some((ancestor) => ancestor.type === "CallExpression" &&
      ["filter", "test", "includes"].includes(ancestor.callee.property?.name));
    if (!searchOrLookup) violations.push(location(node) + " — " + code.slice(node.start, node.end));
  });
}

if (process.argv.includes("--inventory")) {
  console.log(JSON.stringify(inventory, null, 2));
} else {
  console.log(`Проверены ${uiFiles.length} файлов интерфейса и ${displayCount} видимых фрагментов. В реестре ${inventory.length} русских строк интерфейса, подсказок правил и действий.`);
}
for (const message of violations) console.error(message);
if (violations.length > 0) process.exitCode = 1;
