/* fcfs.js — First Come, First Served (non-preemptive): earliest arrival first. */
"use strict";
CPULab.engine.register("fcfs", processes =>
  CPULab.engine.simulate(processes, p => p.arrival, false, { label: "arrival times", rule: "earliest arrival", short: "arr" }));
