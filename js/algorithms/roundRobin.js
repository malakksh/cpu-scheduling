/* ============================================================
 * roundRobin.js — Round Robin with a FIFO ready queue.
 * Each turn runs min(quantum, remaining). Arrivals during a
 * turn join the queue before the preempted process.
 * Zero DOM access.
 * ============================================================ */
"use strict";

(function (engine, calc) {
  function roundRobin(processes, options) {
    const quantum = options.quantum;
    if (!Number.isInteger(quantum) || quantum < 1) throw new Error("Time quantum must be a whole number of at least 1.");

    // stable sort: equal arrivals keep input order
    const list = calc.makeCopies(processes).sort((a, b) => a.arrival - b.arrival);
    const gantt = [], steps = [], completion = {}, queue = [];
    let next = 0, time = 0, done = 0;

    function admit(upTo) {
      const added = [];
      while (next < list.length && list[next].arrival <= upTo) {
        queue.push(list[next]); added.push(list[next].id); next += 1;
      }
      return added;
    }
    const snapshot = () => queue.map(p => ({ id: p.id, note: `rem ${p.remaining}` }));

    while (done < list.length) {
      admit(time);
      if (queue.length === 0) {
        const until = list[next].arrival;
        calc.addToGantt(gantt, "Idle", time, until);
        steps.push({ start: time, end: until, running: "Idle", queue: [], remaining: null,
          event: `CPU idle until t = ${until}.`, why: "The ready queue is empty." });
        time = until;
        continue;
      }
      const proc = queue.shift();
      const slice = Math.min(quantum, proc.remaining);
      const end = time + slice;
      proc.remaining -= slice;
      calc.addToGantt(gantt, proc.id, time, end);
      const arrived = admit(end);

      let event;
      if (proc.remaining === 0) {
        completion[proc.id] = end; done += 1;
        event = `${proc.id} ran ${slice} and finished at t = ${end}.`;
      } else {
        queue.push(proc);
        event = `${proc.id} ran ${slice} (quantum used), remaining ${proc.remaining} → back of the queue.`;
      }
      if (arrived.length) event += ` Arrived during the run: ${arrived.join(", ")}.`;
      steps.push({ start: time, end, running: proc.id, remaining: proc.remaining, queue: snapshot(), event,
        why: `${proc.id} was at the front of the FIFO queue; runs min(q = ${quantum}, remaining ${proc.remaining + slice}) = ${slice}.` });
      time = end;
    }
    return { gantt, steps, completion };
  }

  engine.register("rr", roundRobin);
})(CPULab.engine, CPULab.calc);
