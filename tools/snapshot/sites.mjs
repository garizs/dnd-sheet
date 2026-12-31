// Marks every place in the rules and in the interface where a die or a number is
// born. The marks do two things. During a check they show which formulas were
// never computed for anybody. During `snapshot:holes` they spoil one place at a
// time to see whether the snapshot notices it. The files on disk are not touched.
import { parseSync, Visitor } from "vite";

/** "1к8", "2к4 + 2", "2d6": dice written as text. A d20 is the same for everybody. */
const notation = /^(?:\d*[dк](?!20$)\d+)(?:\s*[+−-]\s*\d+)?$/;
const dice = new Set(["dice", "parseDice", "flat", "rollDie"]);
const slash = path => path.replaceAll("\\", "/");

/** `named` gives a file its short name or nothing when it holds no rules. */
export function sitePlugin(named, { numbers = false } = {}) {
  const sites = [];
  return { sites, plugin: {
    name: "snapshot-sites", enforce: "pre",
    transform(code, id) {
      const path = slash(id.split("?")[0]);
      const file = named(path);
      if (!file || !/\.(ts|tsx|js)$/.test(path)) return;
      const found = scan(code, path, numbers && !/\/ui\//.test(path));
      if (!found.length) return;
      const lines = [0];
      for (let i = code.indexOf("\n"); i >= 0; i = code.indexOf("\n", i + 1)) lines.push(i + 1);
      const inserts = [];
      for (const { start, end, kind, name } of found) {
        const line = lines.findLastIndex(at => at <= start) + 1;
        inserts.push([start, 1, end, `$mark(${sites.length},(`], [end, 0, start, "))"]);
        sites.push({ file, line, kind, name, text: code.slice(start, end).replace(/\s+/g, " ").slice(0, 90) });
      }
      // At one point close first. Of two marks that open together the longer is the outer one.
      inserts.sort((a, b) => a[0] - b[0] || a[1] - b[1] || b[2] - a[2]);
      let out = "", at = 0;
      for (const [pos, , , text] of inserts) { out += code.slice(at, pos) + text; at = pos; }
      return { code: out + code.slice(at), map: null };
    },
  } };
}

function scan(code, path, numbers) {
  const { program, errors } = parseSync(path, code);
  if (errors.length) throw Error(path + ": " + errors[0].message);
  const found = [];
  const owners = [];
  // The arithmetic of dice itself: its mistakes show in every formula at once.
  const maths = /\/dice\.(?:js|ts)$/.test(path);
  // What push() returns is a length nobody reads.
  const idle = node => node.type === "CallExpression" && node.callee.property?.name === "push";
  const add = (node, kind, name) => !(kind === "result" && idle(node)) && found.push({ start: node.start, end: node.end, kind, name: name ?? owners.findLast(Boolean) });
  // `types` counts the types around, `silent` the captions: they repeat a formula in words.
  let types = 0, silent = 0;
  const caption = /label$|^(?:title|subtitle|note|name|hint|summary)$/i;
  // A component gives markup and a hook gives state. Neither is a number of the game.
  const plain = name => name && !/^(?:[A-Z]|use[A-Z])/.test(name);
  const enter = (node, name) => {
    owners.push(name && plain(name) && !node.async && !node.generator ? name : null);
    if (owners.at(-1) && node.body && node.body.type !== "BlockStatement") add(node.body, "result");
  };
  const leave = () => { owners.pop(); };
  const known = new Map();
  const visitor = new Visitor({
    VariableDeclarator(n) { if (n.init && n.id.type === "Identifier") known.set(n.init, n.id.name); },
    // { dice: [{ n: 1, d: 6 }], flat: 0 } and { ...t, d: 12 } are dice as well.
    ObjectExpression(n) {
      const has = key => n.properties.some(p => p.type === "Property" && p.key.name === key);
      if (has("dice") && has("flat") && !maths) add(n, "dice");
    },
    Property(n) {
      if (n.key.name === "d" && n.value.type === "Literal" && typeof n.value.value === "number" && n.value.value !== 20) add(n.value, "dice");
      if (n.computed) return;
      if (n.key.type === "Identifier") known.set(n.value, n.key.name);
      known.set(n.key, 0);
      if (caption.test(n.key.name)) silent++;
    },
    "Property:exit"(n) { if (!n.computed && caption.test(n.key.name)) silent--; },
    MethodDefinition(n) { known.set(n.key, 0); },
    PropertyDefinition(n) { known.set(n.key, 0); },
    FunctionDeclaration(n) { enter(n, n.id?.name); }, "FunctionDeclaration:exit": leave,
    FunctionExpression(n) { enter(n, n.id?.name ?? known.get(n)); }, "FunctionExpression:exit": leave,
    ArrowFunctionExpression(n) { enter(n, known.get(n)); }, "ArrowFunctionExpression:exit": leave,
    ReturnStatement(n) { if (owners.at(-1) && n.argument) add(n.argument, "result"); },
    // Core has a flat() of its own with two arguments, it is about something else.
    CallExpression(n) { if (n.callee.type === "Identifier" && dice.has(n.callee.name) && !maths && (n.callee.name !== "flat" || n.arguments.length === 1)) add(n, "dice"); },
    // A plain attribute cannot hold a call, and a caption repeats a formula in words.
    JSXAttribute(n) { if (n.value?.type === "Literal") known.set(n.value, 0); if (caption.test(n.name.name)) silent++; },
    "JSXAttribute:exit"(n) { if (caption.test(n.name.name)) silent--; },
    ImportDeclaration() { types++; }, "ImportDeclaration:exit"() { types--; },
    ExportNamedDeclaration(n) { if (n.source) known.set(n.source, 0); }, ExportAllDeclaration(n) { known.set(n.source, 0); },
    MemberExpression(n) { if (n.computed) known.set(n.property, 0); },
    Literal(n) {
      if (types || known.get(n) === 0) return;
      if (typeof n.value === "string" && notation.test(n.value) && !silent) add(n, "text");
      else if (numbers && typeof n.value === "number") add(n, "number");
    },
    TemplateLiteral(n) {
      if (types || silent) return;
      if (!n.parentTag && n.expressions.length && /^[\d§]*[dк][\d§]+$/.test(n.quasis.map(q => q.value.cooked).join("§"))) add(n, "text");
    },
    BinaryExpression(n) {
      const side = x => x.type === "Literal" && typeof x.value === "string" && /^[dк]\d+$|^\d*[кd]$/.test(x.value);
      if (n.operator !== "+" || silent || !(side(n.right) || side(n.left))) return;
      const pieces = [];
      for (let x = n; ; x = x.left) { if (x.type !== "BinaryExpression") { pieces.push(x); break; } pieces.push(x.right); }
      // "Бросить " + n + "к6" is a sentence, n + "к6" is a formula. Its last piece is not marked twice.
      known.set(n.right, 0);
      if (!pieces.some(x => x.type === "Literal" && /[а-яё]{2}| · /i.test(x.value))) add(n, "text");
    },
    TaggedTemplateExpression(n) { n.quasi.parentTag = true; },
    TSTypeAnnotation() { types++; }, "TSTypeAnnotation:exit"() { types--; },
    TSTypeAliasDeclaration() { types++; }, "TSTypeAliasDeclaration:exit"() { types--; },
    TSInterfaceDeclaration() { types++; }, "TSInterfaceDeclaration:exit"() { types--; },
    TSTypeParameterInstantiation() { types++; }, "TSTypeParameterInstantiation:exit"() { types--; },
    TSAsExpression(n) { known.set(n.typeAnnotation, 0); }, TSSatisfiesExpression(n) { known.set(n.typeAnnotation, 0); },
    TSLiteralType() { types++; }, "TSLiteralType:exit"() { types--; },
    TSUnionType() { types++; }, "TSUnionType:exit"() { types--; },
    TSTypeLiteral() { types++; }, "TSTypeLiteral:exit"() { types--; },
    TSEnumDeclaration() { types++; }, "TSEnumDeclaration:exit"() { types--; },
  });
  visitor.visit(program);
  return found;
}
