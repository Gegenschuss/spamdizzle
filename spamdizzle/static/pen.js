// Der Stift für die Weltkarten: kleine Handgriffe, die eine Zeichnung als Text liefern. Gezeichnet wird auf 1600 mal 1000.

import { INK } from "./art.js";
import { dice } from "./match.js";

export const CREAM = "#fff6f2", GOLD = "#ffd21f", RED = "#e0304f", PINK = "#ff8fa8", BLUE = "#4b86f5", GREEN = "#2fb36a", VIOLET = "#9a63f0", ORANGE = "#ff9a5a", STEEL = "#c9d4da", GLASS = "#cdeaf6", WOOD = "#c98a4b";
export const f = n => Math.round(n * 10) / 10, stroke = (color, wide) => wide ? ` stroke="${color}" stroke-width="${wide}"` : "", safe = text => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** Pfad, Kreis, Rechteck: erst die Form, dann Füllung, Strichbreite, Strichfarbe und was sonst noch ins Element soll */
export const P = (d, fill = "none", wide = 5, color = INK, more = "") => `<path d="${d}" fill="${fill || "none"}"${stroke(color, wide)} ${more}/>`;
export const C = (x, y, r, fill = "none", wide = 5, color = INK, more = "") => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${fill}"${stroke(color, wide)} ${more}/>`;
export const R = (x, y, w, h, fill = "none", wide = 5, r = 4, color = INK) => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${r}" fill="${fill}"${stroke(color, wide)}/>`;
export const O = (x, y, rx, ry, fill = "none", wide = 5, color = INK, more = "") => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${stroke(color, wide)} ${more}/>`;
/** Eine Gruppe an einer Stelle, und eine gedrehte */
export const G = (x, y, size, ...parts) => `<g transform="translate(${f(x)} ${f(y)}) scale(${size})">${parts.join("")}</g>`;
export const D = (degrees, ...parts) => `<g transform="rotate(${degrees})">${parts.join("")}</g>`;
/** Schrift. fit: so breit darf sie höchstens werden, denn übersetzt ist manches länger. class „region“ und „fine“ regelt game.css je nach Zoom. */
export function T(x, y, text, size = 24, fill = INK, { halo = CREAM, plain = false, anchor = "middle", turn = 0, thick = .28, fit = 0, kind = "" } = {}) {
  const small = fit ? Math.min(size, fit / (String(text).length * (plain ? .56 : .6))) : size;
  return `<text x="${f(x)}" y="${f(y)}" class="${plain ? "print " : ""}${kind}" font-size="${f(small)}" text-anchor="${anchor}" fill="${fill}"${halo ? ` stroke="${halo}" stroke-width="${f(small * thick)}" paint-order="stroke"` : ""}${turn ? ` transform="rotate(${turn} ${f(x)} ${f(y)})"` : ""}>${safe(text)}</text>`;
}
export const times = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join("");

const bent = (a, b, c, d, t) => [0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3));
/** Eine weiche Linie durch alle Punkte, als dichte Punktfolge */
export function smooth(points, closed = false, fine = 14) {
  const many = points.length, at = i => closed ? points[(i + many) % many] : points[Math.max(0, Math.min(many - 1, i))], out = [];
  for (let i = 0; i < (closed ? many : many - 1); i++) for (let k = 0; k < fine; k++) out.push(bent(at(i - 1), at(i), at(i + 1), at(i + 2), k / fine));
  if (!closed) out.push(points.at(-1));
  return out;
}
export const line = (points, closed = false) => "M" + points.map(([x, y]) => f(x) + " " + f(y)).join("L") + (closed ? "Z" : "");
/** Ein rundlicher Fleck, etwa eine Insel */
export function blob(x, y, rx, ry, seed, corners = 13, wild = .16) {
  const random = dice(seed);
  return line(smooth(Array.from({ length: corners }, (_, i) => { const a = i / corners * Math.PI * 2, r = 1 - wild + random() * wild * 2; return [x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r]; }), true, 8), true);
}
const gap = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** Teilt eine Linie in n gleich lange Stücke -> die Stücke, jedes mit allen Punkten dazwischen */
export function cut(points, n) {
  const whole = points.slice(1).reduce((sum, point, i) => sum + gap(points[i], point), 0), pieces = [];
  let piece = [points[0]], left = whole / n;
  for (let i = 1, from = points[0]; i < points.length;) {
    const far = gap(from, points[i]);
    if (far < left || pieces.length === n - 1) { left -= far; from = points[i++]; piece.push(from); continue; }
    from = [0, 1].map(k => from[k] + (points[i][k] - from[k]) * left / far);
    piece.push(from);
    pieces.push(piece);
    piece = [from];
    left = whole / n;
  }
  return [...pieces, piece];
}
/** Der Weg durch drei Abschnitte zu je zwölf Leveln -> stops: wo sie liegen, legs[i]: der Weg von Stelle i bis i + 1 */
export function route(...parts) {
  const legs = parts.flatMap((part, i) => cut(i ? [parts[i - 1].at(-1), ...part] : part, i ? 12 : 11));
  return { legs, stops: [legs[0][0], ...legs.map(leg => leg.at(-1))], track: line(parts.flat()) };
}

export const letter = (x, y, size, turn = 0) => G(x, y, size, D(turn, P("M-40 -28H40V28H-40Z", "#fff", 14), P("M-40 -28L0 8L40 -28", "none", 12)));
export const palm = (x, y, size = 1) => G(x, y, size, P("M-4 0Q4 -30 0 -56L8 -56Q12 -28 8 0Z", WOOD, 4), ...["M4 -56Q-22 -76 -40 -52Q-20 -60 4 -52Z", "M4 -56Q30 -76 48 -52Q28 -60 4 -52Z", "M4 -56Q-16 -92 -36 -84Q-14 -76 2 -54Z", "M4 -56Q24 -92 44 -84Q22 -76 6 -54Z", "M4 -56Q0 -84 10 -98Q16 -76 8 -54Z"].map(d => P(d, GREEN, 4)));
export const pill = (x, y, turn, color, size = 1) => G(x, y, size, D(turn, R(-22, -11, 44, 22, "#fff", 0, 11), P("M0 -11H11A11 11 0 0 1 11 11H0Z", color, 0), R(-22, -11, 44, 22, "none", 4, 11)));
export const box = (x, y, size, turn = 0) => G(x, y, size, D(turn, R(-24, -20, 48, 40, "#dba168", 5, 3), P("M0 -20V20M-24 -2H24", "none", 5, "#ffe6bd")));
/** Ein Schild mit dem Namen eines Ortes */
export const sign = (x, y, text, size = 19, fill = INK, more = {}) => T(x, y, text, size, fill, { kind: "fine", ...more });
/** Der Name einer Gegend: von weitem noch zu lesen */
export const region = (x, y, text, size = 34, fill = INK, more = {}) => T(x, y, text, size, fill, { kind: "region", ...more });
