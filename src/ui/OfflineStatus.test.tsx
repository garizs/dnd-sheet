import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TableProvider, type TableBridge } from "../table/bridge";
import { OfflineStatus } from "./OfflineStatus";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("the word about updates and playing offline", () => {
  const pageOfTable = { GameImport: () => null } satisfies TableBridge;
  // An installed sheet that sits at a table: the bridge is there, the way in with a file is not.
  const installed = { seated: true } satisfies TableBridge;
  const shown = (table: TableBridge | null, worker: boolean, secure = true) => {
    vi.stubEnv("DEV", false);
    vi.stubGlobal("isSecureContext", secure);
    vi.stubGlobal("navigator", worker ? { serviceWorker: {} } : {});
    const status = <OfflineStatus />;
    return renderToStaticMarkup(table ? <TableProvider value={table}>{status}</TableProvider> : status);
  };
  it("is not said on a page of the table, whatever its address and browser", () => {
    for (const secure of [false, true]) for (const worker of [false, true])
      expect(shown(pageOfTable, worker, secure)).toBe("");
  });
  it("is said at home when the browser cannot, on plain HTTP too", () => {
    for (const table of [null, installed]) for (const secure of [false, true])
      expect(shown(table, false, secure)).toContain("не поддерживает обновления и игру без сети");
  });
  it("offers updates at home as before, also from a table", () => {
    for (const table of [null, installed]) expect(shown(table, true)).toContain("Проверяем обновления…");
  });
});
