/* ============================================================
 * calculations.js — shared helpers for the engine and the
 * metrics: CT, TAT, WT, averages, CPU utilisation.
 * No DOM access.
 * ============================================================ */
"use strict";

(function (calc) {
  /** Working copies so a simulation never mutates the caller's input. */
  function makeCopies(processes) {
    return processes.map((p, index) => ({
      id: p.id, arrival: p.arrival, burst: p.burst, priority: p.priority, remaining: p.burst, index
    }));
  }

  /** Appends a slice, merging it with the previous one when it continues the same process. */
  function addToGantt(gantt, pid, start, end) {
    const last = gantt[gantt.length - 1];
    if (last && last.pid === pid && last.end === start) last.end = end;
    else gantt.push({ pid, start, end });
  }

  function average(values) {
    return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0;
  }

  /** Execution order without idle slices, e.g. ["P1", "P2", "P1"]. */
  function executionOrder(gantt) {
    return gantt.filter(s => s.pid !== "Idle").map(s => s.pid);
  }

  /**
   * Adds result rows and summary metrics to a raw simulation.
   * TAT = CT − AT, WT = TAT − BT.
   */
  function finishResult(processes, sim) {
    const rows = processes.map(p => {
      const ct = sim.completion[p.id];
      const tat = ct - p.arrival;
      return { id: p.id, arrival: p.arrival, burst: p.burst, priority: p.priority, ct, tat, wt: tat - p.burst };
    });
    const start = sim.gantt.length ? sim.gantt[0].start : 0;
    const end = sim.gantt.length ? sim.gantt[sim.gantt.length - 1].end : 0;
    const idleTime = sim.gantt.filter(s => s.pid === "Idle").reduce((sum, s) => sum + s.end - s.start, 0);
    const busy = end - start - idleTime;
    return Object.assign(sim, {
      rows,
      avgWT: average(rows.map(r => r.wt)),
      avgTAT: average(rows.map(r => r.tat)),
      makespan: end,
      idleTime,
      utilization: end - start > 0 ? busy / (end - start) : 0,
      order: executionOrder(sim.gantt)
    });
  }

  Object.assign(calc, { makeCopies, addToGantt, average, executionOrder, finishResult });
})(CPULab.calc);
