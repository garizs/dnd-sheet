// A page without a browser: just enough of the DOM for React to mount the sheet
// and for a program to press its buttons. No layout, no styles, no timers.
// Import it before React: React looks for a document while it is being loaded.

type Listener = { type: string; capture: boolean; run: (e: Press) => void };

class Target {
  listeners: Listener[] = [];
  addEventListener(type: string, run: Listener["run"], options?: boolean | { capture?: boolean }) {
    this.listeners.push({ type, run, capture: typeof options === "object" ? !!options.capture : !!options });
  }
  removeEventListener(type: string, run: Listener["run"]) {
    this.listeners = this.listeners.filter(l => l.type !== type || l.run !== run);
  }
}

class Press {
  target: Node; currentTarget: Target | null = null;
  bubbles = true; cancelable = true; defaultPrevented = false; isTrusted = false;
  detail = 0; button = 0; timeStamp = 0; stopped = false;
  readonly type: string;
  constructor(type: string, target: Node) { this.type = type; this.target = target; }
  preventDefault() { this.defaultPrevented = true; }
  stopPropagation() { this.stopped = true; }
  stopImmediatePropagation() { this.stopped = true; }
  composedPath() { return []; }
}

class Node extends Target {
  readonly nodeType: number; readonly nodeName: string;
  parentNode: Node | null = null;
  childNodes: Node[] = [];
  nodeValue: string | null = null;
  constructor(nodeType: number, nodeName: string) { super(); this.nodeType = nodeType; this.nodeName = nodeName; }
  get ownerDocument() { return page; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild(): Node | null { return this.childNodes.at(-1) ?? null; }
  get nextSibling(): Node | null { const all = this.parentNode?.childNodes; return all?.[all.indexOf(this) + 1] ?? null; }
  get previousSibling(): Node | null { const all = this.parentNode?.childNodes; return all?.[all.indexOf(this) - 1] ?? null; }
  get parentElement(): Element | null { return this.parentNode instanceof Element ? this.parentNode : null; }
  get isConnected(): boolean { return this.nodeType === 9 || !!this.parentNode?.isConnected; }
  remove() { this.parentNode?.removeChild(this); }
  appendChild(node: Node) { return this.insertBefore(node, null); }
  insertBefore(node: Node, before: Node | null) {
    node.remove();
    const at = before ? this.childNodes.indexOf(before) : this.childNodes.length;
    this.childNodes.splice(at, 0, node);
    node.parentNode = this;
    return node;
  }
  removeChild(node: Node) {
    this.childNodes.splice(this.childNodes.indexOf(node), 1);
    node.parentNode = null;
    return node;
  }
  contains(node: Node | null): boolean { return !!node && (node === this || this.contains(node.parentNode)); }
  get textContent(): string { return this.nodeType === 3 ? this.nodeValue ?? "" : this.childNodes.map(n => n.textContent).join(""); }
  set textContent(text: string) {
    if (this.nodeType === 3) { this.nodeValue = text; return; }
    for (const n of [...this.childNodes]) n.remove();
    if (text) this.appendChild(page.createTextNode(text));
  }
}

const camel = (name: string) => name.replace(/-(.)/g, (_, c: string) => c.toUpperCase());

class Element extends Node {
  readonly attributes = new Map<string, string>();
  readonly style: Record<string, unknown> = { setProperty() {}, removeProperty() {} };
  scrollLeft = 0; scrollTop = 0; clientWidth = 390; offsetHeight = 0;
  readonly namespaceURI = "http://www.w3.org/1999/xhtml";
  constructor(tag: string) { super(1, tag.toUpperCase()); }
  get tagName() { return this.nodeName; }
  get dataset() {
    return new Proxy({} as Record<string, string | undefined>, {
      get: (_, name: string) => [...this.attributes].find(([k]) => k.startsWith("data-") && camel(k.slice(5)) === name)?.[1],
      set: () => true,
    });
  }
  setAttribute(name: string, value: unknown) { this.attributes.set(name.toLowerCase(), String(value)); }
  setAttributeNS(_: string, name: string, value: unknown) { this.setAttribute(name, value); }
  getAttribute(name: string) { return this.attributes.get(name.toLowerCase()) ?? null; }
  hasAttribute(name: string) { return this.attributes.has(name.toLowerCase()); }
  removeAttribute(name: string) { this.attributes.delete(name.toLowerCase()); }
  removeAttributeNS(_: string, name: string) { this.removeAttribute(name); }
  toggleAttribute(name: string, on = !this.hasAttribute(name)) { if (on) this.setAttribute(name, ""); else this.removeAttribute(name); return on; }
  get id() { return this.getAttribute("id") ?? ""; }
  focus() { page.activeElement = this; }
  blur() { page.activeElement = page.body; }
  scrollIntoView() {}
  getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
  matches(selector: string): boolean {
    return selector.split(",").some(part => {
      const steps = part.trim().split(/\s+/);
      if (!one(this, steps.pop()!)) return false;
      let up = this.parentElement;
      for (const step of steps.reverse()) {
        while (up && !one(up, step)) up = up.parentElement;
        if (!up) return false;
        up = up.parentElement;
      }
      return true;
    });
  }
  closest(selector: string): Element | null { return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null; }
  querySelectorAll(selector: string) { return walk(this).filter(e => e !== this && e.matches(selector)); }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null; }
}

