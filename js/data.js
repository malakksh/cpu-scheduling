/* ============================================================
 * data.js — State and data layer
 * Algorithm metadata, preset examples, colour palette, the
 * application state factory and input validation.
 * No DOM access.
 * ============================================================ */
"use strict";

const CPULab = { data: {}, calc: {}, engine: {}, algorithms: {}, compare: {}, ui: {} };

(function (data) {
  const ALGORITHMS = [
    { key: "fcfs", name: "FCFS", full: "First Come, First Served", type: "Non-preemptive", usesPriority: false,
      description: "Processes run in arrival order and keep the CPU until they finish. Equal arrivals keep input order." },
    { key: "sjf", name: "SJF", full: "Shortest Job First", type: "Non-preemptive", usesPriority: false,
      description: "When the CPU is free, the arrived process with the smallest burst time runs to completion." },
    { key: "srtf", name: "SRTF", full: "Shortest Remaining Time First", type: "Preemptive", usesPriority: false,
      description: "The process with the least remaining time always runs. A strictly shorter arrival preempts it." },
    { key: "priorityNP", name: "Priority — Non-Preemptive", short: "Priority NP", full: "Priority Scheduling (Non-Preemptive)", type: "Non-preemptive", usesPriority: true,
      description: "Smaller number = higher priority. Chosen when the CPU is free and never interrupted." },
    { key: "priorityP", name: "Priority — Preemptive", short: "Priority P", full: "Priority Scheduling (Preemptive)", type: "Preemptive", usesPriority: true,
      description: "Smaller number = higher priority. A strictly higher-priority arrival takes the CPU at once." },
    { key: "rr", name: "Round Robin", short: "RR", full: "Round Robin", type: "Time-sliced", usesPriority: false, usesQuantum: true,
      description: "A FIFO ready queue. Each process runs for at most one time quantum, then rejoins the back of the queue." }
  ];

  // [arrival, burst, priority]
  const PRESETS = [
    { title: "Example 1", note: "FCFS · convoy effect", algo: "fcfs", processes: [[0, 24, 1], [0, 3, 1], [0, 3, 1]] },
    { title: "Example 2", note: "SJF · same arrival", algo: "sjf", processes: [[0, 6, 1], [0, 8, 1], [0, 7, 1], [0, 3, 1]] },
    { title: "Example 3", note: "SRTF · preemption", algo: "srtf", processes: [[0, 8, 1], [1, 4, 1], [2, 9, 1], [3, 5, 1]] },
    { title: "Example 4", note: "Priority (non-preemptive)", algo: "priorityNP", processes: [[0, 7, 3], [2, 4, 1], [4, 1, 4], [5, 4, 2], [6, 3, 5]] },
    { title: "Example 5", note: "Priority (preemptive)", algo: "priorityP", processes: [[0, 5, 3], [1, 3, 1], [2, 4, 4], [3, 2, 2]] },
    { title: "Example 6", note: "Round Robin · q = 3", algo: "rr", quantum: 3, processes: [[0, 5, 1], [1, 4, 1], [2, 2, 1], [4, 1, 1]] },
    { title: "Example 7", note: "Round Robin · q = 2 · 5 processes", algo: "rr", quantum: 2, processes: [[0, 7, 1], [0, 9, 1], [5, 11, 1], [7, 7, 1], [7, 4, 1]] }
  ];

  const COLORS = ["#3b82f6", "#14b8a6", "#f97316", "#a855f7", "#ef4444", "#06b6d4", "#84cc16", "#ec4899", "#6366f1", "#eab308"];

  const LIMITS = { maxProcesses: 20, maxArrival: 999, maxBurst: 99, maxPriority: 99, maxQuantum: 99 };

  function getAlgorithm(key) {
    return ALGORITHMS.find(a => a.key === key) || ALGORITHMS[0];
  }

  function createState() {
    return { algo: "fcfs", quantum: "2", processes: [], loadedPreset: null };
  }

  function processId(index) {
    return "P" + (index + 1);
  }

  function presetProcesses(preset) {
    return preset.processes.map(([arrival, burst, priority], i) => ({
      id: processId(i), arrival: String(arrival), burst: String(burst), priority: String(priority)
    }));
  }

  // ---- Validation ----------------------------------------------------------
  const WHOLE = /^-?\d+$/;

  function parseWhole(raw) {
    const text = String(raw ?? "").trim();
    if (text === "") return { empty: true };
    if (!WHOLE.test(text)) return { invalid: true };
    return { value: Number(text) };
  }

  function checkField(raw, label, min, max) {
    const parsed = parseWhole(raw);
    if (parsed.empty) return { error: `${label} is required.` };
    if (parsed.invalid) return { error: `${label} must be a whole number.` };
    if (parsed.value < min) return { error: `${label} must be ${min === 0 ? "0 or more" : "at least " + min}.` };
    if (parsed.value > max) return { error: `${label} must be ${max} or less.` };
    return { value: parsed.value };
  }

  /**
   * Validates the raw process rows.
   * @param {Array} rows raw rows from state.processes (string values)
   * @param {boolean} needPriority whether priority must be valid
   * @returns {{processes: Array, errors: string[], fieldErrors: Object, priorityValid: boolean}}
   */
  function validateProcesses(rows, needPriority) {
    const errors = [], fieldErrors = {}, processes = [];
    let priorityValid = true;
    if (!Array.isArray(rows) || rows.length === 0) {
      errors.push("Add at least one process.");
      return { processes, errors, fieldErrors, priorityValid: false };
    }
    if (rows.length > LIMITS.maxProcesses) errors.push(`Use at most ${LIMITS.maxProcesses} processes.`);

    const seen = new Set();
    rows.forEach((row, i) => {
      if (seen.has(row.id)) errors.push(`${row.id}: duplicate process ID.`);
      seen.add(row.id);

      const arrival = checkField(row.arrival, "Arrival time", 0, LIMITS.maxArrival);
      const burst = checkField(row.burst, "Burst time", 1, LIMITS.maxBurst);
      const priority = checkField(row.priority, "Priority", 0, LIMITS.maxPriority);
      if (priority.error) priorityValid = false;

      const rowErrors = [["arrival", arrival], ["burst", burst]];
      if (needPriority) rowErrors.push(["priority", priority]);
      rowErrors.forEach(([field, result]) => {
        if (result.error) {
          fieldErrors[`${i}:${field}`] = result.error;
          errors.push(`${row.id}: ${result.error}`);
        }
      });
      processes.push({ id: row.id, arrival: arrival.value, burst: burst.value, priority: priority.error ? null : priority.value });
    });
    return { processes: errors.length ? [] : processes, errors, fieldErrors, priorityValid };
  }

  function validateQuantum(raw) {
    const result = checkField(raw, "Time quantum", 1, LIMITS.maxQuantum);
    return result.error ? { error: result.error } : { value: result.value };
  }

  Object.assign(data, {
    ALGORITHMS, PRESETS, COLORS, LIMITS,
    getAlgorithm, createState, processId, presetProcesses, validateProcesses, validateQuantum
  });
})(CPULab.data);
