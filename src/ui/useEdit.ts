import { useEffect, useRef, useState } from "react";
import type { Character } from "../rules/character";
import { runEdit, useStore } from "../state/store";

/** An edit whose window has to know what has come of it. One at a time: at the table `pending` keeps the button busy until
 * the answer. `done` hears what the edit has decided on the hero it has really changed. After a refusal it is not called:
 * the window stays as it is, and the reason stands at the button by itself, see Refusal. */
export function useEdit(id: string) {
  const [pending, setPending] = useState(false);
  const sent = useRef(false), open = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);
  const edit = <T>(change: (x: Character) => T, label: string | undefined, done: (made: T) => void) => {
    if (sent.current) return;
    if (useStore.getState().seated?.id === id) {
      sent.current = true;
      setPending(true);
    }
    runEdit(id, change, label, outcome => {
      sent.current = false;
      setPending(false);
      // The player has closed the window meanwhile: another one may stand in its place.
      if (open.current && outcome.refusal === undefined) done(outcome.made);
    });
  };
  return { pending, edit };
}