/** One step of a selector: a tag, classes, an id and attributes. */
function one(e: Element, step: string): boolean {
  const parts = step.match(/^[\w-]+|\.[\w-]+|#[\w-]+|\[[^\]]+\]/g);
  if (!parts || parts.join("") !== step) return false;
  return parts.every(p => {
    if (p[0] === ".") return (e.getAttribute("class") ?? "").split(" ").includes(p.slice(1));
    if (p[0] === "#") return e.id === p.slice(1);
    if (p[0] !== "[") return e.nodeName === p.toUpperCase();
    const [, name, value] = p.match(/^\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]$/) ?? [];
    return !!name && e.hasAttribute(name) && (value === undefined || e.getAttribute(name) === value);
  });
}

class Field extends Element {
  #value = ""; #checked = false;
  defaultValue = ""; defaultChecked = false; selectionStart = 0; selectionEnd = 0;
  get type() { return this.getAttribute("type") ?? (this.nodeName === "TEXTAREA" ? "textarea" : "text"); }
  set type(v: string) { this.setAttribute("type", v); }
  get value() { return this.#value; }
  set value(v: string) { this.#value = String(v); }
  get checked() { return this.#checked; }
  set checked(v: boolean) { this.#checked = !!v; }
  setSelectionRange() {}
  select() {}
}
class Select extends Element {
  multiple = false;
  get options() { return walk(this).filter((e): e is Option => e instanceof Option); }
  get selectedOptions() { const all = this.options, on = all.filter(o => o.selected); return on.length || !all.length ? on : [all[0]]; }
  get value() { return this.selectedOptions[0]?.value ?? ""; }
  set value(v: string) { for (const o of this.options) o.selected = o.value === v; }
}
class Option extends Element {
  selected = false; defaultSelected = false;
  get disabled() { return this.hasAttribute("disabled"); }
  get value() { return this.getAttribute("value") ?? this.textContent; }
  set value(v: string) { this.setAttribute("value", v); }
  get label() { return this.textContent; }
}
class Dialog extends Element {
  open = false;
  showModal() { this.open = true; }
  close() { this.open = false; }
}
class Details extends Element { open = false; }

const tags: Record<string, new (tag: string) => Element> = { input: Field, textarea: Field, select: Select, option: Option, dialog: Dialog, details: Details };

class Page extends Node {
  documentElement: Element; body: Element; head: Element;
  activeElement: Element | null = null;
  defaultView: unknown = null;
  /** React asks for it to learn whether typing can be heard. */
  oninput = null;
  constructor() {
    super(9, "#document");
    this.documentElement = new Element("html");
    this.head = new Element("head");
    this.body = new Element("body");
  }
  createElement(tag: string) { return new (tags[tag] ?? Element)(tag); }
  createElementNS(_: string, tag: string) { return this.createElement(tag); }
  createTextNode(text: string) { const n = new Node(3, "#text"); n.nodeValue = text; return n; }
  createComment(text: string) { const n = new Node(8, "#comment"); n.nodeValue = text; return n; }
  getElementById(id: string) { return walk(this.documentElement).find(e => e.id === id) ?? null; }
  querySelector(selector: string) { return this.documentElement.querySelector(selector); }
  querySelectorAll(selector: string) { return this.documentElement.querySelectorAll(selector); }
}
let page: Page;

export function walk(root: Node, out: Element[] = []): Element[] {
  if (root instanceof Element) out.push(root);
  for (const n of root.childNodes) walk(n, out);
  return out;
}

export type { Element };
export const isDialog = (e: Element) => e instanceof Dialog;

/** Down to the element and back up, as a browser delivers an event. */
export function send(type: string, target: Element) {
  const path: Target[] = [];
  for (let n: Node | null = target; n; n = n.parentNode) path.push(n);
  const e = new Press(type, target);
  const pass = (nodes: Target[], capture: boolean) => {
    for (const node of nodes) for (const l of [...node.listeners]) if (l.type === type && l.capture === capture && !e.stopped) {
      e.currentTarget = node;
      l.run(e);
    }
  };
  pass([...path].reverse(), true);
  pass(path, false);
}

/** What a player types, ticks and picks. The value goes past React, so that it sees a change. */
export function answer(field: Element, value: string | boolean) {
  if (field instanceof Select) { field.value = String(value); send("change", field); return; }
  const own = Object.getOwnPropertyDescriptor(Field.prototype, typeof value === "boolean" ? "checked" : "value")!;
  own.set!.call(field, value);
  send(typeof value === "boolean" ? "click" : "input", field);
}

/** Nothing puts it back: React keeps some of its work for later and looks for the page again. */
export function installPage() {
  page = new Page();
  page.appendChild(page.documentElement);
  page.documentElement.appendChild(page.head);
  page.documentElement.appendChild(page.body);
  const saved = new Map<string, string>();
  const later = () => 0;
  const window = Object.assign(new Target(), {
    document: page, navigator: { language: "ru", onLine: true, userAgent: "snapshot" }, location: { href: "http://sheet.test/", origin: "http://sheet.test", pathname: "/", search: "", hash: "", protocol: "http:" },
    history: { length: 1, state: null, pushState() {}, replaceState() {}, go() {} },
    localStorage: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => { saved.set(k, v); }, removeItem: (k: string) => { saved.delete(k); } },
    setTimeout: later, clearTimeout: later, setInterval: later, clearInterval: later, requestAnimationFrame: later, cancelAnimationFrame: later,
    scrollTo: later, matchMedia: () => ({ matches: false, addEventListener: later, removeEventListener: later }), getComputedStyle: () => ({ fontSize: "16px" }),
    Element, HTMLElement: Element, HTMLInputElement: Field, HTMLSelectElement: Select, HTMLDialogElement: Dialog, HTMLDetailsElement: Details, HTMLIFrameElement: class {}, Node,
  });
  page.defaultView = window;
  page.activeElement = page.body;
  const globals: Record<string, unknown> = { window, document: page };
  for (const name of ["history", "localStorage", "requestAnimationFrame", "cancelAnimationFrame", "getComputedStyle", "matchMedia",
    "Element", "HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLDialogElement", "HTMLDetailsElement", "HTMLIFrameElement", "Node"] as const) globals[name] = window[name];
  for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}
