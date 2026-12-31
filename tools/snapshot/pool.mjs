// A queue of jobs for several threads.
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { Worker } from "node:worker_threads";

export function pool(workerData, size = Math.min(12, Math.max(1, availableParallelism() - 2))) {
  const idle = [], queue = [], waiting = new Map(), all = [];
  let next = 0, broken, loaded;
  /** Places computed while the program was being loaded: constants of the modules. */
  const constants = new Promise(resolve => { loaded = resolve; });
  const feed = () => { while (idle.length && queue.length) idle.pop().postMessage(queue.shift()); };
  const stop = error => { broken = error; for (const w of waiting.values()) w.reject(error); waiting.clear(); };
  for (let i = 0; i < size; i++) {
    const worker = new Worker(join(import.meta.dirname, "worker.mjs"), { workerData });
    worker.on("error", stop);
    worker.on("message", m => {
      idle.push(worker);
      if (m.ready) loaded(m.constants);
      else { waiting.get(m.job)?.resolve(m); waiting.delete(m.job); }
      feed();
    });
    all.push(worker);
  }
  return {
    size, constants,
    /** Calls an exported function of program.ts. `site` is the place to spoil, `short` asks for a digest instead of the answer. */
    call(name, args, options = {}) {
      if (broken) return Promise.reject(broken);
      const job = next++;
      const done = new Promise((resolve, reject) => waiting.set(job, { resolve, reject }));
      queue.push({ job, name, args, ...options });
      feed();
      return done;
    },
    close: () => Promise.all(all.map(w => w.terminate())),
  };
}
