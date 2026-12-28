// Die Farben der Oberfläche. Im Programm rechnet sie der Server aus (palette.py), dies ist dieselbe Rechnung für den Browser.
// Dass beide dasselbe herausbekommen, prüft test_demo.py.

const linear = color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);

function oklch(color) {
  const [r, g, b] = linear(color);
  const [l, m, s] = [.4122214708 * r + .5363325363 * g + .0514459929 * b, .2119034982 * r + .6806995451 * g + .1073969566 * b, .0883024619 * r + .2817188376 * g + .6299787005 * b].map(x => x ** (1 / 3));
  const x = 1.9779984951 * l - 2.4285922050 * m + .4505937099 * s, y = .0259040371 * l + .7827717662 * m - .8086757660 * s;
  return [.2104542553 * l + .7936177850 * m - .0040720468 * s, Math.hypot(x, y), Math.atan2(y, x)];
}

/** Passt eine Farbe nicht auf den Bildschirm, wird sie blasser statt anders */
function hex(light, chroma, hue) {
  let rgb;
  for (;; chroma *= .94) {
    const a = chroma * Math.cos(hue), b = chroma * Math.sin(hue);
    const [l, m, s] = [[.3963377774, .2158037573], [-.1055613458, -.0638541728], [-.0894841775, -1.2914855480]].map(([x, y]) => (light + x * a + y * b) ** 3);
    rgb = [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.7076147010 * s];
    if (chroma < .002 || rgb.every(v => v >= -.0005 && v <= 1.0005)) break;
  }
  return "#" + rgb.map(v => Math.min(1, Math.max(0, v))).map(v => Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)).toString(16).padStart(2, "0")).join("");
}

function contrast(one, two) {
  const [a, b] = [one, two].map(color => linear(color).reduce((sum, v, i) => sum + [.2126, .7152, .0722][i] * v, 0)).sort((x, y) => x - y);
  return (b + .05) / (a + .05);
}

/** Von der gewünschten Helligkeit aus so weit gehen, bis der Kontrast reicht */
function until(light, step, chroma, hue, against, enough) {
  while (!(contrast(hex(light, chroma, hue), against) >= enough) && light > 0 && light < 1) light += step;
  return hex(light, chroma, hue);
}

function shades(color, serious) {
  const [light, chroma, hue] = oklch(color), c = Math.min(1, chroma / .1), deep = hex(.235, .055 * c, hue);
  let top, day, night;
  if (serious) {
    const band = until(Math.min(.42, Math.max(.28, light)), -.01, Math.min(chroma, .13), hue, "#ffffff", 10), at = oklch(band)[0];
    top = { band, "band-ink": "#ffffff", "band-ink-2": until(.84, .01, .05 * c, hue, band, 6), "band-line": hex(at + .13, Math.min(chroma, .1), hue), "band-deep": hex(at - .1, Math.min(chroma, .07), hue) };
    day = { plane: hex(.957, .009 * c, hue), hover: hex(.978, .006 * c, hue), picked: hex(.93, .028 * c, hue), "ink-2": until(.49, -.01, .045 * c, hue, "#e9ebf0", 4.6), line: hex(.89, .016 * c, hue),
      field: until(.66, -.01, .045 * c, hue, "#e9ebf0", 3), solid: band, "on-solid": "#ffffff" };
    night = { plane: hex(.19, .03 * c, hue), paper: hex(.245, .04 * c, hue), hover: hex(.285, .045 * c, hue), picked: hex(.35, .06 * c, hue), "ink-2": hex(.76, .04 * c, hue), line: hex(.345, .045 * c, hue),
      field: hex(.57, .05 * c, hue), solid: hex(.92, .03 * c, hue), "on-solid": deep };
  } else {
    const band = until(Math.max(.8, light), .01, Math.min(Math.max(chroma, .06 * c), .13), hue, deep, 8), degrees = (hue * 180 / Math.PI % 360 + 360) % 360;
    const yellow = Math.abs(degrees - 95) < 20 && chroma > .06, label = yellow ? "#ffb1bd" : "#ffd21f";   // Senf auf Senf sieht man nicht
    top = { band, "band-ink": deep, "band-ink-2": until(.4, -.01, .1 * c, hue, band, 5), "band-line": hex(.7, .1 * c, hue), label };
    day = { plane: hex(.962, .016 * c, hue), hover: hex(.982, .008 * c, hue), picked: yellow ? "#ffdbe1" : "#ffe3b0", "ink-2": until(.48, -.01, .075 * c, hue, "#eceaea", 4.6), line: hex(.89, .035 * c, hue),
      field: until(.66, -.01, .06 * c, hue, "#eceaea", 3), solid: deep, "on-solid": "#ffffff" };
    night = { plane: hex(.185, .03 * c, hue), paper: hex(.245, .045 * c, hue), hover: hex(.285, .05 * c, hue), picked: hex(.36, .07, 80 * Math.PI / 180), "ink-2": hex(.78, .055 * c, hue), line: hex(.35, .05 * c, hue),
      field: hex(.58, .07 * c, hue), solid: label, "on-solid": deep };
  }
  return [{ ...day, ...top, ink: deep, deep, paper: "#ffffff" }, { ...night, ...top, ink: hex(.95, .02 * c, hue), deep }];
}

/** plain: die Farben aus app.css und dieter.css, [hell, dunkel] */
export function stylesheet(plain, color, theme, serious) {
  if (!color && theme === "auto") return "";
  const [light, dark] = color ? shades(color, serious) : [{}, {}], day = { ...plain[0], ...light }, night = { ...plain[0], ...plain[1], ...dark };
  const rule = (values, scheme) => `:root { color-scheme: ${scheme}; ${Object.keys(values).sort().map(name => `--${name}: ${values[name]};`).join(" ")} }\n`;
  if (theme !== "auto") return rule(theme === "dark" ? night : day, theme);
  return rule(day, "light dark") + `@media (prefers-color-scheme: dark) {\n${rule(night, "light dark")}}\n`;
}
