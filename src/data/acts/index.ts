// All ability-card markup, merged. Each batch file owns its keys; a key defined twice is a test failure.
import type { ActMap } from "../../rules/acts";
import { UA } from "./ua";
import { CORE } from "./core";
import { CLASSES_A } from "./classes-a";
import { CLASSES_B } from "./classes-b";
import { TCE } from "./tce";
import { TCE_B } from "./tce-b";
import { XGE_SCAG } from "./xge-scag";
import { FEATS_RACES } from "./feats-races";

export const ACT_BATCHES: Record<string, ActMap> = { ua: UA, core: CORE, "classes-a": CLASSES_A, "classes-b": CLASSES_B, tce: TCE, "tce-b": TCE_B, "xge-scag": XGE_SCAG, "feats-races": FEATS_RACES };

export const ACTS: ActMap = Object.assign({}, ...Object.values(ACT_BATCHES));