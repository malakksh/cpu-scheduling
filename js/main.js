/* ============================================================
 * main.js — Controller layer
 * Wires user events to actions, validates input, runs the
 * engine and hands plain results to the presentation layer.
 * ============================================================ */
"use strict";

(function (lab) {
  const { data, engine, compare, ui } = lab;
  const state = data.createState();
  let lastRun = null;          // { result, algo } of the latest successful run
  let els;

  // ---- state changes ---------------------------------------------------------
  function selectAlgorithm(key) {
    if (!data.ALGORITHMS.some(a => a.key === key) || key === state.algo) return;
    state.algo = key;
    state.loadedPreset = null;
    ui.renderAlgorithm(state);
    ui.renderInputErrors([], {});
    ui.renderQuantumError("");
    ui.resetOutputs();
    lastRun = null;
  }

  function loadPreset(index) {
    const preset = data.PRESETS[index];
    if (!preset) return;
    state.algo = preset.algo;
    if (preset.quantum) state.quantum = String(preset.quantum);
    state.processes = data.presetProcesses(preset);
    state.loadedPreset = index;
    ui.renderAlgorithm(state);
    ui.renderProcessTable(state);
    ui.renderInputErrors([], {});
    ui.renderQuantumError("");
    ui.resetOutputs();
    ui.resetCompare();
    lastRun = null;
  }

  function renumber() {
    state.processes.forEach((p, i) => { p.id = data.processId(i); });
  }

  function inputsChanged() {
    if (state.loadedPreset !== null) { state.loadedPreset = null; ui.renderSidebar(state); }
    if (lastRun && !lastRun.stale) { lastRun.stale = true; ui.markStale(true); }
  }

  function addProcess() {
    if (state.processes.length >= data.LIMITS.maxProcesses) return;
    const last = state.processes[state.processes.length - 1];
    state.processes.push({ id: "", arrival: last ? last.arrival : "0", burst: "3", priority: "1" });
    renumber();
    ui.renderProcessTable(state);
    inputsChanged();
    const inputs = els.processBody.querySelectorAll('input[data-field="arrival"]');
    if (inputs.length) inputs[inputs.length - 1].focus();
  }

  function removeProcess(index) {
    state.processes.splice(index, 1);
    renumber();
    ui.renderProcessTable(state);
    ui.renderInputErrors([], {});
    inputsChanged();
    const buttons = els.processBody.querySelectorAll("[data-remove]");
    (buttons[Math.min(index, buttons.length - 1)] || els.addProcessBtn).focus();
  }

  function randomProcesses() {
    const count = 4 + Math.floor(Math.random() * 3);
    const pick = (min, max) => String(min + Math.floor(Math.random() * (max - min + 1)));
    state.processes = Array.from({ length: count }, () => ({ id: "", arrival: pick(0, 8), burst: pick(1, 9), priority: pick(1, 5) }));
    renumber();
    ui.renderProcessTable(state);
    ui.renderInputErrors([], {});
    inputsChanged();
  }

  function clearProcesses() {
    state.processes = [];
    ui.renderProcessTable(state);
    ui.renderInputErrors([], {});
    inputsChanged();
  }

  function editField(input) {
    const index = Number(input.dataset.index), field = input.dataset.field;
    const row = state.processes[index];
    if (!row || !["arrival", "burst", "priority"].includes(field)) return;
    row[field] = input.value;
    ui.clearFieldError(input);
    inputsChanged();
  }

  function setQuantum(value, source) {
    state.quantum = value;
    if (source === "range") els.quantumInput.value = value; else ui.syncRange(value);
    ui.renderQuantumError("");
    inputsChanged();
  }

  // ---- validation ------------------------------------------------------------
  /** Returns validated input or null after showing the errors. */
  function validateInput(forCompare) {
    const algo = data.getAlgorithm(state.algo);
    const checked = data.validateProcesses(state.processes, !forCompare && algo.usesPriority);
    const quantum = data.validateQuantum(state.quantum);
    const quantumNeeded = !forCompare && algo.usesQuantum;

    ui.renderInputErrors(checked.errors, checked.fieldErrors);
    ui.renderQuantumError(quantumNeeded && quantum.error ? quantum.error : "");
    if (checked.errors.length || (quantumNeeded && quantum.error)) {
      focusFirstError();
      return null;
    }
    return { processes: checked.processes, quantum: quantum.error ? null : quantum.value, priorityValid: checked.priorityValid };
  }

  function focusFirstError() {
    const target = els.quantumInput.getAttribute("aria-invalid") === "true" && !els.quantumField.hidden
      ? els.quantumInput
      : els.processBody.querySelector('[aria-invalid="true"]') || els.processErrors;
    if (target && typeof target.focus === "function") {
      if (target === els.processErrors) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: false });
    }
  }

  // ---- actions -----------------------------------------------------------------
  function runSimulation() {
    const input = validateInput(false);
    if (!input) return;
    try {
      const algo = data.getAlgorithm(state.algo);
      const result = engine.run(state.algo, input.processes, { quantum: input.quantum });
      const label = algo.usesQuantum ? `${algo.name} (q = ${input.quantum})` : algo.name;
      lastRun = { result, label, stale: false };
      ui.renderSummary(result);
      ui.renderGantt(result, label);
      ui.renderResults(result, true);
      ui.renderLog(result, true);
      runComparison(input);
      if (window.matchMedia("(max-width: 1150px)").matches) {
        document.getElementById("summary").scrollIntoView({ block: "start" });
      }
    } catch (err) {
      lastRun = null;
      ui.resetOutputs();
      ui.showRunError("The simulation could not be completed. Check the inputs and try again.");
    }
  }

  function runComparison(validated) {
    const input = validated || validateInput(true);
    if (!input) return;
    try {
      const outcome = compare.compareAll(input.processes, { quantum: input.quantum, priorityValid: input.priorityValid });
      ui.renderCompare(outcome, state.algo, input.quantum);
    } catch (err) {
      ui.resetCompare();
      els.compareNote.textContent = "The comparison could not be completed. Check the inputs and try again.";
    }
  }

  // ---- drawer (mobile sidebar) -----------------------------------------------
  function setDrawer(open) {
    document.body.classList.toggle("drawer-open", open);
    els.menuBtn.setAttribute("aria-expanded", String(open));
    els.menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    els.scrim.hidden = !open;
    if (open) {
      const current = els.sidebar.querySelector('[aria-current="true"]') || els.sidebar.querySelector("button");
      if (current) current.focus();
    }
  }
  const drawerOpen = () => document.body.classList.contains("drawer-open");
  function closeDrawer(returnFocus) {
    if (!drawerOpen()) return;
    setDrawer(false);
    if (returnFocus) els.menuBtn.focus();
  }

  // ---- keyboard for the algorithm radio group --------------------------------
  function onSwitchKey(event) {
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(event.key in keys)) return;
    event.preventDefault();
    const list = data.ALGORITHMS;
    const index = list.findIndex(a => a.key === state.algo);
    const next = list[(index + keys[event.key] + list.length) % list.length].key;
    selectAlgorithm(next);
    const button = els.algoSwitch.querySelector(`[data-algo="${next}"]`);
    if (button) button.focus();
  }

  // ---- wiring ------------------------------------------------------------------
  function bindEvents() {
    els.sideAlgos.addEventListener("click", e => {
      const button = e.target.closest("[data-algo]");
      if (button) { selectAlgorithm(button.dataset.algo); closeDrawer(false); }
    });
    els.sidePresets.addEventListener("click", e => {
      const button = e.target.closest("[data-preset]");
      if (!button) return;
      loadPreset(Number(button.dataset.preset));
      closeDrawer(false);
      document.getElementById("controls").scrollIntoView({ block: "start" });
    });
    els.algoSwitch.addEventListener("click", e => {
      const button = e.target.closest("[data-algo]");
      if (button) selectAlgorithm(button.dataset.algo);
    });
    els.algoSwitch.addEventListener("keydown", onSwitchKey);

    els.processBody.addEventListener("input", e => { if (e.target.matches("input[data-field]")) editField(e.target); });
    els.processBody.addEventListener("click", e => {
      const button = e.target.closest("[data-remove]");
      if (button) removeProcess(Number(button.dataset.remove));
    });
    els.processBody.addEventListener("keydown", e => {
      if (e.key === "Enter" && e.target.matches("input[data-field]")) { e.preventDefault(); runSimulation(); }
    });
    els.addProcessBtn.addEventListener("click", addProcess);
    els.randomBtn.addEventListener("click", randomProcesses);
    els.clearBtn.addEventListener("click", clearProcesses);
    els.quantumInput.addEventListener("input", e => setQuantum(e.target.value, "input"));
    els.quantumRange.addEventListener("input", e => setQuantum(e.target.value, "range"));
    els.runBtn.addEventListener("click", runSimulation);
    els.compareBtn.addEventListener("click", () => runComparison(null));

    els.menuBtn.addEventListener("click", () => setDrawer(!drawerOpen()));
    els.scrim.addEventListener("click", () => closeDrawer(true));
    document.addEventListener("keydown", e => { if (e.key === "Escape") closeDrawer(true); });
    window.matchMedia("(min-width: 861px)").addEventListener("change", e => { if (e.matches) closeDrawer(false); });

    let resizeTimer = null;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (!lastRun) return;
        ui.renderGantt(lastRun.result, lastRun.label);
        if (lastRun.stale) ui.markStale(true);
      }, 150);
    });
  }

  function init() {
    els = ui.cache();
    ui.initTheme(els.themeBtn);
    bindEvents();
    loadPreset(0);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(CPULab);
