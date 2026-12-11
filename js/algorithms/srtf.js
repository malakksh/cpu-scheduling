/* srtf.js — Shortest Remaining Time First (preemptive SJF), re-checked every time unit. */
"use strict";
CPULab.engine.register("srtf", processes =>
  CPULab.engine.simulate(processes, p => p.remaining, true, { label: "remaining times", rule: "smallest remaining time", short: "rem" }));
