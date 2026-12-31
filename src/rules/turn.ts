/** Только форма очереди v1 для чтения сохранённых листов. */
export interface Turn {
  revelation?: { form: string; rounds: number };
  action?: string | null; bonus?: string | null; reaction?: string | null;
  attacks?: number; extraActions?: number; limited?: boolean;
  pool?: { label: string; left: number; kind?: "unarmed" } | null;
  spells?: { economy: "action" | "bonus" | "reaction" | "free" | "none" | "passive"; level: number }[];
  outsideTurn?: boolean; once?: Record<string, number>;
}
