export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Squarified treemap (Bruls, Huizing and van Wijk). Values must be sorted largest first. Areas are
 * proportional to the values, so tile sizes stay true to the dollar figures. */
export function squarify(vals: number[], x: number, y: number, w: number, h: number): Rect[] {
  const total = vals.reduce((a, b) => a + b, 0);
  const out: Rect[] = [];
  if (total <= 0 || w <= 0 || h <= 0) return vals.map(() => ({ x, y, w: 0, h: 0 }));
  const scaled = vals.map((v) => (v / total) * w * h);
  let row: number[] = [];
  let i = 0;
  const worst = (r: number[], side: number) => {
    let s = 0;
    let mx = 0;
    let mn = Infinity;
    for (const a of r) {
      s += a;
      if (a > mx) mx = a;
      if (a < mn) mn = a;
    }
    return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
  };
  const lay = () => {
    const s = row.reduce((a, b) => a + b, 0);
    if (w >= h) {
      const cw = s / h;
      let cy = y;
      for (const a of row) {
        out.push({ x, y: cy, w: cw, h: a / cw });
        cy += a / cw;
      }
      x += cw;
      w -= cw;
    } else {
      const rh = s / w;
      let cx = x;
      for (const a of row) {
        out.push({ x: cx, y, w: a / rh, h: rh });
        cx += a / rh;
      }
      y += rh;
      h -= rh;
    }
  };
  while (i < scaled.length) {
    const side = Math.min(w, h);
    const v = scaled[i];
    if (!row.length || worst([...row, v], side) <= worst(row, side)) {
      row.push(v);
      i++;
    } else {
      lay();
      row = [];
    }
  }
  if (row.length) lay();
  return out;
}
