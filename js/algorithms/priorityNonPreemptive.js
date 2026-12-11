/* priorityNonPreemptive.js — smaller number = higher priority; chosen when the CPU is free, never interrupted. */
"use strict";
CPULab.engine.register("priorityNP", processes =>
  CPULab.engine.simulate(processes, p => p.priority, false, { label: "priorities", rule: "highest priority (smallest number)", short: "pri" }));
