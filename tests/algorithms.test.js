/* Run with:  node tests/algorithms.test.js
 * Loads the engine files in browser order (no DOM) and checks:
 *  1. the 7 preset exercises against hand-worked answers
 *  2. edge cases (idle CPU, ties, single process, RR arrivals)
 *  3. invariants + an independent reference implementation on random inputs */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

const root = path.join(__dirname, "..", "js");
const files = ["data.js", "calculations.js", "algorithms/engine.js", "algorithms/fcfs.js", "algorithms/sjf.js",
  "algorithms/srtf.js", "algorithms/priorityNonPreemptive.js", "algorithms/priorityPreemptive.js", "algorithms/roundRobin.js"];
const context = vm.createContext({});          // no window, no document
vm.runInContext(files.map(f => fs.readFileSync(path.join(root, f), "utf8")).join("\n") + "\nthis.CPULab = CPULab;", context);
const { CPULab } = context;
const run = (algo, procs, quantum) => CPULab.engine.run(algo, procs, { quantum });

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else { failed += 1; console.log("FAIL", name, detail ?? ""); }
}
const P = rows => rows.map(([a, b, pr = 1], i) => ({ id: "P" + (i + 1), arrival: a, burst: b, priority: pr }));
const ganttStr = r => r.gantt.map(s => `${s.pid}:${s.start}-${s.end}`).join(" ");
const cts = r => r.rows.map(x => x.ct);

// ---- 1. preset exercises (hand-worked) ------------------------------------
const expected = [
  { algo: "fcfs", ct: [24, 27, 30], wt: 17, tat: 27 },
  { algo: "sjf", ct: [9, 24, 16, 3], wt: 7, tat: 13 },
  { algo: "srtf", ct: [17, 5, 26, 10], wt: 6.5, tat: 13 },
  { algo: "priorityNP", ct: [7, 11, 16, 15, 19], wt: 6.4, tat: 10.2 },
  { algo: "priorityP", ct: [10, 4, 14, 6], wt: 3.5, tat: 7 },
  { algo: "rr", q: 3, ct: [10, 12, 8, 11], wt: 5.5, tat: 8.5 },
  { algo: "rr", q: 2, ct: [21, 32, 38, 35, 25], wt: 18.8, tat: 26.4 }
];
CPULab.data.PRESETS.forEach((preset, i) => {
  const e = expected[i];
  const r = run(preset.algo, P(preset.processes), preset.quantum);
  check(`preset ${i + 1} algo`, preset.algo === e.algo);
  check(`preset ${i + 1} CT`, JSON.stringify(cts(r)) === JSON.stringify(e.ct), `${cts(r)} vs ${e.ct}`);
  check(`preset ${i + 1} avgWT`, Math.abs(r.avgWT - e.wt) < 1e-9, r.avgWT);
  check(`preset ${i + 1} avgTAT`, Math.abs(r.avgTAT - e.tat) < 1e-9, r.avgTAT);
});

// ---- 2. edge cases --------------------------------------------------------
{ // idle gap in the middle and at the start
  const r = run("fcfs", P([[2, 2], [7, 3]]));
  check("idle gantt", ganttStr(r) === "Idle:0-2 P1:2-4 Idle:4-7 P2:7-10", ganttStr(r));
  check("idle time", r.idleTime === 5 && r.makespan === 10 && Math.abs(r.utilization - 0.5) < 1e-9);
  check("idle WT", r.rows.every(x => x.wt === 0));
}
{ const r = run("rr", P([[0, 1], [4, 2]]), 2);
  check("rr idle", ganttStr(r) === "P1:0-1 Idle:1-4 P2:4-6", ganttStr(r)); }
for (const algo of ["fcfs", "sjf", "srtf", "priorityNP", "priorityP", "rr"]) {
  const r = run(algo, P([[3, 4, 2]]), 2);
  check(`single ${algo}`, r.rows[0].ct === 7 && r.rows[0].wt === 0 && r.rows[0].tat === 4, ganttStr(r));
}
{ // equal bursts → arrival, then input order
  const r = run("sjf", P([[0, 3], [0, 3], [0, 2]]));
  check("sjf ties", ganttStr(r) === "P3:0-2 P1:2-5 P2:5-8", ganttStr(r)); }
{ // SRTF: equal remaining does not preempt
  const r = run("srtf", P([[0, 4], [2, 2]]));
  check("srtf no preempt on tie", ganttStr(r) === "P1:0-4 P2:4-6", ganttStr(r)); }
{ // SRTF: strictly shorter preempts
  const r = run("srtf", P([[0, 5], [1, 2]]));
  check("srtf preempt", ganttStr(r) === "P1:0-1 P2:1-3 P1:3-7", ganttStr(r)); }
{ // equal priorities → arrival, then input order
  const r = run("priorityNP", P([[0, 2, 2], [0, 2, 2], [1, 1, 1]]));
  check("priority NP ties", ganttStr(r) === "P1:0-2 P3:2-3 P2:3-5", ganttStr(r)); }
{ const r = run("priorityP", P([[0, 3, 2], [1, 2, 2], [1, 1, 1]]));
  check("priority P equal no preempt", ganttStr(r) === "P1:0-1 P3:1-2 P1:2-4 P2:4-6", ganttStr(r)); }
{ // RR: arrival during a slice joins before the preempted process
  const r = run("rr", P([[0, 4], [1, 2]]), 2);
  check("rr arrival order", ganttStr(r) === "P1:0-2 P2:2-4 P1:4-6", ganttStr(r)); }
{ // RR: different quantum values change the schedule
  const a = run("rr", P([[0, 5], [0, 5]]), 1), b = run("rr", P([[0, 5], [0, 5]]), 5);
  check("rr q=1", a.gantt.length === 10); check("rr q=5", ganttStr(b) === "P1:0-5 P2:5-10", ganttStr(b)); }
{ // RR quantum larger than every burst behaves like FCFS
  const procs = P([[0, 3], [1, 2], [2, 4]]);
  check("rr big q = fcfs", JSON.stringify(cts(run("rr", procs, 10))) === JSON.stringify(cts(run("fcfs", procs)))); }
{ let threw = false; try { run("rr", P([[0, 1]]), 0); } catch (e) { threw = true; }
  check("rr rejects q=0", threw); }
{ // input is never mutated
  const procs = P([[0, 5], [1, 3]]); const before = JSON.stringify(procs);
  ["fcfs", "sjf", "srtf", "priorityNP", "priorityP", "rr"].forEach(a => run(a, procs, 2));
  check("input untouched", JSON.stringify(procs) === before); }

