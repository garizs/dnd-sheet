import { Button } from "./Button";
import { Art } from "../Art";
import { EffectsPreview, Facts, type EffectPart, type FactList } from "./Mechanics";
import { compactTitle } from "./TitleText";
import "./FeatureTile.css";

interface Props {
  id:string; art:string; title:string; onInfo:()=>void;
  effects?:readonly EffectPart[]; detail?:FactList; reason?:string|null; remaining?:number;
}
/** A permanent benefit is read directly. It has no spend or action button. */
export function FeatureTile({id,art,title,effects,detail,reason,remaining=0,onInfo}:Props) {
  return <Button type="button" className="aa-tile" data-mechanic="passive" data-kind="feature"
    data-ability={id} aria-haspopup="dialog" onClick={onInfo} onLongPress={onInfo}>
    {art && <Art art={art} size={42}/>}
    <b>{compactTitle(title)}</b>
    {!!effects?.length && !reason && <EffectsPreview parts={effects}/>}
    <Facts items={reason ? {kind:"warning",text:reason} : detail}/>
    {remaining>0 && <span className="aa-unmet">Выбрать ещё {remaining}</span>}
  </Button>;
}
