/* ============================================================
 * theme.js — Presentation: light / dark theme
 * Dark by default; choice saved in localStorage when available.
 * ============================================================ */
"use strict";

(function (ui) {
  const STORAGE_KEY = "cpu-lab-theme";
  const ICONS = {
    sun: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="3.6"/><path d="M10 1.8v2M10 16.2v2M1.8 10h2M16.2 10h2M4.2 4.2l1.4 1.4M14.4 14.4l1.4 1.4M4.2 15.8l1.4-1.4M14.4 5.6l1.4-1.4"/></svg>',
    moon: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M16.5 12.6A7 7 0 0 1 7.4 3.5a7 7 0 1 0 9.1 9.1z"/></svg>'
  };

  function readSaved() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (err) { return null; }
  }
  function save(mode) {
    try { localStorage.setItem(STORAGE_KEY, mode); } catch (err) { /* storage unavailable: keep in memory */ }
  }

  function apply(mode, button) {
    document.documentElement.dataset.mode = mode;
    if (!button) return;
    const dark = mode === "dark";
    button.innerHTML = dark ? ICONS.sun : ICONS.moon;
    button.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    button.title = button.getAttribute("aria-label");
  }

  function initTheme(button) {
    const saved = readSaved();
    let mode = saved === "light" || saved === "dark" ? saved : "dark";
    apply(mode, button);
    button.addEventListener("click", () => {
      mode = mode === "dark" ? "light" : "dark";
      apply(mode, button);
      save(mode);
    });
  }

  ui.initTheme = initTheme;
})(CPULab.ui);