// ---- 3. validation --------------------------------------------------------
{ const v = CPULab.data.validateProcesses([{ id: "P1", arrival: "", burst: "0", priority: "x" }], true);
  check("validation errors", v.errors.length === 3 && Object.keys(v.fieldErrors).length === 3 && v.processes.length === 0, v.errors);
  const ok = CPULab.data.validateProcesses([{ id: "P1", arrival: "0", burst: "3", priority: "" }], false);
  check("priority optional", ok.errors.length === 0 && ok.priorityValid === false);
  check("decimal rejected", CPULab.data.validateProcesses([{ id: "P1", arrival: "1.5", burst: "2", priority: "1" }], false).errors.length === 1);
  check("quantum 0", !!CPULab.data.validateQuantum("0").error);
  check("quantum 3", CPULab.data.validateQuantum(" 3 ").value === 3);
  check("empty list", CPULab.data.validateProcesses([], false).errors.length === 1); }

// ---- 4. independent reference + invariants on random inputs ---------------
function reference(algo, procs, q) {
  const ps = procs.map((p, i) => ({ ...p, rem: p.burst, i }));
  const ct = {}; let t = 0;
  if (algo === "rr") {
    const order = [...ps].sort((a, b) => a.arrival - b.arrival || a.i - b.i);
    const queue = []; let k = 0;
    const admit = upTo => { while (k < order.length && order[k].arrival <= upTo) queue.push(order[k++]); };
    while (Object.keys(ct).length < ps.length) {
      admit(t);
      if (!queue.length) { t = order[k].arrival; continue; }
      const p = queue.shift(), s = Math.min(q, p.rem);
      t += s; p.rem -= s; admit(t);
      if (p.rem) queue.push(p); else ct[p.id] = t;
    }
    return ps.map(p => ct[p.id]);
  }
  const keyOf = { fcfs: p => p.arrival, sjf: p => p.burst, srtf: p => p.rem, priorityNP: p => p.priority, priorityP: p => p.priority }[algo];
  const pre = algo === "srtf" || algo === "priorityP";
  let cur = null;
  const better = (a, b) => keyOf(a) - keyOf(b) || a.arrival - b.arrival || a.i - b.i;
  while (Object.keys(ct).length < ps.length) {
    const ready = ps.filter(p => p.arrival <= t && p.rem > 0);
    if (!ready.length) { t += 1; cur = null; continue; }
    const best = ready.reduce((m, p) => (better(p, m) < 0 ? p : m));
    if (!cur || cur.rem === 0 || (pre && keyOf(best) < keyOf(cur))) cur = best;
    cur.rem -= 1; t += 1;
    if (cur.rem === 0) ct[cur.id] = t;
  }
  return ps.map(p => ct[p.id]);
}

let seed = 12345;
const rand = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
for (let trial = 0; trial < 600; trial += 1) {
  const n = 1 + rand(8);
  const procs = P(Array.from({ length: n }, () => [rand(12), 1 + rand(9), rand(5)]));
  const q = 1 + rand(5);
  for (const algo of ["fcfs", "sjf", "srtf", "priorityNP", "priorityP", "rr"]) {
    const r = run(algo, procs, q), label = `${algo} #${trial}`;
    const ref = reference(algo, procs, q);
    check(`${label} matches reference`, JSON.stringify(cts(r)) === JSON.stringify(ref), `${cts(r)} vs ${ref} ${JSON.stringify(procs)} q=${q}`);
    // contiguous timeline from 0
    check(`${label} contiguous`, r.gantt.every((s, i) => (i === 0 ? s.start === 0 : s.start === r.gantt[i - 1].end) && s.end > s.start));
    procs.forEach(p => {
      const segs = r.gantt.filter(s => s.pid === p.id);
      const ran = segs.reduce((sum, s) => sum + s.end - s.start, 0);
      check(`${label} ${p.id} runs its burst`, ran === p.burst);
      check(`${label} ${p.id} not before arrival`, segs[0].start >= p.arrival);
      check(`${label} ${p.id} CT = last slice`, segs[segs.length - 1].end === r.completion[p.id]);
      if (["fcfs", "sjf", "priorityNP"].includes(algo)) check(`${label} ${p.id} runs once`, segs.length === 1);
    });
    check(`${label} no negative WT`, r.rows.every(x => x.wt >= 0 && x.tat === x.ct - x.arrival && x.wt === x.tat - x.burst));
    check(`${label} steps cover timeline`, r.steps[0].start === 0 && r.steps[r.steps.length - 1].end === r.makespan);
  }
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
