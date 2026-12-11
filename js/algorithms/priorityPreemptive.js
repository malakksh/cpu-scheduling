/* priorityPreemptive.js — smaller number = higher priority; a strictly higher-priority arrival preempts. */
"use strict";
CPULab.engine.register("priorityP", processes =>
  CPULab.engine.simulate(processes, p => p.priority, true, { label: "priorities", rule: "highest priority (smallest number)", short: "pri" }));
