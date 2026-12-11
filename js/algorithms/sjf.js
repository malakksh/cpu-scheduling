/* sjf.js — Shortest Job First (non-preemptive): smallest burst time when the CPU is free. */
"use strict";
CPULab.engine.register("sjf", processes =>
  CPULab.engine.simulate(processes, p => p.burst, false, { label: "burst times", rule: "shortest burst time", short: "burst" }));
