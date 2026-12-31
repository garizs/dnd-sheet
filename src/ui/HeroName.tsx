import { TextField } from "@garizs/dnd-ui/Fields";
import { nameProblem, tableName } from "../rules/character";
import { useTable } from "../table/bridge";

/** The name of the hero. On a page of the table its limit stands by the field, before the way in asks for it.
 * Nothing is cut off: the player shortens the name himself. */
export function HeroName({ label, value, placeholder, change }: {
  label: string; value: string; placeholder?: string; change(name: string): void;
}) {
  const table = useTable(), limited = !!table?.GameImport || !!table?.seated, problem = limited ? nameProblem(value) : undefined;
  return <>
    <label>{label}</label>
    <TextField aria-label={label} value={value} placeholder={placeholder} onValueChange={change} error={problem}
      help={limited && !problem ? `Имя для стола — до ${tableName} букв` : undefined} />
  </>;
}
