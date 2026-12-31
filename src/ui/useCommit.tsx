import { useEffect, useRef, useState } from "react";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import type { Character } from "../rules/character";
import { useStore } from "../state/store";
import { useTable } from "../table/bridge";

/** Changes the hero at the table. Undefined: accepted, a string: why not. The change may run again on a later version of the hero. */
export type CommitHero = (mutate: (x: Character) => void) => Promise<string | undefined>;

/** Sends a change and answers what to tell the player. The change returns false when it no longer fits the hero:
 * the table has accepted nothing then. Only the last run counts, the earlier ones were refused. */
export async function commitHero(commit: CommitHero, change: (x: Character) => boolean, unfit: string): Promise<string | undefined> {
  let fits = false;
  try {
    const problem = await commit(x => { fits = change(x); });
    return problem ?? (fits ? undefined : unfit);
  } catch {
    return "Не удалось сохранить, повторите";
  }
}

/** A window that changes the hero at the table waits for the answer. A refusal is shown in it, and nothing chosen is lost. */
export function useCommit(commit: CommitHero | undefined) {
  const [pending, setPending] = useState(false);
  const [refusal, setRefusal] = useState("");
  const sent = useRef(false), open = useRef(false), note = useRef<HTMLDivElement>(null);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);
  // «Нет связи» is no longer true once the table answers.
  const live = useTable()?.status === "connected";
  useEffect(() => { if (live) setRefusal(""); }, [live]);
  useEffect(() => { if (refusal) note.current?.scrollIntoView({ block: "nearest" }); }, [refusal]);
  const send = (change: (x: Character) => boolean, unfit: string, done: () => void) => {
    if (!commit || sent.current) return;
    sent.current = true;
    setPending(true);
    setRefusal("");
    void commitHero(commit, change, unfit).then(problem => {
      // The window may stay and send one more change: whatever comes of this one, it is over.
      sent.current = false;
      setPending(false);
      if (problem === undefined) return done();
      if (open.current) setRefusal(problem);
      else useStore.getState().notify({ text: problem });
    });
  };
  const status = pending ? <SystemMessage className="info-box">Ждём ответа стола…</SystemMessage>
    : refusal ? <SystemMessage className="warn-box" role="alert" ref={note}>{refusal}</SystemMessage> : null;
  return { pending, status, send, forget: () => setRefusal("") };
}
