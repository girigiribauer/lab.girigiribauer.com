const NUMBER = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;

function numbers(text) {
  return (text.match(NUMBER) ?? []).map(Number);
}

function split(d) {
  const out = [];
  const re = /([MmLlHhVvCcSsQqTtAaZz])([^MmLlHhVvCcSsQqTtAaZz]*)/g;
  let hit;
  while ((hit = re.exec(d)) !== null) out.push({ op: hit[1], args: numbers(hit[2]) });
  return out;
}

function cubic(from, c1, c2, to, step, into) {
  const rough =
    Math.hypot(c1[0] - from[0], c1[1] - from[1]) +
    Math.hypot(c2[0] - c1[0], c2[1] - c1[1]) +
    Math.hypot(to[0] - c2[0], to[1] - c2[1]);
  const parts = Math.max(1, Math.min(64, Math.ceil(rough / step)));

  for (let i = 1; i <= parts; i += 1) {
    const t = i / parts;
    const s = 1 - t;
    into.push([
      s * s * s * from[0] + 3 * s * s * t * c1[0] + 3 * s * t * t * c2[0] + t * t * t * to[0],
      s * s * s * from[1] + 3 * s * s * t * c1[1] + 3 * s * t * t * c2[1] + t * t * t * to[1],
    ]);
  }
}

function line(from, to, step, into) {
  const span = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const parts = Math.max(1, Math.min(64, Math.ceil(span / step)));
  for (let i = 1; i <= parts; i += 1) {
    const t = i / parts;
    into.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]);
  }
}

export function flatten(d, step) {
  const loops = [];
  let loop = null;
  let at = [0, 0];
  let start = [0, 0];

  for (const { op, args } of split(d)) {
    const rel = op === op.toLowerCase();
    const key = op.toUpperCase();
    const shift = (x, y) => (rel ? [at[0] + x, at[1] + y] : [x, y]);

    if (key === 'Z') {
      if (loop && loop.length) line(at, start, step, loop);
      at = start;
      continue;
    }

    if (key === 'M') {
      for (let i = 0; i + 1 < args.length; i += 2) {
        const to = shift(args[i], args[i + 1]);
        if (i === 0) {
          loop = [to];
          loops.push(loop);
          start = to;
        } else {
          line(at, to, step, loop);
        }
        at = to;
      }
      continue;
    }

    if (!loop) throw new Error('flatten: 始点のないパスです');

    if (key === 'L') {
      for (let i = 0; i + 1 < args.length; i += 2) {
        const to = shift(args[i], args[i + 1]);
        line(at, to, step, loop);
        at = to;
      }
    } else if (key === 'H') {
      for (const x of args) {
        const to = rel ? [at[0] + x, at[1]] : [x, at[1]];
        line(at, to, step, loop);
        at = to;
      }
    } else if (key === 'V') {
      for (const y of args) {
        const to = rel ? [at[0], at[1] + y] : [at[0], y];
        line(at, to, step, loop);
        at = to;
      }
    } else if (key === 'C') {
      for (let i = 0; i + 5 < args.length; i += 6) {
        const c1 = shift(args[i], args[i + 1]);
        const c2 = shift(args[i + 2], args[i + 3]);
        const to = shift(args[i + 4], args[i + 5]);
        cubic(at, c1, c2, to, step, loop);
        at = to;
      }
    } else {
      throw new Error(`flatten: ${op} は未対応です`);
    }
  }

  return loops.filter((points) => points.length > 2);
}
