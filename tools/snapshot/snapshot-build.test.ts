import { expect, it } from "vitest";
import { installPage } from "./dom";
import { freeze } from "./freeze";

// Обе сборки в одном процессе. Вторая должна воспроизвести первую целиком,
// даже если каталог успел измениться с тех пор, как записали прежних героев.
it("builds the same heroes twice", async () => {
  const unfreeze = freeze();
  try {
    installPage();
    const { heroes } = await import("./program");
    const first = JSON.stringify(heroes());
    expect(JSON.stringify(heroes())).toBe(first);
  } finally { unfreeze(); }
}, 600_000);
