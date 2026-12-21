// Render a character's priority reactions before companion and opportunity
// attacks. Each reaction belongs to one list, even with a second class.
export const flashKey="artificer-flash-of-genius";
export const flashStockId="flash-of-genius";
export type ReactionSet={ priority:boolean; includes:(id:string)=>boolean };

function prioritize(...ids:string[]): {first:ReactionSet;rest:ReactionSet} {
  return {
    first:{priority:true,includes:id=>ids.includes(id)},
    rest:{priority:false,includes:id=>!ids.includes(id)},
  };
}

export const inventorReactions={
  actions:prioritize(flashKey),
  spells:prioritize("shield"),
};
