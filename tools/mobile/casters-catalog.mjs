import { spawnSync } from "node:child_process";
const result = spawnSync(process.execPath, ["node_modules/vitest/vitest.mjs","run","tools/mobile/casters-catalog.test.mjs","--maxWorkers=1"], {
  env:{ ...process.env,SPELL_CORPUS:"1" }, stdio:"inherit",
});
process.exitCode=result.status ?? 1;
