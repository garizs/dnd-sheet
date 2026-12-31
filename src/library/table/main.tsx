// ?area=queue#id opens an example, &screen=tablet picks one of its screens and &bare=1
// leaves the example alone on the page: this is what tools/table/check-library.mjs checks.
import "@garizs/dnd-ui/components.css";
import "@garizs/dnd-ui/base.css";
import "@garizs/dnd-ui/table.css";
import "./page.css";
import { Component, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Button, Segmented } from "@garizs/dnd-ui/Button";
import { setArtSource } from "@garizs/dnd-ui/drawings";
import { SelectField } from "@garizs/dnd-ui/Fields";
import { TableRoot } from "@garizs/dnd-ui/table/Root";
import { Sign } from "@garizs/dnd-ui/table/Sign";
import { areas, load, screens, type Area, type Case, type Screen } from "./cases";

setArtSource("/assets/");

type Place = { area: Area; id: string; screen: string | null };
type Found = { area: Area; cases: readonly Case[]; failed?: boolean };

const bare = new URLSearchParams(location.search).get("bare") === "1";
function read(): Place {
  const query = new URLSearchParams(location.search), area = query.get("area") ?? "";
  return { area: Object.hasOwn(areas, area) ? area as Area : "base", id: decodeURIComponent(location.hash.slice(1)), screen: query.get("screen") };
}
const address = ({ area, id, screen }: Place) => `?area=${area}${screen ? "&screen=" + screen : ""}#${encodeURIComponent(id)}`;

/** A broken example leaves the header alive, so the next one can still be opened. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <p role="alert" className="lib-note">Пример не нарисовался, причина в консоли.</p> : this.props.children; }
}

function Stage({ item, screen }: { item: Case; screen: Screen }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const tv = screen === "tv";
  // Sizes for the television are given for 1920 x 1080 and multiplied by --tb-tv. The frame
  // of the television sets it for its parts, here a part may be shown without the frame.
  useLayoutEffect(() => {
    const node = box.current;
    if (!tv || !node) return;
    const measure = () => setScale(Math.min(node.clientWidth / 1920, node.clientHeight / 1080));
    const watch = new ResizeObserver(measure);
    measure();
    watch.observe(node);
    return () => watch.disconnect();
  }, [tv]);
  const width = item.width && (tv ? item.width * scale : item.width);
  return <TableRoot ref={box} screen={tv || screen === "phone" ? screen : "gm"} className="lib-stage" data-case={item.id} data-screen={screen}
    data-bare={bare || undefined} style={tv ? { "--tb-tv": scale } as CSSProperties : undefined}>
    <Guard>{width ? <div className="lib-block" style={{ width }}>{item.render()}</div> : item.render()}</Guard>
  </TableRoot>;
}

function Library() {
  const [place, setPlace] = useState(read);
  const [found, setFound] = useState<Found>();
  const { area } = place;
  useEffect(() => {
    let current = true;
    load[area]().then(({ cases }) => { if (current) setFound({ area, cases }); }, error => {
      console.error(error);
      if (current) setFound({ area, cases: [], failed: true });
    });
    return () => { current = false; };
  }, [area]);
  useEffect(() => {
    const update = () => setPlace(read());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  function open(next: Partial<Place>) {
    const to = { ...place, screen: null, ...next };
    history.replaceState(null, "", address(to));
    setPlace(to);
    window.scrollTo(0, 0);
  }

  const cases = found?.area === area ? found.cases : undefined;
  const index = Math.max(0, cases?.findIndex(item => item.id === place.id) ?? 0), item = cases?.[index];
  const on = item?.on ?? ["gm"], screen = on.find(name => name === place.screen) ?? on[0];
  const failed = found?.area === area && found.failed;
  const stage = item ? <Stage key={`${area} ${item.id} ${screen}`} item={item} screen={screen}/>
    : failed ? <p role="alert" className="lib-note" data-library-error="">Область не загрузилась, причина в консоли.</p>
    : cases && <p className="lib-note" data-library-empty="">Примеров нет.</p>;
  if (bare) return stage;

  return <main className="lib">
    <header className="lib-head">
      <h1>Экраны ГМа и ТВ</h1>
      <SelectField aria-label="Область" value={area} onChange={event => open({ area: event.target.value as Area, id: "" })}>
        {Object.entries(areas).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </SelectField>
      <SelectField aria-label="Пример" value={item?.id ?? ""} disabled={!item} onChange={event => open({ id: event.target.value })}>
        {cases?.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
      </SelectField>
      <Button variant="secondary" disabled={!cases || index === 0} onClick={() => open({ id: cases![index - 1].id })}><Sign id="back" size={18}/>Назад</Button>
      <Button variant="secondary" disabled={!cases || index >= cases.length - 1} onClick={() => open({ id: cases![index + 1].id })}>Дальше<Sign id="forward" size={18}/></Button>
      {on.length > 1 && <Segmented label="Экран" value={screen} options={on.map(value => ({ value, label: screens[value] }))}
        onChange={value => open({ screen: value })}/>}
    </header>
    {item && <section className="lib-about">
      <h2 aria-live="polite">{item.title}</h2>
      <p>{item.summary}</p>
      <a href={address({ area, id: item.id, screen }).replace("#", "&bare=1#")}>Только пример, на всю страницу</a>
    </section>}
    {stage}
  </main>;
}

createRoot(document.getElementById("root")!).render(<Library/>);
