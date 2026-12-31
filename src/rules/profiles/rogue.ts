export interface RogueProfile {
  initiative:number;
  stage:"first"|"second"|"normal";
  surprised:boolean;
}

export function isRogueProfile(value:unknown):value is RogueProfile {
  if (!value || typeof value!=="object" || Array.isArray(value)) return false;
  const p = value as RogueProfile;
  return Number.isSafeInteger(p.initiative) && ["first","second","normal"].includes(p.stage) &&
    typeof p.surprised==="boolean";
}

