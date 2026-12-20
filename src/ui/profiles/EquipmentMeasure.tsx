import type { ReactNode } from "react";
import { Geometry } from "../library/Geometry";

/** Physical sources of an area use the same scale diagram as the spell reader. */
export function EquipmentMeasure({type,title,children}:{type:"cone"|"sphere"|"circle";title:string;children:ReactNode}) {
  return <Geometry type={type} title={title} physical>{children}</Geometry>;
}
