import type { ReactNode } from "react";

/** Render SRD-style text: paragraphs, markdown tables, ***bold***, ### headings, "- " lists */
export function RulesText({ paras }: { paras: string[] | string | null | undefined }) {
  if (!paras) return null;
  const list = Array.isArray(paras) ? paras : [paras];
  const blocks: ReactNode[] = [];
  let table: string[][] = [];
  let bullets: string[] = [];
  const flushTable = () => {
    if (!table.length) return;
    const rows = table.filter((r) => !r.every((c) => /^:?-{2,}:?$/.test(c.trim())));
    blocks.push(
      <table key={`t${blocks.length}`}>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => (i === 0 ? <th key={j}>{inline(c)}</th> : <td key={j}>{inline(c)}</td>))}</tr>
          ))}
        </tbody>
      </table>,
    );
    table = [];
  };
  const flushBullets = () => {
    if (!bullets.length) return;
    blocks.push(<ul key={`u${blocks.length}`}>{bullets.map((b, i) => <li key={i}>{inline(b)}</li>)}</ul>);
    bullets = [];
  };
  for (const para of list) {
    for (const line of para.split("\n")) {
      const t = line.trim();
      if (t.startsWith("|")) {
        flushBullets();
        table.push(t.replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
        continue;
      }
      flushTable();
      if (/^[-•*] /.test(t)) {
        bullets.push(t.slice(2));
        continue;
      }
      flushBullets();
      if (!t) continue;
      if (t.startsWith("#")) blocks.push(<h4 key={blocks.length}>{inline(t.replace(/^#+\s*/, ""))}</h4>);
      else blocks.push(<p key={blocks.length}>{inline(t)}</p>);
    }
  }
  flushTable();
  flushBullets();
  return <div className="rules">{blocks}</div>;
}

function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*\*(.+?)\*\*\*|\*\*(.+?)\*\*|\*(.+?)\*|_(.+?)_/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    if (m[1]) out.push(<b key={out.length}><i>{m[1]}</i></b>);
    else if (m[2]) out.push(<b key={out.length}>{m[2]}</b>);
    else out.push(<i key={out.length}>{m[3] ?? m[4]}</i>);
    last = re.lastIndex;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}
