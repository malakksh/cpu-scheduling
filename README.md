# CPU Scheduling Lab

Frontend-only CPU scheduling simulator: FCFS, SJF, SRTF, Priority (non-preemptive and preemptive) and Round Robin.
Plain HTML, CSS and JavaScript. No framework, no build tools, no backend. Works offline.

## Run it

Open `index.html` in a browser (modular source), or open `dist/index.html` (everything merged into one file).

## Structure

```
index.html            page skeleton
css/style.css         theme tokens, layout, components, responsive rules, motion
js/data.js            state factory, algorithm metadata, 7 presets, colours, validation
js/calculations.js    working copies, Gantt merging, CT / TAT / WT, averages, utilisation
js/algorithms/        scheduling engine (no DOM access)
  engine.js           shared time-step loop simulate(), registry, run()
  fcfs.js sjf.js srtf.js priorityNonPreemptive.js priorityPreemptive.js
  roundRobin.js       FIFO queue + time quantum
js/comparison.js      runs all algorithms on the same input and ranks them
js/ui/render.js       all DOM rendering
js/ui/theme.js        light / dark theme, saved in localStorage
js/main.js            controller: events, validation, running simulations
build.py              merges everything into dist/index.html
tests/                algorithm tests (Node) and browser tests (Playwright)
```

Dependencies flow one way: presentation → controller → engine → calculations / data.

## Tests

```
node tests/algorithms.test.js   # presets, edge cases, 600 random datasets vs. a reference implementation
python3 tests/ui_test.py        # browser tests (needs Playwright + Chrome)
```

## Rules used

- TAT = CT − AT, WT = TAT − BT
- Ties: algorithm key, then arrival time, then input order
- Preemptive algorithms switch only when a strictly better process is ready
- Priority: a smaller number means higher priority
- Round Robin: processes arriving during a time slice join the queue before the preempted process
