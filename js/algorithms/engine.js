/* ============================================================
 * engine.js — Scheduling engine
 * One time unit per loop, shared by FCFS, SJF, SRTF and both
 * Priority algorithms (strategy: each supplies a key function).
 * Also the algorithm registry and run(). Zero DOM access.
 * ============================================================ */
"use strict";

(function (engine, calc) {
  const registry = {};

  /** Ready = arrived and unfinished, best first. Ties: key, arrival, input order. */
  function readyQueue(list, time, key) {
    return list
      .filter(p => p.arrival <= time && p.remaining > 0)
      .sort((a, b) => (key(a) - key(b)) || (a.arrival - b.arrival) || (a.index - b.index));
  }

  /** Keeps the running process unless preemptive and a strictly better one is ready. */
  function choose(ready, current, key, preemptive) {
    const best = ready.length ? ready[0] : null;
    if (best && current && current.remaining > 0) {
      if (!preemptive || key(current) <= key(best)) return current;
    }
    return best;
  }

  function describeTransition(list, prevPid, time, lastDecision) {
    let event = "";
    if (prevPid && prevPid !== "Idle") {
      const prev = list.find(p => p.id === prevPid);
      event += prev.remaining === 0
        ? `${prevPid} finished at t = ${time}. `
        : `${prevPid} preempted at t = ${time} (remaining ${prev.remaining}). `;
    }
    if (prevPid === "Idle") event += "CPU was idle. ";
    const arrived = list
      .filter(p => (prevPid === null ? p.arrival <= time : p.arrival > lastDecision && p.arrival <= time))
      .map(p => p.id);
    if (arrived.length) event += `Arrived: ${arrived.join(", ")}. `;
    return event;
  }

  function describeChoice(chosen, ready, key, info) {
    if (!chosen) return { event: "No process is ready, so the CPU is idle.", why: "The ready queue is empty." };
    const why = ready.length > 1
      ? `Compared ${info.label}: ${ready.map(p => `${p.id}=${key(p)}`).join(", ")} → ${chosen.id} has the ${info.rule}.`
      : `${chosen.id} is the only ready process.`;
    return { event: `${chosen.id} starts running.`, why };
  }

  function closeStep(step, time) {
    if (!step) return;
    step.end = time;
    step.remaining = step.proc ? step.proc.remaining : null;
    delete step.proc;
  }

  /**
   * @param {Array} processes validated input {id, arrival, burst, priority}
   * @param {Function} key smaller value = scheduled first
   * @param {boolean} preemptive re-check the choice every time unit
   * @param {{label:string, rule:string, short:string}} info wording for the step log
   */
  function simulate(processes, key, preemptive, info) {
    const list = calc.makeCopies(processes);
    const gantt = [], steps = [], completion = {};
    let time = 0, done = 0, current = null, prevPid = null, step = null, lastDecision = 0;

    while (done < list.length) {
      const ready = readyQueue(list, time, key);
      const chosen = choose(ready, current, key, preemptive);
      const pid = chosen ? chosen.id : "Idle";

      if (pid !== prevPid) {
        closeStep(step, time);
        const lead = describeTransition(list, prevPid, time, lastDecision);
        const choice = describeChoice(chosen, ready, key, info);
        step = {
          start: time, end: time, proc: chosen, running: pid, remaining: null,
          queue: ready.filter(p => p !== chosen).map(p => ({ id: p.id, note: `${info.short} ${key(p)}` })),
          event: lead + choice.event, why: choice.why
        };
        steps.push(step);
        lastDecision = time;
      }

      if (chosen) {
        chosen.remaining -= 1;
        calc.addToGantt(gantt, pid, time, time + 1);
        if (chosen.remaining === 0) { completion[pid] = time + 1; done += 1; }
      } else {
        calc.addToGantt(gantt, "Idle", time, time + 1);
      }
      current = chosen; prevPid = pid; time += 1;
    }
    closeStep(step, time);
    return { gantt, steps, completion };
  }

  function register(key, fn) { registry[key] = fn; }

  /**
   * Runs one algorithm and returns the full, UI-ready result.
   * @returns {{gantt, steps, completion, rows, avgWT, avgTAT, makespan, idleTime, utilization, order}}
   */
  function run(key, processes, options = {}) {
    const fn = registry[key];
    if (!fn) throw new Error(`Unknown algorithm: ${key}`);
    return calc.finishResult(processes, fn(processes, options));
  }

  Object.assign(engine, { simulate, register, run, readyQueue });
})(CPULab.engine, CPULab.calc);
