/* ============================================================
 * comparison.js — Controller helper
 * Runs every algorithm on the SAME validated input and ranks
 * them by average waiting time. No DOM access.
 * ============================================================ */
"use strict";

(function (compare, data, engine) {
  /**
   * @param {Array} processes validated processes (never mutated)
   * @param {{quantum:number|null, priorityValid:boolean}} options
   * @returns {{entries:Array, skipped:Array}} entries sorted by avgWT, ties by avgTAT then list order
   */
  function compareAll(processes, options) {
    const entries = [], skipped = [];
    data.ALGORITHMS.forEach((algo, order) => {
      if (algo.usesPriority && !options.priorityValid) {
        skipped.push({ key: algo.key, reason: "some priorities are empty or invalid" });
        return;
      }
      if (algo.usesQuantum && !options.quantum) {
        skipped.push({ key: algo.key, reason: "the time quantum is invalid" });
        return;
      }
      const copy = processes.map(p => ({ ...p }));
      const result = engine.run(algo.key, copy, { quantum: options.quantum });
      entries.push({ key: algo.key, order, avgWT: result.avgWT, avgTAT: result.avgTAT });
    });

    entries.sort((a, b) => (a.avgWT - b.avgWT) || (a.avgTAT - b.avgTAT) || (a.order - b.order));
    const best = entries.length ? entries[0].avgWT : null;
    entries.forEach((e, i) => {
      e.rank = i > 0 && Math.abs(e.avgWT - entries[i - 1].avgWT) < 1e-9 ? entries[i - 1].rank : i + 1;
      e.best = Math.abs(e.avgWT - best) < 1e-9;
    });
    return { entries, skipped };
  }

  compare.compareAll = compareAll;
})(CPULab.compare, CPULab.data, CPULab.engine);
