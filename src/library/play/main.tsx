import "@garizs/dnd-ui/components.css";
import "./art";
import { Button } from "@garizs/dnd-ui/Button";
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import type { PlayExample } from "./stage";
import "@garizs/dnd-ui/base.css";
import "@garizs/dnd-ui/table.css";
import "../../styles.css";
import "../../mobile.css";
import "./play.css";

type Group = { group: { order: number; title: string }; examples: PlayExample[] };
// Каждая группа грузится отдельно: ошибка в одном файле не закрывает остальные.
const files = import.meta.glob<Group>("./examples/*.tsx");
const names = Object.keys(files).map(path => path.slice("./examples/".length, -".tsx".length)).sort();
const load = (name: string) => files["./examples/" + name + ".tsx"]?.() ?? Promise.reject(Error("Нет группы " + name));

/** Видно и человеку, и tools/mobile/play.mjs. */
function failed(error: unknown) {
  console.error(error);
  document.body.dataset.failed = String(error);
}

const watch = (event: string, target: EventTarget) => (changed: () => void) => {
  target.addEventListener(event, changed);
  return () => target.removeEventListener(event, changed);
};
const tall = matchMedia("(min-height:480px) and (min-width:568px)");
const onHash = watch("hashchange", window), onHeight = watch("change", tall);

/** Один пример на весь экран, адрес play.html#группа/пример. */
function Phone({ address }: { address: string }) {
  const [name = names[0], id] = address.split("/").filter(Boolean);
  const [opened, open] = useState<{ name: string; examples: PlayExample[] }>();
  useEffect(() => {
    let current = true;
    load(name).then(({ examples }) => { if (current) open({ name, examples }); }, failed);
    return () => { current = false; };
  }, [name]);
  const examples = opened?.name === name ? opened.examples : undefined;
  const example = id ? examples?.find(e => e.id === id) : examples?.[0];
  const missing = examples && !example;
  useEffect(() => { if (missing) failed(Error("Нет примера " + address)); }, [missing, address]);
  useLayoutEffect(() => { document.documentElement.dataset.theme = example?.light ? "light" : "dark"; }, [example]);
  if (!examples || !example) return null;
  const View = example.view;
  return <main className="stand-phone" data-group={name} data-example={example.id} data-examples={examples.map(e => e.id).join(" ")}>
    <View key={example.id}/>
  </main>;
}

/** На компьютере слева список, справа телефон: та же страница в рамке 844 × 390. */
function Desk({ address }: { address: string }) {
  const [groups, fill] = useState<({ name: string } & Partial<Group>)[]>([]);
  const [attempt, reset] = useState(0);
  useEffect(() => {
    void Promise.allSettled(names.map(load)).then(all => fill(all.map((result, i) => {
      if (result.status === "rejected") console.error(names[i], result.reason);
      return { name: names[i], ...(result.status === "fulfilled" ? result.value : {}) };
    }).sort((a, b) => (a.group?.order ?? Infinity) - (b.group?.order ?? Infinity))));
  }, []);
  const [name, id] = address.split("/");
  const group = groups.find(g => g.name === name) ?? groups.find(g => g.examples);
  const example = group?.examples?.find(e => e.id === id) ?? group?.examples?.[0];
  const source = new URL(location.href);
  source.search = "?phone";
  source.hash = example ? group!.name + "/" + example.id : address;
  return <main className="stand-desk">
    <div className="stand-list">
      <h1>Части боевого экрана</h1>
      {groups.map(g => <section key={g.name} aria-label={g.group?.title ?? g.name}>
        <h2>{g.group?.title ?? g.name}</h2>
        {!g.examples && <p>Группа не загрузилась, причина в консоли.</p>}
        {g.examples?.map(e => <Button key={e.id} variant="ghost" pressed={e === example}
          onClick={() => { location.hash = g.name + "/" + e.id; reset(attempt + 1); }}>{e.title}</Button>)}
      </section>)}
    </div>
    <div className="stand-frame">
      {example && <><iframe key={source.href + attempt} src={source.href} title={example.title} width={844} height={390}/>
        <h2>{example.title}</h2><p>{example.about}</p></>}
    </div>
  </main>;
}

function Page() {
  const address = decodeURIComponent(useSyncExternalStore(onHash, () => location.hash.slice(1)));
  return useSyncExternalStore(onHeight, () => tall.matches) ? <Desk address={address}/> : <Phone address={address}/>;
}
createRoot(document.getElementById("root")!, { onUncaughtError: failed }).render(<Page/>);
