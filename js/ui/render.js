/* ============================================================
 * render.js — Presentation layer
 * Turns state and simulation results into DOM. Reads nothing
 * from the engine; receives plain data from the controller.
 * ============================================================ */
"use strict";

(function (ui, data) {
  const MIN_UNIT_PX = 28;       // narrowest width of one time unit in the Gantt chart
  const STAGGER_S = 0.12;       // Gantt block stagger
  const els = {};

  // ---- helpers -------------------------------------------------------------
  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ESC[ch]);
  const fmt = n => (Number.isInteger(n) ? String(n) : n.toFixed(2));
  const fmt2 = n => n.toFixed(2);
  const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function colorFor(pid) {
    if (pid === "Idle") return null;
    const n = parseInt(String(pid).slice(1), 10);
    return data.COLORS[(Number.isFinite(n) ? n - 1 : 0) % data.COLORS.length];
  }
  /** Applies process colours after markup is inserted (keeps colours out of HTML strings). */
  function paint(root) {
    root.querySelectorAll("[data-color]").forEach(node => {
      const color = colorFor(node.dataset.color);
      if (color) node.style.backgroundColor = color;
    });
  }
  function stagger(rows, stepMs) {
    rows.forEach((row, i) => { row.style.animationDelay = `${Math.min(i * stepMs, 600)}ms`; });
  }
  const swatch = pid => `<span class="swatch${pid === "Idle" ? " idle" : ""}" data-color="${esc(pid)}" aria-hidden="true"></span>`;
  const chip = (pid, note) => `<span class="chip${pid === "Idle" ? " idle" : ""}" data-color="${esc(pid)}">${esc(pid)}${note ? ` <small>${esc(note)}</small>` : ""}</span>`;

  function cache() {
    ["sideAlgos", "sidePresets", "crumbCurrent", "pageTitle", "pageDesc", "algoSwitch", "algoType", "quantumField",
      "quantumInput", "quantumRange", "quantumError", "processTable", "processBody", "processEmpty", "priorityHelp",
      "processErrors", "addProcessBtn", "runBtn", "summaryEmpty", "summaryBody", "runError", "mAvgWT", "mAvgTAT",
      "mMakespan", "mUtil", "executionOrder", "ganttMeta", "ganttEmpty", "ganttScroll", "gantt", "ganttLegend",
      "resultsEmpty", "resultsBody", "resultBody", "resultFoot", "stepLog", "logCount", "logBody", "compareNote",
      "compareEmpty", "compareList", "menuBtn", "themeBtn", "scrim", "sidebar", "compareBtn", "clearBtn", "randomBtn"]
      .forEach(id => { els[id] = document.getElementById(id); });
    return els;
  }

  // ---- navigation & header -------------------------------------------------
  function renderSidebar(state) {
    els.sideAlgos.innerHTML = data.ALGORITHMS.map((a, i) => `
      <li><button type="button" class="side-item" data-algo="${a.key}" aria-current="${a.key === state.algo}">
        <span class="side-icon" aria-hidden="true">${i + 1}</span>
        <span class="side-text">${esc(a.name)}<small>${esc(a.type)}</small></span>
      </button></li>`).join("");
    els.sidePresets.innerHTML = data.PRESETS.map((p, i) => `
      <li><button type="button" class="side-item" data-preset="${i}" aria-current="${i === state.loadedPreset}">
        <span class="side-icon" aria-hidden="true">E${i + 1}</span>
        <span class="side-text">${esc(p.title)}<small>${esc(p.note)}</small></span>
      </button></li>`).join("");
  }

  function renderAlgorithm(state) {
    const algo = data.getAlgorithm(state.algo);
    els.crumbCurrent.textContent = algo.name;
    els.pageTitle.textContent = algo.full;
    els.pageDesc.textContent = algo.description;
    els.algoType.textContent = `${algo.type}${algo.usesPriority ? " · smaller priority number runs first" : ""}.`;
    els.algoSwitch.innerHTML = data.ALGORITHMS.map(a => `
      <button type="button" role="radio" data-algo="${a.key}" aria-checked="${a.key === state.algo}"
        tabindex="${a.key === state.algo ? 0 : -1}" title="${esc(a.full)}">${esc(a.short || a.name)}</button>`).join("");
    els.quantumField.hidden = !algo.usesQuantum;
    els.quantumInput.value = state.quantum;
    syncRange(state.quantum);
    els.processTable.classList.toggle("priority-off", !algo.usesPriority);
    els.priorityHelp.textContent = algo.usesPriority
      ? "Priority: a smaller number means higher priority (required for this algorithm)."
      : "Priority is only used by the two priority algorithms (smaller number = higher priority).";
    renderSidebar(state);
  }

  function syncRange(value) {
    const n = Number(value);
    if (Number.isInteger(n) && n >= 1) els.quantumRange.value = String(Math.min(n, Number(els.quantumRange.max)));
  }

  // ---- process input --------------------------------------------------------
  function renderProcessTable(state) {
    const rows = state.processes;
    els.processBody.innerHTML = rows.map((p, i) => `
      <tr>
        <th scope="row"><span class="pid">${swatch(p.id)}${esc(p.id)}</span></th>
        <td><input class="num" type="number" inputmode="numeric" min="0" step="1" data-index="${i}" data-field="arrival" value="${esc(p.arrival)}" aria-label="${esc(p.id)} arrival time"></td>
        <td><input class="num" type="number" inputmode="numeric" min="1" step="1" data-index="${i}" data-field="burst" value="${esc(p.burst)}" aria-label="${esc(p.id)} burst time"></td>
        <td class="priority-cell"><input class="num" type="number" inputmode="numeric" min="0" step="1" data-index="${i}" data-field="priority" value="${esc(p.priority)}" aria-label="${esc(p.id)} priority"></td>
        <td><button type="button" class="icon-del" data-remove="${i}" aria-label="Remove ${esc(p.id)}">×</button></td>
      </tr>`).join("");
    paint(els.processBody);
    stagger([...els.processBody.rows], 25);
    els.processEmpty.hidden = rows.length > 0;
    els.processTable.hidden = rows.length === 0;
    els.addProcessBtn.disabled = rows.length >= data.LIMITS.maxProcesses;
  }

  function renderInputErrors(errors, fieldErrors) {
    els.processBody.querySelectorAll("input[data-field]").forEach(input => {
      const message = fieldErrors[`${input.dataset.index}:${input.dataset.field}`];
      input.setAttribute("aria-invalid", message ? "true" : "false");
      if (message) input.setAttribute("aria-describedby", "processErrors"); else input.removeAttribute("aria-describedby");
    });
    if (!errors.length) { els.processErrors.hidden = true; els.processErrors.innerHTML = ""; return; }
    els.processErrors.innerHTML = `<p>Fix ${errors.length === 1 ? "this" : `these ${errors.length}`} before running:</p>
      <ul>${errors.map(e => `<li>${esc(e)}</li>`).join("")}</ul>`;
    els.processErrors.hidden = false;
  }

  function clearFieldError(input) { input.setAttribute("aria-invalid", "false"); }

  function renderQuantumError(message) {
    els.quantumError.textContent = message || "";
    els.quantumError.hidden = !message;
    els.quantumInput.setAttribute("aria-invalid", message ? "true" : "false");
  }

  // ---- outputs ---------------------------------------------------------------
  function countUp(el, value, format) {
    if (reducedMotion()) { el.textContent = format(value); return; }
    const start = performance.now(), duration = 700;
    const tick = now => {
      const k = Math.min(1, (now - start) / duration);
      el.textContent = format(value * (1 - (1 - k) ** 3));
      if (k < 1) requestAnimationFrame(tick); else el.textContent = format(value);
    };
    requestAnimationFrame(tick);
  }

  function renderSummary(result) {
    els.summaryEmpty.hidden = true;
    els.runError.hidden = true;
    els.summaryBody.hidden = false;
    els.summaryBody.classList.remove("reveal"); void els.summaryBody.offsetWidth; els.summaryBody.classList.add("reveal");
    countUp(els.mAvgWT, result.avgWT, fmt2);
    countUp(els.mAvgTAT, result.avgTAT, fmt2);
    countUp(els.mMakespan, result.makespan, n => String(Math.round(n)));
    countUp(els.mUtil, result.utilization * 100, n => `${n.toFixed(1)}%`);
    els.executionOrder.innerHTML = result.order.map(pid => `<li><span class="tag" data-color="${esc(pid)}">${esc(pid)}</span></li>`).join("");
    paint(els.executionOrder);
  }

  function renderGantt(result, label) {
    const segs = result.gantt, total = result.makespan;
    els.ganttEmpty.hidden = true;
    els.ganttScroll.hidden = false;
    els.ganttMeta.textContent = `${label} · 0–${total}`;
    if (!segs.length || total <= 0) { els.gantt.textContent = "Nothing to draw."; return; }

    const available = els.ganttScroll.clientWidth || 600;
    const unitPx = Math.max(MIN_UNIT_PX, available / total);
    els.gantt.style.width = total * MIN_UNIT_PX > available ? `${total * MIN_UNIT_PX}px` : "100%";

    const bars = document.createElement("div");
    bars.className = "gantt-bars";
    bars.setAttribute("role", "list");
    const motion = !reducedMotion();
    segs.forEach((seg, i) => {
      const span = seg.end - seg.start, widthPx = span * unitPx;
      const block = document.createElement("div");
      block.className = "gantt-seg" + (seg.pid === "Idle" ? " idle" : "");
      block.setAttribute("role", "listitem");
      block.setAttribute("aria-label", `${seg.pid} from ${seg.start} to ${seg.end}`);
      block.title = `${seg.pid}: ${seg.start} → ${seg.end} (${span} unit${span === 1 ? "" : "s"})`;
      block.style.flex = `${span} 0 0`;
      const color = colorFor(seg.pid);
      if (color) block.style.backgroundColor = color;
      if (motion) block.style.animationDelay = `${Math.min(i * STAGGER_S, 3)}s`;
      if (widthPx >= 22) {
        const name = document.createElement("b");
        name.textContent = seg.pid === "Idle" ? (widthPx >= 34 ? "Idle" : "–") : seg.pid;
        block.appendChild(name);
      }
      if (widthPx >= 54) {
        const range = document.createElement("small");
        range.textContent = `${seg.start}–${seg.end}`;
        block.appendChild(range);
      }
      bars.appendChild(block);
    });

    const ticks = document.createElement("div");
    ticks.className = "gantt-ticks";
    ticks.setAttribute("aria-hidden", "true");
    const marks = [segs[0].start, ...segs.map(s => s.end)];
    marks.forEach((t, i) => {
      const tick = document.createElement("span");
      tick.textContent = String(t);
      tick.style.left = `${(t / total) * 100}%`;
      if (i === 0) tick.className = "first";
      else if (i === marks.length - 1) tick.className = "last";
      ticks.appendChild(tick);
    });

    els.gantt.replaceChildren(bars, ticks);
    els.ganttScroll.scrollLeft = 0;

    const pids = [...new Set(segs.map(s => s.pid))].sort((a, b) =>
      (a === "Idle") - (b === "Idle") || parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10));
    els.ganttLegend.innerHTML = pids.map(pid => `<li>${swatch(pid)}${esc(pid)}</li>`).join("");
    paint(els.ganttLegend);
  }

  function renderResults(result, showPriority) {
    els.resultsEmpty.hidden = true;
    els.resultsBody.hidden = false;
    els.resultBody.innerHTML = result.rows.map(r => `
      <tr>
        <th scope="row"><span class="pid">${swatch(r.id)}${esc(r.id)}</span></th>
        <td class="num-col">${r.arrival}</td><td class="num-col">${r.burst}</td>
        <td class="num-col">${showPriority && r.priority !== null ? r.priority : '<span class="muted">—</span>'}</td>
        <td class="num-col">${r.ct}</td><td class="num-col">${r.tat}</td><td class="num-col">${r.wt}</td>
      </tr>`).join("");
    paint(els.resultBody);
    stagger([...els.resultBody.rows], 40);
    els.resultFoot.innerHTML = `<tr><td colspan="5">Average</td><td class="num-col">${fmt2(result.avgTAT)}</td><td class="num-col">${fmt2(result.avgWT)}</td></tr>`;
  }

  function renderLog(result, firstRender) {
    const steps = result.steps;
    els.logCount.textContent = `${steps.length} step${steps.length === 1 ? "" : "s"}`;
    els.logBody.innerHTML = steps.map(s => {
      const queue = s.queue.length ? `<div class="q">${s.queue.map(q => chip(q.id, q.note)).join("")}</div>` : '<span class="muted">empty</span>';
      const remaining = s.remaining === null || s.remaining === undefined ? '<span class="muted">—</span>' : s.remaining;
      return `<tr>
        <td>${s.start}–${s.end}</td>
        <td>${chip(s.running)}</td>
        <td>${queue}</td>
        <td class="num-col">${remaining}</td>
        <td>${esc(s.event)}</td>
        <td class="reason">${esc(s.why)}</td>
      </tr>`;
    }).join("");
    paint(els.logBody);
    if (firstRender) els.stepLog.open = window.matchMedia("(min-width: 861px)").matches;
  }

  function renderCompare(outcome, currentKey, quantum) {
    const { entries, skipped } = outcome;
    els.compareEmpty.hidden = true;
    els.compareList.hidden = false;
    const max = Math.max(0, ...entries.map(e => e.avgWT));
    const head = `<li class="cmp-row cmp-head" aria-hidden="true"><span>#</span><span>Algorithm</span><span>Average waiting time</span><span class="cmp-val">Avg WT</span><span class="cmp-val">Avg TAT</span></li>`;
    els.compareList.innerHTML = head + entries.map((e, i) => {
      const algo = data.getAlgorithm(e.key);
      const name = algo.usesQuantum ? `${algo.name} (q = ${quantum})` : algo.name;
      const badges = (e.best ? '<span class="badge best">Best</span>' : "") + (e.key === currentKey ? '<span class="badge">Current</span>' : "");
      return `<li class="cmp-row${e.best ? " best" : ""}" data-rank="${i}">
        <span class="cmp-rank">${e.rank}</span>
        <span class="cmp-name">${esc(name)}${badges}</span>
        <span class="cmp-track" aria-hidden="true"><span class="cmp-fill" data-width="${max > 0 ? Math.max(2, (e.avgWT / max) * 100) : 2}"></span></span>
        <span class="cmp-val">${fmt2(e.avgWT)}<small class="short">WT</small></span>
        <span class="cmp-val">${fmt2(e.avgTAT)}<small class="short">TAT</small></span>
      </li>`;
    }).join("");
    stagger([...els.compareList.querySelectorAll(".cmp-row:not(.cmp-head)")], 50);
    const fills = [...els.compareList.querySelectorAll(".cmp-fill")];
    requestAnimationFrame(() => requestAnimationFrame(() => fills.forEach(f => { f.style.width = `${f.dataset.width}%`; })));

    const base = "Same processes for every algorithm, ranked by average waiting time (lower is better).";
    els.compareNote.textContent = skipped.length
      ? `${base} Skipped ${skipped.map(s => `${data.getAlgorithm(s.key).name} (${s.reason})`).join("; ")}.`
      : base;
  }

  function resetOutputs() {
    els.summaryBody.hidden = true;
    els.summaryEmpty.hidden = false;
    els.runError.hidden = true;
    els.ganttScroll.hidden = true;
    els.ganttEmpty.hidden = false;
    els.ganttMeta.textContent = "";
    els.ganttLegend.innerHTML = "";
    els.resultsBody.hidden = true;
    els.resultsEmpty.hidden = false;
  }

  function resetCompare() {
    els.compareList.hidden = true;
    els.compareList.innerHTML = "";
    els.compareEmpty.hidden = false;
  }

  function markStale(isStale) {
    const note = isStale ? " · inputs changed — run again" : "";
    els.ganttMeta.textContent = els.ganttMeta.textContent.replace(/ · inputs changed — run again$/, "") + note;
  }

  function showRunError(message) {
    els.summaryEmpty.hidden = true;
    els.runError.innerHTML = `<p>${esc(message)}</p>`;
    els.runError.hidden = false;
  }

  Object.assign(ui, {
    cache, els, renderSidebar, renderAlgorithm, syncRange, renderProcessTable, renderInputErrors, clearFieldError,
    renderQuantumError, renderSummary, renderGantt, renderResults, renderLog, renderCompare, resetOutputs,
    resetCompare, markStale, showRunError, colorFor
  });
})(CPULab.ui, CPULab.data);
