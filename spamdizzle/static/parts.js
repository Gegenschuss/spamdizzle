// Dieters Kleiderschrank: alle Einzelteile und die Zeichnung, die daraus wird. Reines SVG, ohne die Seite drumherum.
//
// Ein Aussehen ist ein kleines Objekt aus "teil", "#farbe" oder "teil#farbe", etwa {can: "#e2402f", hat: "crown#f7c232"}.
// Was darin fehlt, ist wie bei BASE. Es kann von überall her kommen: clean() lässt nur Bekanntes durch, und nur das
// Bekannte landet in der Zeichnung.

export const INK = "#3b0a18";
const THROAT = "#5a0f22", TONGUE = "#ff7d95", GOLD = "#f7c232", RED = "#d8342f", STEEL = "#dfe7eb";

const path = (d, fill = "none", width = 4, color = INK) => `<path d="${d}" fill="${fill}"${width ? ` stroke="${color}" stroke-width="${width}"` : ""}/>`;
const line = (d, width = 4, color = INK) => path(d, "none", width, color);
const oval = (x, y, a, b, fill = "none", width = 4, color = INK) =>
  `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${fill}"${width ? ` stroke="${color}" stroke-width="${width}"` : ""}/>`;
const box = (x, y, w, h, round, fill, width = 4) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${round}" fill="${fill}"${width ? ` stroke="${INK}" stroke-width="${width}"` : ""}/>`;
const turn = (transform, inner) => `<g transform="${transform}">${inner}</g>`;
const both = inner => inner + turn("translate(240 0) scale(-1 1)", inner);   // links wie rechts
const round = inner => `<g stroke-linecap="round">${inner}</g>`;
const cloud = (balls, fill) => balls.map(([x, y, r]) => oval(x, y, r + 2, r + 2, INK, 0)).join("") + balls.map(([x, y, r]) => oval(x, y, r - 2, r - 2, fill, 0)).join("");

const BODY = "M52 76v130c0 12 30 22 68 22s68-10 68-22V76z", MOUTH = "M88 178c8 25 56 25 64 0z";
const LABEL = "M52 94c0 12 30 22 68 22s68-10 68-22v98c0 12-30 22-68 22s-68-10-68-22z";
const MEAT = "M64 77c2-20 28-31 56-31s54 11 56 31c-8 8-30 13-56 13s-48-5-56-13z";
const COLLAR = "M46 146C54 190 88 204 120 204S186 190 194 146V240H46Z";   // Halsausschnitt unter dem Gesicht

// --- Dose ---

// Zu diesen Farben gehören eigene Schatten und Wangen, zu allen anderen werden sie gerechnet
export const CANS = { "#ffd21f": ["#f2a900", TONGUE], "#fff0d2": ["#e6c692", "#ff9aa2"], "#ffffff": ["#ccd6dc", "#ffa3b4"], "#ffc79c": ["#ee9a62", "#ff8f86"], "#ff9c80": ["#e4704f", "#f2604f"],
  "#ff8a2b": ["#d9620c", "#ff6a5c"], "#e2402f": ["#a92318", "#ff9a86"], "#b3203f": ["#7d1029", "#e8607c"], "#ffa9c4": ["#ea7199", "#f2628c"], "#e23f83": ["#ad1f5b", "#ff93b8"],
  "#c3a6ee": ["#9470cc", "#ec7fb4"], "#7b4fa8": ["#533078", "#d67bc4"], "#8ccbf5": ["#5a9fd0", "#ff93ad"], "#3f7be0": ["#2453ab", "#ff8fb0"], "#2f4a80": ["#1b2e57", "#e07896"],
  "#2fb5ac": ["#178279", "#ff9c9c"], "#1f7a85": ["#10535c", "#f08d8d"], "#a5e3c4": ["#6cba95", "#ff98a8"], "#c2dc4a": ["#93ad22", "#ff9181"], "#63b34b": ["#3f8630", "#ff9b8e"],
  "#98994a": ["#6d6e2d", "#ec8b76"], "#e0c08f": ["#b9925a", "#ef8a78"], "#8a5433": ["#5f351c", "#e58a72"], "#a9b4bd": ["#7d8b96", "#ff98a8"], "#3c3844": ["#1f1c26", "#c8667e"] };
const darker = color => "#" + [1, 3, 5].map(at => Math.round(parseInt(color.slice(at, at + 2), 16) * .74).toString(16).padStart(2, "0")).join("");
export const cheeksOf = color => CANS[color]?.[1] || "#ff8c9c";
export const TINS = {   // Wand, Rand, Deckel, Rille
  silver: ["#b9c7ce", "#e7eef1", STEEL, "#9fb0b8"], gold: ["#e2b64c", "#f8e3a4", "#f4d98f", "#c79a34"], copper: ["#cf8a62", "#f1c6a8", "#e9b492", "#a9623b"],
  rose: ["#e79bb0", "#fbd9e1", "#f6c2cf", "#c9708a"], black: ["#4b4a55", "#7d7c8a", "#686775", "#2f2e38"], mint: ["#8fcab6", "#d6f1e6", "#bfe6d7", "#62a58e"] };
export const PRINTS = {   // aufs Etikett gedruckt
  half: c => path("M52 160c0 12 30 22 68 22s68-10 68-22v60H52z", c, 0) + line("M52 160c0 12 30 22 68 22s68-10 68-22", 3),
  bands: c => line("M50 104c0 12 30 22 70 22s70-10 70-22M50 186c0 12 30 22 70 22s70-10 70-22", 9, c),
  stripes: c => [62, 82, 101, 120, 139, 158, 178].map(x => line(`M${x} 90V220`, 8, c)).join(""),
  dots: c => [[64, 118], [84, 126], [106, 122], [134, 122], [156, 126], [176, 118], [60, 150], [180, 150], [64, 184], [82, 200], [106, 208], [134, 208], [158, 200], [176, 184], [120, 160]].map(([x, y]) => oval(x, y, 5, 5, c, 0)).join(""),
  checks: c => [52, 69, 86, 103, 120, 137, 154, 171].flatMap((x, i) => [90, 107, 124, 141, 158, 175, 192, 209].filter((_, n) => (n + i) % 2).map(y => box(x, y, 17, 17, 0, c, 0))).join(""),
  hearts: c => [[66, 120], [90, 130], [150, 130], [174, 120], [62, 182], [84, 202], [120, 209], [156, 202], [178, 182]].map(([x, y]) => path(`M${x} ${y + 6}C${x - 14} ${y - 3} ${x - 6} ${y - 11} ${x} ${y - 4}C${x + 6} ${y - 11} ${x + 14} ${y - 3} ${x} ${y + 6}Z`, c, 0)).join(""),
};

// --- Gesicht ---

const tooth = (x, w, h, fill = "#fff") => path(`M${x} 176h${w}v${h}q0 3-3 3h${6 - w}q-3 0-3-3z`, fill, 0);
const gaps = (...x) => line(x.map(at => `M${at} 176v9`).join(""), 2.5, THROAT);
const ROW = "M86 174H154V186Q120 190 86 186Z";
export const TEETH = {   // im lachenden Mund: Er reicht von x 88 bis 152 und von y 178 bis 197
  below: () => path("M116 200V188Q116 186 118 186H127Q129 186 129 188V200Z", "#fff", 0),
  one: () => path("M110 180h12v8h-12z", "#fff", 0),
  none: () => "",
  row: () => path(ROW, "#fff", 0),
  six: () => path(ROW, "#fff", 0) + gaps(100, 110, 120, 130, 140),
  double: () => path("M86 174H154V185Q120 188 86 185ZM86 200V191Q120 194 154 191V200Z", "#fff", 0),
  gap: () => path("M86 174H112V186L86 184ZM126 174H154V184L126 186Z", "#fff", 0) + gaps(101, 139),
  half: () => path("M86 174H128V187L86 184Z", "#fff", 0) + gaps(101, 114),
  three: () => tooth(98, 9, 7) + tooth(115, 10, 10) + tooth(133, 9, 7),
  milk: () => [97, 108, 120, 132, 143].map(x => oval(x, 178, 5, 6.5, "#fff", 0)).join(""),
  big: () => tooth(108, 24, 13),
  crooked: () => turn("rotate(14 130 180)", path("M122 174h13v15h-13z", "#fff", 0)),
  chipped: () => path("M103 176H119V188L112 184L108 189L103 188ZM122 176H136V188H122Z", "#fff", 0),
  hole: () => path(ROW, "#fff", 0) + gaps(100, 112, 126, 140) + oval(119, 182, 3, 3, THROAT, 0),
  gold: () => path("M110 180h12v8h-12z", GOLD, 0),
  goldrow: () => path(ROW, "#fff", 0) + path("M124 174H136V188H124Z", "#f2b52a", 0) + gaps(100, 112, 124, 136),
  braces: () => path("M86 174H154V187Q120 191 86 187Z", "#fff", 0) + line("M88 181.5Q120 185 152 181.5", 2, "#7d8fa8") + [98, 109, 120, 131, 142].map(x => box(x - 2.5, 180, 5, 5, 1, "#7d8fa8", 0)).join(""),
  bunny: () => "", bulldog: () => "",
  vampire: () => path("M97 176H109L103 192ZM131 176H143L137 192Z", "#fff", 0),
  fang: () => path("M126 176H139L133 193Z", "#fff", 0),
  shark: () => path("M86 174H154V178L146 186L139 179L130 187L120 179L110 187L101 179L94 186L86 178ZM96 202L104 190L112 198L120 189L128 198L136 190L144 202Z", "#fff", 0),
  shiny: () => path("M80 170H160V204H80Z", "#fff", 0) + line("M84 187.5Q120 191 156 187.5M100 176V200M110 176V200M120 176V200M130 176V200M140 176V200", 2, THROAT),
};
const OVER_LIP = {   // was über den Mund hinausragt
  bunny: () => path("M109 178H120V197Q120 201 116 201H113Q109 201 109 197ZM120 178H131V197Q131 201 127 201H124Q120 201 120 197Z", "#fff", 3),
  bulldog: () => both(path("M100 192L104 175L112 194Z", "#fff", 3)),
  shiny: () => path("M160 164L163 172L171 175L163 178L160 186L157 178L149 175L157 172Z", "#fff", 2.5),
};
export const BEARDS = {
  mustache: c => both(path("M120 169Q108 158 94 166Q84 172 72 165Q76 184 96 184Q112 183 120 177Z", c)),
  twirl: c => both(line("M120 172Q100 184 80 175Q66 166 73 156", 9) + line("M120 172Q100 184 80 175Q66 166 73 156", 4, c)),
  walrus: c => path("M82 176Q86 162 104 166Q114 160 120 166Q126 160 136 166Q154 162 158 176Q164 190 158 200Q148 186 136 184Q120 180 104 184Q92 186 82 200Q76 190 82 176Z", c) + line("M96 172L92 184M108 170L106 180M132 170L134 180M144 172L148 184", 3),
  full: c => path("M54 146Q62 172 86 170Q104 162 120 165Q136 162 154 170Q178 172 186 146V204Q176 236 120 240Q64 236 54 204Z", c) + line("M66 196Q70 214 80 224M88 206Q92 220 100 230M174 196Q170 214 160 224M152 206Q148 220 140 230M120 210V232", 3, INK + "60"),
  goatee: c => path("M102 196Q120 208 138 196Q138 224 120 242Q102 224 102 196Z", c),
  sailor: c => path("M54 150Q64 206 120 206T186 150V206Q176 234 120 238Q64 234 54 206Z", c) + line("M66 198Q70 214 80 223M88 212Q92 222 100 229M174 198Q170 214 160 223M152 212Q148 222 140 229M120 214V231", 3, INK + "60"),
};
const UNDER_MOUTH = ["full", "goatee", "sailor"];
export const BROWS = {
  bushy: c => both(path("M76 121Q92 104 114 117L112 126Q94 116 80 129Z", c)),
  thin: c => round(both(line("M80 119Q95 109 111 117", 4, c))),
  angry: c => both(path("M78 112L114 124V133L77 121Z", c, 3)),
  raised: c => path("M76 121Q92 104 114 117L112 126Q94 116 80 129Z", c) + turn("translate(240 -11) scale(-1 1)", path("M76 121Q92 104 114 117L112 126Q94 116 80 129Z", c)),
};
const HEART = x => `M${x} 172C${x - 34} 150 ${x - 26} 118 ${x} 134C${x + 26} 118 ${x + 34} 150 ${x} 172Z`;
const STAR = x => "M" + [...Array(10).keys()].map(i => [x + Math.sin(i * .6283) * (i % 2 ? 15 : 30), 147 - Math.cos(i * .6283) * (i % 2 ? 15 : 30)].map(v => v.toFixed(1)).join(" ")).join("L") + "Z";
const SHINE = "M82 138l12-8M88 146l16-11M130 138l12-8M136 146l16-11";
export const GLASSES = {
  round: c => oval(96, 146, 25, 25, "#ffffff30", 9) + oval(144, 146, 25, 25, "#ffffff30", 9) + [96, 144].map(x => oval(x, 146, 25, 25, "none", 4, c)).join("") + line("M116 140q4-4 8 0", 5),
  square: c => [71, 122].map(x => box(x, 124, 47, 42, 9, "#ffffff30", 10) + `<rect x="${x}" y="124" width="47" height="42" rx="9" fill="none" stroke="${c}" stroke-width="5"/>`).join("") + line("M117 140h6", 7),
  shades: c => path("M66 126Q120 118 174 126Q176 170 148 172Q126 172 122 146H118Q114 172 92 172Q64 170 66 126Z", c) + line(SHINE, 4, "#ffffff80"),
  hearts: c => [95, 145].map(x => path(HEART(x), c + "c0")).join("") + line("M114 142q6-5 12 0", 4),
  stars: c => [95, 145].map(x => path(STAR(x), c + "c0")).join("") + line("M117 140h6", 4),
  threed: () => path("M66 124H174V168H126L120 156L114 168H66Z", "#fff") + path("M74 131H112V161H74Z", "#e2402fc0", 3) + path("M128 131H166V161H128Z", "#3fb5e0c0", 3),
  monocle: c => line("M166 160Q186 178 180 204", 2.5) + oval(143, 146, 26, 28, "#ffffff30", 8) + oval(143, 146, 26, 28, "none", 4, c),
  patch: c => line("M54 118Q100 122 186 104", 5) + path("M120 124Q143 116 166 122Q170 152 146 172Q120 160 120 124Z", c),
  goggles: c => line("M52 136L72 140M188 136L168 140", 9) + path("M68 128Q68 118 80 118H160Q172 118 172 128V160Q172 174 158 174H134Q128 174 120 162Q112 174 106 174H82Q68 174 68 160Z", c + "50", 10) + path("M68 128Q68 118 80 118H160Q172 118 172 128V160Q172 174 158 174H134Q128 174 120 162Q112 174 106 174H82Q68 174 68 160Z", "none", 5, c),
};
const MASK = c => path("M54 128Q88 108 120 126Q152 108 186 128Q188 168 154 174Q134 176 120 162Q106 176 86 174Q52 168 54 128Z", c);   // liegt unter den Augen

// --- Haare ---

const cap = c => path("M66 74C64 44 92 36 120 36S176 44 174 74C152 58 88 58 66 74Z", c);
const parted = c => path("M120 35C82 24 54 46 60 92C78 88 108 72 120 46C132 72 162 88 180 92C186 46 158 24 120 35Z", c) + line("M108 44Q96 62 78 74M132 44Q144 62 162 74", 3);
const quiff = c => path("M68 70C52 36 86 10 120 22C146 2 188 20 176 50C168 38 156 42 160 56C166 60 170 66 170 72C142 52 98 52 68 70Z", c) + line("M82 46Q98 30 118 36M132 26Q150 18 164 30", 4, "#ffffff70");
const fringe = c => path("M60 84C50 26 88 16 120 16S190 26 180 84C160 92 140 94 120 94S80 92 60 84Z", c) + line("M86 60V88M103 56V91M120 54V92M137 56V91M154 60V88", 3);
const longBack = c => path("M50 70C38 6 202 6 190 70L206 200Q190 212 176 202H64Q50 212 34 200Z", c);
export const HAIR = {
  quiff, parted, fringe,
  side: c => path("M64 80C50 38 86 18 112 28L98 52C88 62 74 66 64 80ZM98 52L112 28C152 16 188 42 178 84C162 76 118 72 98 52Z", c) + line("M122 40Q144 44 160 62", 4, "#ffffff60"),
  mohawk: c => path("M100 52L88 10L106 26L112 -12L124 18L142 -8L140 24L158 8L142 52Q121 42 100 52Z", c),
  spikes: c => path("M66 72L44 52L66 52L56 24L82 38L88 4L108 32L122 -4L133 32L156 6L156 38L184 24L174 52L196 54L174 72C150 52 90 52 66 72Z", c),
  curls: c => cloud([[70, 64, 13], [170, 64, 13], [82, 46, 15], [158, 46, 15], [102, 36, 16], [138, 36, 16], [120, 32, 17], [96, 56, 14], [144, 56, 14], [120, 52, 17]], c) + line("M112 28Q120 20 128 28M92 42Q100 34 106 42M136 42Q142 34 150 42M106 56Q114 50 120 58", 3),
  afro: c => cloud([[56, 60, 17], [184, 60, 17], [52, 34, 19], [188, 34, 19], [68, 10, 20], [172, 10, 20], [94, -6, 20], [146, -6, 20], [120, -10, 20], [120, 24, 44], [84, 40, 28], [156, 40, 28], [120, 56, 26], [90, 66, 16], [150, 66, 16]], c),
  wavy: c => path("M64 80C48 30 96 6 128 20C158 10 190 36 178 84C170 66 156 74 148 62C138 76 126 62 116 70C108 58 96 74 86 62C78 70 70 70 64 80Z", c) + line("M88 38Q104 26 120 34T152 34", 3),
  blowdry: c => path("M64 80C44 36 72 6 108 14C156 0 198 30 180 82C172 62 150 56 132 62C100 68 86 54 78 58C70 62 66 70 64 80Z", c) + line("M78 42Q92 24 116 28M100 46Q134 30 164 50", 4, "#ffffff60"),
  messy: c => path("M66 76C44 70 40 50 58 50C40 34 58 16 76 28C72 4 100 -2 108 18C116 -8 146 -6 142 18C162 4 184 20 170 38C194 38 196 62 174 74C164 58 158 70 150 58C142 72 132 56 122 68C112 54 104 72 94 58C86 72 76 60 66 76Z", c),
  bob: fringe, long: parted, mullet: c => path("M62 78C58 36 90 24 120 24S182 36 178 78L164 60L152 76L138 58L122 74L106 58L92 76L78 60Z", c),
  bunches: c => both(path("M76 58C62 22 34 18 36 46C40 62 60 68 76 58Z", c) + oval(76, 56, 6, 6, "#fff")) + cap(c),
  braids: c => cap(c) + both(line("M66 70Q50 74 48 88", 14) + line("M66 70Q50 74 48 88", 7, c) + [92, 108, 124].map(y => oval(48, y, 10, 10, c)).join("") + path("M42 134H54L58 152H38Z", c) + box(40, 131, 16, 7, 3, "#fff", 3)),
  bun: c => oval(120, 22, 20, 18, c) + cap(c) + line("M108 18Q120 8 132 18", 3) + path("M104 36Q120 44 136 36L134 44Q120 50 106 44Z", "#fff", 3),
  ponytail: c => path("M124 40C116 -6 60 -10 50 32C48 50 54 62 60 66C60 40 84 28 112 46Z", c) + cap(c) + line("M66 34Q78 14 100 20", 3) + oval(117, 41, 9, 7, "#fff"),
  palm: c => path("M112 46L106 26C92 34 80 30 76 20C88 14 98 12 106 16C96 4 100 -8 110 -14C116 -6 120 2 120 10C122 0 130 -10 142 -12C146 0 140 10 134 16C144 10 158 12 166 22C158 32 146 32 134 26L128 46Z", c) + box(107, 34, 26, 9, 4, "#fff"),
  dreads: c => round([[74, 60, 52, 128], [84, 54, 66, 104], [96, 50, 84, 92], [120, 48, 120, 88], [144, 50, 156, 92], [156, 54, 174, 104], [166, 60, 188, 128]].map(([x, y, to, end]) => line(`M${x} ${y}Q${to} ${y + 8} ${to} ${end}`, 14) + line(`M${x} ${y}Q${to} ${y + 8} ${to} ${end}`, 7, c)).join("")) + cap(c),
  elvis: c => both(path("M54 98Q62 100 70 102L74 150L54 142Z", c)) + quiff(c),
  professor: c => both(cloud([[62, 78, 11], [46, 68, 13], [40, 50, 13], [52, 34, 14], [66, 52, 15]], c)) + line("M110 47Q104 36 108 26M128 46Q134 36 130 26", 4, c),
  wreath: c => both(cloud([[64, 74, 9], [56, 64, 10], [64, 54, 9]], c)),
  comb: c => both(cloud([[62, 74, 8], [56, 65, 9]], c)) + round(line("M66 60Q92 34 172 58M70 66Q100 42 176 66M64 54Q96 26 164 50", 4, c)),
  three: c => round(line("M102 49Q98 28 84 22M120 46Q118 22 126 10M138 49Q144 32 158 30", 5, c)),
  kiss: c => line("M118 47C104 22 132 6 142 22C146 36 128 40 128 28", 10) + line("M118 47C104 22 132 6 142 22C146 36 128 40 128 28", 4.5, c),
  stubble: c => line([[78, 62], [88, 55], [99, 51], [110, 49], [121, 48], [132, 49], [143, 51], [154, 56], [164, 63], [94, 62], [106, 58], [118, 57], [130, 58], [142, 61]].map(([x, y]) => `M${x} ${y}v-8`).join(""), 3.5, c),
};
const HAIR_BACK = {   // hinter der Dose
  bob: c => path("M50 70C38 8 202 8 190 70L202 142Q190 154 176 146H64Q50 154 38 142Z", c), long: longBack,
  mullet: c => path("M52 70C44 16 196 16 188 70L204 140L190 130L182 144H58L50 130L36 140Z", c),
};

// --- Hüte ---

const dome = c => path("M70 58C66 18 96 4 120 4S174 18 170 58Q120 42 70 58Z", c);
export const HATS = {
  chef: c => path("M80 58V26Q52 20 60 -6Q74 -26 96 -14Q110 -34 132 -20Q160 -30 168 -4Q172 18 150 26V58Q114 66 80 58Z", c) + line("M98 28V50M116 30V52M134 28V50", 3.5, INK + "38"),
  cap: c => path("M72 56C70 18 96 8 118 8S164 18 162 56Q118 42 72 56Z", c) + path("M72 56Q40 52 30 64Q34 74 52 70Q74 60 96 58Q84 48 72 56Z", c) + oval(118, 9, 5, 4, c) + line("M118 14V46", 3),
  beanie: c => dome(c) + path("M64 62Q64 46 74 46Q120 34 166 46Q176 46 176 62Q120 46 64 62Z", "#fff") + oval(120, 0, 13, 13, "#fff"),
  santa: c => path("M76 52c4-34 36-50 74-34-10 4-12 12-10 34z", c) + path("M72 58c0-12 72-12 74-2s-74 12-74 2z", "#fff") + oval(154, 22, 9, 9, "#fff"),
  topper: c => path("M84 48V-14Q118 -26 152 -14V48Z", c) + path("M83 32Q118 42 153 32V46Q118 56 83 46Z", RED) + path("M56 50Q118 32 180 50Q182 62 166 62Q118 48 70 62Q54 62 56 50Z", c),
  straw: c => path("M80 50Q80 10 118 8Q156 10 156 50Z", c) + path("M80 40Q118 50 156 40V52Q118 60 80 52Z", RED) + path("M40 54Q118 30 196 54Q198 68 178 66Q118 50 58 66Q38 68 40 54Z", c),
  cowboy: c => path("M82 50Q76 2 98 4Q120 16 142 4Q164 2 158 50Q120 62 82 50Z", c) + path("M82 38Q120 50 158 38V50Q120 62 82 50Z", INK, 0) + path("M30 34Q44 58 82 48Q120 60 158 48Q196 58 210 34Q212 72 166 68Q120 58 74 68Q28 72 30 34Z", c),
  flat: c => path("M62 58Q48 14 104 8Q170 2 176 42Q178 62 156 58Q116 46 80 64Q62 70 62 58Z", c) + path("M66 60Q110 38 160 54Q180 64 168 70Q122 56 82 72Q64 72 66 60Z", c) + line("M88 20Q94 34 88 52M124 8Q132 26 128 46M156 18Q160 32 156 46", 3),
  beret: c => path("M58 50Q46 20 96 12Q176 4 186 32Q190 54 150 52Q104 46 74 60Q60 62 58 50Z", c) + round(line("M124 10Q124 0 132 -4", 6)),
  post: c => path("M66 54Q60 8 118 4Q176 8 170 54Z", c) + path("M60 58Q118 36 176 58L170 72Q118 52 66 72Z", INK) + box(106, 18, 24, 17, 2, "#fff", 3) + line("M107 20L118 28L129 20", 3),
  captain: c => path("M66 38Q50 8 118 2Q188 8 172 38Z", c) + path("M70 36Q118 26 168 36V52Q118 42 70 52Z", "#2f4a80") + path("M68 56Q118 38 170 56Q162 70 118 66Q76 70 68 56Z", INK, 3) + oval(119, 30, 9, 9, GOLD),
  crown: c => path("M76 58L68 14L92 34L104 6L118 32L134 4L146 34L170 14L162 58Q118 46 76 58Z", c) + oval(118, 44, 4, 4, RED, 0) + oval(94, 47, 3, 3, "#3f7be0", 0) + oval(143, 47, 3, 3, "#3f7be0", 0),
  viking: c => both(path("M76 46C44 50 26 24 34 -8C44 12 60 18 82 20Z", "#fff3dc")) + dome(c) + path("M64 62Q64 48 74 46Q120 34 166 46Q176 48 176 62Q120 46 64 62Z", GOLD) + path("M113 42L112 12Q120 4 128 12L127 42Z", GOLD) + [80, 160].map(x => oval(x, 53, 2, 2, INK, 0)).join(""),
  party: c => path("M88 54L118 -24L150 54Q119 64 88 54Z", c) + path("M96 34L103 16L142 36L147 48ZM107 5L113 -11L127 0L133 14Z", "#ffffffb0", 0) + path("M88 54L118 -24L150 54Q119 64 88 54Z") + oval(118, -24, 10, 10, GOLD),
  propeller: c => dome(c) + line("M120 6V42M94 12Q88 26 90 48M146 12Q152 26 150 48", 3) + line("M120 6V-10", 6) + path("M120 -10Q92 -28 78 -14Q92 0 120 -10Z", RED, 3) + path("M120 -10Q148 8 162 -6Q148 -20 120 -10Z", "#3f7be0", 3) + oval(120, -10, 5, 5, GOLD, 3),
  pot: c => path("M70 12H170V54Q120 70 70 54Z", c) + path("M170 24H214Q222 24 222 31T214 38H170Z", INK) + oval(120, 12, 50, 8, c) + line("M82 26V48", 5, "#ffffff80"),
  headband: c => path("M66 66Q120 40 174 66L172 78Q120 54 68 78Z", c),
  headphones: c => line("M50 122C34 6 206 6 190 122", 15) + line("M50 122C34 6 206 6 190 122", 7, c) + both(box(36, 108, 26, 48, 12, c) + line("M56 116V148", 3)),
  ribbon: c => turn("rotate(12 150 42)", path("M150 42Q130 16 110 24Q104 42 112 58Q132 62 150 42Z", c) + path("M150 42Q170 16 190 24Q196 42 188 58Q168 62 150 42Z", c) + oval(150, 41, 9, 10, c) + line("M120 36Q132 36 140 40M180 36Q168 36 160 40", 3)),
  flowers: c => [[70, 62], [88, 52], [108, 46], [130, 46], [151, 51], [170, 61]].map(([x, y], i) => [0, 72, 144, 216, 288].map(a => oval(+(x + 6.5 * Math.cos(a / 57.3)).toFixed(1), +(y + 6.5 * Math.sin(a / 57.3)).toFixed(1), 5, 5, i % 2 ? "#fff" : c, 2)).join("") + oval(x, y, 4, 4, GOLD, 0)).join(""),
  bunny: c => both(path("M98 50C70 22 68 -30 88 -33C106 -30 112 12 110 46Z", c) + path("M97 34C82 14 80 -14 88 -18C97 -14 102 12 102 34Z", "#ffb1bd", 0)),
  cat: c => both(path("M66 62L62 14L102 42Z", c) + path("M73 46L71 28L88 41Z", "#ffb1bd", 0)),
  horns: c => both(path("M74 58C52 44 50 16 68 -2C68 16 80 28 100 36Z", c)),
  tiara: c => path("M74 58L70 40L88 44L96 22L108 38L120 8L132 38L144 22L152 44L170 40L166 58Q120 36 74 58Z", c) + path("M120 22L127 32L120 43L113 32Z", "#8ccbf5", 3) + [92, 148].map(x => oval(x, 43, 3, 3, "#e23f83", 0)).join(""),
  sunhat: c => path("M14 58Q46 30 120 30T226 58Q196 78 120 62T14 58Z", c) + path("M72 44Q74 -4 120 -4T168 44Q120 58 72 44Z", c) + path("M71 34Q120 50 169 34V46Q120 62 71 46Z", "#e23f83", 3) + path("M168 40L196 28L190 44L198 58Z", "#e23f83", 3),
  laurel: c => both([[58, 74, -84], [61, 57, -66], [72, 45, -44], [87, 38, -28], [103, 35, -14]].map(([x, y, a]) =>
    turn(`rotate(${a} ${x} ${y})`, path(`M${x - 11} ${y}Q${x - 2} ${y - 15} ${x + 17} ${y - 10}Q${x + 14} ${y + 5} ${x - 11} ${y}Z`, c, 3.5))).join("")),
  halo: c => line("M76 4A44 12 0 1 0 164 4A44 12 0 1 0 76 4", 14) + line("M76 4A44 12 0 1 0 164 4A44 12 0 1 0 76 4", 7, c),
};
const BEHIND_HEAD = ["halo"];

// --- Kleidung ---

const sag = [186, 200, 208, 213, 214, 212, 206, 196];
export const PATTERNS = {
  rings: c => [160, 174, 188, 202, 216, 230].map(y => line(`M40 ${y - 8}Q120 ${y + 24} 200 ${y - 8}`, 7, c)).join(""),
  stripes: c => [56, 72, 88, 104, 120, 136, 152, 168, 184].map(x => line(`M${x} 140V240`, 6, c)).join(""),
  pinstripes: c => [60, 74, 88, 102, 138, 152, 166, 180].map(x => line(`M${x} 140V240`, 2, c)).join(""),
  dots: c => [[60, 178], [72, 194], [58, 200], [84, 208], [100, 212], [72, 214], [118, 216], [136, 212], [154, 208], [168, 194], [182, 178], [170, 214], [184, 200]].map(([x, y]) => oval(x, y, 3.5, 3.5, c, 0)).join(""),
  plaid: c => [58, 78, 98, 118, 138, 158, 178].map(x => line(`M${x} 140V240`, 6, c)).join("") + [178, 196, 214].map(y => line(`M40 ${y - 8}Q120 ${y + 24} 200 ${y - 8}`, 6, c)).join(""),
  flowers: c => [[62, 184], [80, 206], [104, 217], [140, 216], [162, 204], [180, 182], [60, 208], [180, 208]].map(([x, y], i) => [0, 72, 144, 216, 288].map(a => oval(+(x + 5 * Math.cos(a / 57.3)).toFixed(1), +(y + 5 * Math.sin(a / 57.3)).toFixed(1), 3.5, 3.5, i % 2 ? c : "#fff", 0)).join("") + oval(x, y, 2.5, 2.5, GOLD, 0)).join(""),
  knit: c => [58, 74, 90, 106, 122, 138, 154, 170].map((x, i) => line(`M${x} ${sag[i]}l4 5l4-5l4 5l4-5`, 3, c)).join(""),
  hivis: c => both(line("M62 172L66 220", 9, c)) + line("M50 208Q120 240 190 208", 9, c),
  camo: c => path("M52 170Q70 172 72 188Q60 196 50 190ZM80 200Q98 198 102 212Q92 222 78 216ZM120 206Q142 206 144 220Q128 230 116 222ZM158 192Q174 184 184 194Q182 208 164 206ZM170 214Q184 212 188 224L166 226ZM54 206Q66 204 68 218L56 224Z", c, 0),
};
export const EXTRAS = {   // Einzelteile auf der Brust und im Gesicht
  bow: c => path("M120 209L94 197V223ZM120 209L146 197V223Z", c) + box(113, 202, 14, 14, 4, c),
  tie: c => path("M113 214H127L134 238L120 250L106 238Z", c) + path("M110 202H130L126 215H114Z", c),
  loosetie: c => path("M124 218L140 240L128 250L113 240Z", c) + turn("rotate(-14 122 212)", path("M112 205H132L128 219H116Z", c)),
  collar: c => both(path("M119 206L96 192L82 204L104 220Z", c)),
  buttons: c => [212, 222].map(y => oval(120, y, 3, 3, c, 0)).join(""),
  bib: c => path("M84 200Q120 212 156 200V240H84Z", c) + both(path("M55 92L66 92L86 208L76 210Z", c)) + both(oval(82, 206, 4.5, 4.5, GOLD, 3)) + box(108, 214, 24, 14, 3, c, 3),
  braces: c => both(path("M56 92L67 92L78 208L67 206Z", c)),
  vest: c => both(path("M54 98Q62 101 68 102L74 190L104 226Q74 222 54 206Z", c)) + both(oval(96, 211, 2.5, 2.5, "#fff", 0)),
  lapels: c => both(path("M54 150L74 186L112 226Q74 224 54 206Z", c) + path("M66 170L96 190L88 200L100 216L74 186Z", c, 3)),
  apron: c => both(line("M58 92L77 200", 9) + line("M58 92L77 200", 4, c)) + path("M78 197Q120 212 162 197L170 240H70Z", c) + box(102, 214, 36, 14, 3, c, 3),
  lacing: c => both(path("M55 92L67 92L80 206L69 204Z", c)) + path("M72 188Q120 212 168 188L166 204Q120 226 74 204Z", c) + oval(120, 208, 6, 6, "#f3e4c4", 3),
  zip: c => line("M120 205V232", 3, c) + box(116, 208, 8, 9, 2, c, 2.5),
  belt: c => line("M56 214Q120 244 184 214", 13) + line("M56 214Q120 244 184 214", 6, c) + box(109, 221, 22, 15, 3, GOLD),
  scarf: c => path("M48 178Q120 222 192 178V200Q120 244 48 200Z", c) + path("M76 212L98 219L94 250L70 244Z", c) + line("M74 236L96 241", 3) + line("M78 192L74 212M104 200L102 221M134 200L136 221M160 193L166 211", 3),
  bandana: c => path("M52 176Q120 220 188 176L186 190Q160 208 120 238Q80 208 54 190Z", c) + [[82, 202], [102, 212], [120, 222], [138, 212], [158, 202]].map(([x, y]) => oval(x, y, 3, 3, "#fff", 0)).join(""),
  skirt: c => path("M51 188Q120 224 189 188L209 221Q120 247 31 221Z", c) + line("M74 203L62 229M98 208L93 234M142 208L147 234M166 203L178 229", 3) + line("M51 188Q120 224 189 188", 7) + line("M51 188Q120 224 189 188", 2.5, "#ffffffa0"),
  tutu: c => path("M49 190Q120 226 191 190L226 204Q222 218 208 214Q198 230 182 224Q168 240 150 232Q136 246 120 236Q104 246 90 232Q72 240 58 224Q42 230 32 214Q18 218 14 204Z", c) + line("M34 206Q46 214 60 208Q72 222 92 216Q104 228 120 221Q136 228 148 216Q168 222 180 208Q194 214 206 206", 3) + line("M49 190Q120 226 191 190", 7) + line("M49 190Q120 226 191 190", 2.5, "#ffffffc0"),
  boa: c => cloud([[56, 232, 8], [54, 220, 10], [57, 208, 9], [55, 196, 11], ...Array.from({ length: 14 }, (_, i) => [+(50 + i * 10.8).toFixed(1), +(172 + i * (13 - i) * .92).toFixed(1), i % 2 ? 10 : 12])], c),
  chain: c => line("M64 186Q120 236 176 186", 9) + line("M64 186Q120 236 176 186", 4.5, c) + oval(120, 218, 9, 9, c),
  pearls: c => [[66, 188], [76, 198], [88, 205], [102, 210], [117, 212], [132, 211], [146, 207], [159, 200], [170, 191]].map(([x, y]) => oval(x, y, 6.5, 6.5, c, 3)).join(""),
  medal: c => path("M140 196L150 214L160 212L156 192ZM172 186L160 212L168 208L180 182Z", c, 3) + oval(158, 217, 9, 9, GOLD, 3),
  pocket: c => box(140, 204, 22, 16, 3, c, 3),
  number: c => path("M103 212L111 208H114V228H107V215L103 216ZM126 207C133 207 137 211 137 218S133 229 126 229S115 225 115 218S119 207 126 207ZM126 213C123 213 122 215 122 218S123 223 126 223S130 221 130 218S129 213 126 213Z", c, 0),
  star: c => path("M156 200L160 208L169 209L162 215L164 224L156 219L148 224L150 215L143 209L152 208Z", c, 3),
  heart: c => path("M156 222C138 210 146 198 156 205C166 198 174 210 156 222Z", c, 3),
  sale: c => turn("rotate(-12 166 200)", path("M166 182L171 188L179 185L180 193L188 196L184 203L189 210L181 212L180 220L172 218L166 224L160 218L152 220L151 212L143 210L148 203L144 196L152 193L153 185L161 188Z", c, 3) + line("M172 195L160 211", 3, "#fff") + oval(161, 198, 2.5, 2.5, "none", 2.5, "#fff") + oval(171, 208, 2.5, 2.5, "none", 2.5, "#fff")),
  barcode: () => box(140, 200, 34, 22, 2, "#fff", 3) + line("M145 204V218M151 204V218M154 204V218M164 204V218M170 204V218", 1.8) + line("M147.500 204V218M160 204V218", 3),
  earrings: c => both(oval(50, 160, 6, 8, "none", 6) + oval(50, 160, 6, 8, "none", 3, c)),
  plaster: c => turn("rotate(-28 170 166)", box(154, 160, 32, 13, 6, c, 3) + box(164, 160, 12, 13, 0, "#ffffff70", 0)),
  freckles: c => both([[66, 166], [74, 172], [80, 164], [72, 160], [84, 171]].map(([x, y]) => oval(x, y, 2, 2, c, 0)).join("")),
  spot: c => oval(160, 176, 3, 3, c, 0),
};
const ON_BODY = ["bib", "braces", "vest", "lapels", "apron", "lacing"];   // sie enden am Rand der Dose
const ON_FACE = ["freckles"];   // unter den Wangen und allem anderen
export const BACKS = {
  cape: c => path("M58 104Q34 170 24 238Q48 228 72 240Q96 230 120 240Q144 230 168 240Q192 228 216 238Q206 170 182 104Z", c),
  angel: c => both(path("M58 128C30 84 -6 82 -20 104C-12 104 -10 110 -12 116C-4 114 0 120 -4 128C6 126 10 134 6 142C18 140 24 148 20 158C36 156 46 162 58 176Z", c) + line("M-12 116Q14 112 34 124M-4 128Q18 128 36 140M6 142Q24 142 38 154", 3)),
  butterfly: c => both(path("M58 142C44 88 0 66 -20 92C-32 120 4 142 58 150Z", c) + path("M58 152C20 146 -4 172 6 196C20 214 50 190 58 160Z", c) + oval(4, 108, 10, 9, "#ffffffa0", 3) + oval(24, 182, 7, 7, "#ffffffa0", 3)),
  bat: c => both(path("M58 118C36 90 10 84 -22 76C-14 94 -18 108 -24 122C-12 118 -2 124 0 138C10 130 22 136 24 152C34 146 46 154 58 172Z", c) + line("M-22 76Q10 100 0 138M-22 76Q26 100 24 152", 3)),
};
export const PROPS = {   // in der linken Hand. Auf Gabel und Löffel landet das Essen.
  fork: c => line("M23 128V62M13 34v18c0 13 20 13 20 0V34M23 34v18", 5, c),
  spoon: c => line("M23 128V58", 5) + oval(23, 44, 12, 17, c),
  sausage: c => line("M23 128V62M23 34v18", 5) + turn("rotate(-16 23 40)", box(-4, 30, 54, 19, 9.5, c) + round(line("M6 37q3 5 0 7M20 37q3 5 0 7M34 37q3 5 0 7", 3))) + line("M13 28v22M33 24v22", 5),
  ice: c => oval(23, 62, 17, 16, c) + path("M7 68H39L23 112Z", "#e9b56a") + line("M14 74L28 98M32 74L18 98", 2.5) + oval(17, 56, 4, 3, "#ffffffa0", 0),
  flower: c => line("M23 128V56", 6) + line("M23 128V56", 2.5, "#63b34b") + path("M23 100Q36 88 44 94Q38 106 23 106Z", "#63b34b", 3) + [0, 60, 120, 180, 240, 300].map(a => oval(+(23 + 13 * Math.cos(a / 57.3)).toFixed(1), +(42 + 13 * Math.sin(a / 57.3)).toFixed(1), 9, 9, c, 3)).join("") + oval(23, 42, 7, 7, GOLD, 3),
  balloon: c => line("M23 118Q14 84 24 40", 2.5) + path("M24 34L18 44H30Z", c, 3) + path("M24 36C2 26 -2 -26 24 -28C50 -26 46 26 24 36Z", c) + round(line("M12 -8Q14 -18 22 -20", 4, "#ffffffb0")),
  wand: c => line("M23 128V50", 8) + line("M23 60V54M23 128V121", 4, "#fff") + path("M23 16L29 31L45 32L33 42L37 58L23 49L9 58L13 42L1 32L17 31Z", c),
  microphone: c => path("M17 128L15 78H31L29 128Z", INK) + oval(23, 64, 14, 15, c) + line("M10 60H36M11 70H35M23 50V79", 2),
  flag: c => line("M23 128V14", 5) + path("M23 18Q8 8 -18 20V54Q8 42 23 52Z", c) + oval(23, 12, 4, 4, GOLD, 3),
  umbrella: c => line("M23 128V24", 5) + path("M-18 42A41 40 0 0 1 64 42Q50 33 37 42Q23 33 9 42Q-4 33 -18 42Z", c) + line("M23 4Q8 18 9 42M23 4Q38 18 37 42M23 4V-4", 3),
  handbag: c => line("M4 142Q8 112 23 112T42 142", 5) + path("M-6 140H52L58 174Q23 184 -12 174Z", c) + line("M-8 152Q23 162 54 152", 3) + oval(23, 157, 5, 5, GOLD, 3),
  letter: c => box(-8, 66, 58, 40, 4, c) + line("M-6 69L21 90L48 69", 3.5),
  trident: c => line("M23 134V52", 6, c) + path("M23 18L30 32H26V50H36V34H32L38 20L44 34H41V58H5V34H2L8 20L14 34H10V50H20V32H16Z", c, 3),
  none: () => "",
};

// --- Ein Aussehen ---

const TABLES = { print: PRINTS, tin: TINS, teeth: TEETH, hair: HAIR, beard: BEARDS, brows: BROWS, glasses: { ...GLASSES, mask: 1 }, lashes: { long: 1 }, top: { long: 1, short: 1, bare: 1 }, pattern: PATTERNS, extras: EXTRAS,
  hat: HATS, back: BACKS, prop: PROPS };
const COLORS = ["can", "meat", "cheeks", "eyes", "lips", "sleeves", "trousers", "socks", "shoes", "gloves"];   // Teile, von denen es nur die Farbe gibt
const COLORLESS = ["tin", "teeth", "lashes"];
export const BASE = { can: "#fff0d2", meat: "#ff9db0", tin: "silver", teeth: "below", prop: "fork" + INK, shoes: INK, gloves: "#ffffff" };
export const MOST_EXTRAS = 8;

/** "crown#f7c232" -> ["crown", "#f7c232"] */
export const split = value => { const [name, color] = (value || "").split("#"); return [name, color ? "#" + color : ""]; };

function known(slot, value) {
  if (typeof value !== "string" || !/^[a-z]{0,20}(#[0-9a-f]{6})?$/.test(value)) return false;
  const [name, color] = split(value);
  if (COLORS.includes(slot)) return !name && Boolean(color);
  return Object.hasOwn(TABLES, slot) && Object.hasOwn(TABLES[slot], name) && Boolean(color) !== COLORLESS.includes(slot);
}

/** Nur, was es wirklich gibt und vom Original abweicht, immer in derselben Reihenfolge */
export function clean(look) {
  const out = {};
  for (const slot of [...COLORS, ...Object.keys(TABLES)]) {
    const value = look && Object.hasOwn(look, slot) ? look[slot] : null;
    if (slot === "extras") {
      const seen = new Set(), some = Array.isArray(value) ? value.filter(one => known(slot, one) && !seen.has(split(one)[0]) && seen.add(split(one)[0])).slice(0, MOST_EXTRAS) : [];
      if (some.length) out.extras = some;
    } else if (known(slot, value) && value !== BASE[slot]) out[slot] = value;
  }
  return out;
}

let drawn = 0;
/** Der Inhalt der Zeichnung. Mit mood nur diese eine Miene, für Bilder; sonst alle, dieter.css zeigt dann die passende. */
export function draw(look, mood = "") {
  const z = { ...BASE, ...clean(look) }, extras = (z.extras || []).map(split), id = "d" + ++drawn;
  const put = (table, value) => { const [name, color] = split(value); return table[name] ? table[name](color) : ""; };
  const face = (moods, name, inner) => !mood || moods.includes(mood) ? `<g class="${name}">${inner}</g>` : "";
  const clip = (which, inner) => inner && `<g clip-path="url(#${id}${which})">${inner}</g>`;
  const some = test => extras.filter(([name]) => test(name)).map(([name, color]) => EXTRAS[name](color)).join("");
  const [top, cloth] = split(z.top), [pattern, ink] = split(z.pattern), [glasses, frame] = split(z.glasses), [prop] = split(z.prop), hat = split(z.hat)[0], beard = split(z.beard)[0];
  const [wall, rim, lid, groove] = TINS[z.tin], shade = CANS[z.can]?.[0] || darker(z.can), sleeve = z.sleeves || cloth, sleeved = top && top !== "bare";
  const arm = (long, short) => { const d = top === "short" ? short : long; return round(line(d, 21) + line(d, 13, sleeve)) + (pattern === "rings" ? line(d, 13, ink).replace("/>", ' stroke-dasharray="6 7" stroke-dashoffset="3"/>') : ""); };
  const kissed = (d, width) => z.lips ? round(line(d, width, z.lips)) : "";   // Lippenstift, unter dem Mund
  const eyes = z.eyes ? [97, 143].map(x => oval(x, 148, 12.5, 12.5, z.eyes, 0)).join("") : "";
  return oval(120, 246, 80, 8, INK, 0).replace("/>", ' opacity=".16"/>') + put(BACKS, z.back) + `<g class="hair">${put(HAIR_BACK, z.hair)}</g>` +
    `<g class="limbs" stroke-linecap="round">${line("M98 218v20M142 218v20", 7)}${z.trousers ? line("M98 218v16M142 218v16", 19) + line("M98 214v18M142 214v18", 11, z.trousers) : ""}${
      z.socks ? line("M98 226v14M142 226v14", 13) + line("M98 224v16M142 224v16", 7, z.socks) : ""}${line("M186 158c22 4 34 20 28 40", 7)}</g>` +
    path("M80 244c0-8 22-10 24 0zM136 244c2-10 24-8 24 0z", z.shoes, z.shoes === INK ? 0 : 3.5) +
    `<g class="fork"${["fork", "spoon"].includes(prop) ? ' data-plate=""' : ""} stroke-linecap="round">${line("M54 158c-24 2-34-16-31-36", 7)}${put(PROPS, z.prop)}${sleeved ? arm("M54 158c-24 2-33-12-31-24", "M58 158q-10 0-17-7") : ""}${oval(23, 118, 10, 10, z.gloves)}</g>` +
    (sleeved ? arm("M186 158c22 4 33 16 29 32", "M182 157q10 1 18 8") : "") + oval(213, 200, 10, 10, z.gloves) +
    `<g class="can"><g class="lid">${turn("rotate(-52 196 45)", oval(196, 45, 60, 17, lid))}${turn("rotate(-52 197 46)", oval(197, 46, 46, 11, "none", 3, groove))}${turn("rotate(-52 205 36)", oval(205, 36, 13, 6))}</g>` +
    (BEHIND_HEAD.includes(hat) ? `<g class="own-hat">${put(HATS, z.hat)}</g>` : "") +
    `<clipPath id="${id}b"><path d="${BODY}"/></clipPath><clipPath id="${id}c"><path d="${COLLAR}"/></clipPath><clipPath id="${id}l"><path d="${LABEL}"/></clipPath><clipPath id="${id}m"><path d="${MOUTH}"/></clipPath>` +
    path(BODY, wall) + path(LABEL, mood === "sick" ? "#b9cf5a" : z.can).replace("<path", '<path class="label"') + clip("l", put(PRINTS, z.print)) + (z.print ? path(LABEL) : "") +
    `<path class="shade" d="M168 110c8-3 14-6 18-10v94c-4 5-10 8-18 11z" fill="${mood === "sick" ? "#8fa632" : shade}" opacity=".55"/>` +
    (top ? clip("b", path(COLLAR, cloth, 0) + clip("c", put(PATTERNS, z.pattern)) + path(COLLAR)) : "") + clip("b", some(name => ON_BODY.includes(name))) + (top || extras.length ? path(BODY) : "") +
    oval(120, 76, 68, 20, rim) + oval(120, 76, 59, 14, THROAT, 0) + path(MEAT, z.meat) + `<path d="M82 66c6-6 14-9 24-10" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/>` +
    [[140, 66, 3], [156, 74, 2.5], [112, 76, 2.5]].map(([x, y, r]) => oval(x, y, r, r, z.meat === BASE.meat ? "#d8405f" : darker(z.meat), 0)).join("") +
    `<g class="hair">${put(HAIR, z.hair)}</g>` + (hat && !BEHIND_HEAD.includes(hat) ? `<g class="own-hat">${put(HATS, z.hat)}</g>` : "") + face([], "hat", HATS.santa("#c01038")) +
    (UNDER_MOUTH.includes(beard) ? put(BEARDS, z.beard) : "") + some(name => ON_FACE.includes(name)) + face(["happy", "laugh", "wink"], "cheeks", both(oval(74, 170, 11, 7, z.cheeks || cheeksOf(z.can), 0))) +
    (glasses === "mask" ? MASK(frame) : "") +
    face(["happy", "wink", "hungry", "sniff", "learn", "sick"], "eyes", (mood === "wink" ? "" : oval(143, 146, 18, 21, "#fff")) + oval(97, 146, 18, 21, "#fff")) +
    face(["happy", "wink", "hungry", "sniff", "learn", "sick"], "pupils", mood === "wink" ? eyes.slice(0, eyes.length / 2) + oval(97, 148, 8.5, 8.5, INK, 0) + oval(100, 145, 2.6, 2.6, "#fff", 0) :
      eyes + [97, 143].map(x => oval(x, 148, z.eyes ? 7 : 8.5, z.eyes ? 7 : 8.5, INK, 0) + oval(x + 3, 145, 2.6, 2.6, "#fff", 0)).join("")) +
    face(["laugh"], "shut", round(line(mood ? "M82 152c7-14 23-14 30 0M128 152c7-14 23-14 30 0" : "M82 148c7 8 23 8 30 0M128 148c7 8 23 8 30 0", 5))) + (mood === "wink" ? round(line("M128 152c7-14 23-14 30 0", 5)) : "") +
    (z.lashes ? round(both(line("M81 133L70 127M86 127L78 118M94 124L90 113", 4))) : "") + (GLASSES[glasses] ? `<g class="own-glasses">${put(GLASSES, z.glasses)}</g>` : "") +
    face(["learn"], "glasses", glasses && glasses !== "mask" ? "" : oval(96, 146, 26, 26, "none", 5) + oval(144, 146, 26, 26, "none", 5) + line("M116 140q4-4 8 0", 5)) + put(BROWS, z.brows) +
    face(["happy", "laugh", "wink"], "mouth-happy", kissed(MOUTH, 13) + path(MOUTH, THROAT, 0) + clip("m", path("M106 194c8-6 22-6 28-1-6 5-21 5-28 1z", TONGUE, 0) + TEETH[z.teeth]()) + path(MOUTH).replace("/>", ' stroke-linejoin="round"/>') + (OVER_LIP[z.teeth]?.() || "")) +
    face(["sniff", "learn"], "mouth-flat", kissed("M106 186q14 7 28 0", 13) + round(line("M106 186q14 7 28 0", 5))) + face(["sick"], "mouth-sick", round(line("M92 192q7-12 14-3t14 0 14 0 14 3", 5))) +
    face(["hungry"], "mouth-hungry", (z.lips ? oval(120, 188, 19, 16, "none", 9, z.lips) : "") + oval(120, 188, 17, 14, THROAT) + path("M110 196c6-5 14-5 20 0-5 6-15 6-20 0z", TONGUE, 0)) +
    face([], "sniffs", round(line("M64 194q-7 5-3 12M176 194q7 5 3 12", 3.5))) + (beard && !UNDER_MOUTH.includes(beard) ? put(BEARDS, z.beard) : "") +
    some(name => !ON_BODY.includes(name) && !ON_FACE.includes(name)) + "</g>";
}

const ON_CHEST = ["bow", "tie", "loosetie", "collar", "buttons", "zip", "number"], ON_POCKET = ["medal", "pocket", "star", "heart", "sale", "barcode"], ON_CHEEK = ["plaster", "spot"];   // fürs Regal näher heran
/** Ein Teil allein, fürs Regal: [Ausschnitt, Zeichnung]. Nur das Nötigste drumherum, davon stehen viele nebeneinander. */
export function sketch(slot, value, look) {
  const z = { ...BASE, ...clean(look) }, [name, color] = split(value), id = "s" + ++drawn, [wall, rim] = TINS[slot === "tin" ? name : z.tin];
  const clip = (d, inner) => `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`;
  const head = path("M52 76v24c0 12 30 22 68 22s68-10 68-22V76z", wall) + oval(120, 76, 68, 20, rim) + path(MEAT, z.meat), face = box(0, 60, 240, 220, 0, z.can, 0);
  const eyes = both(oval(97, 146, 18, 21, "#fff") + oval(97, 148, 8.5, 8.5, INK, 0)), mouth = path(MOUTH, THROAT), can = path(BODY, wall) + path(LABEL, z.can), smile = both(oval(97, 146, 5, 5, INK, 0)) + line("M106 178q14 9 28 0", 5);
  const part = table => table[name]?.(color) || "";
  switch (slot) {
    case "hair": return ["28 -36 184 184", part(HAIR_BACK) + head + part(HAIR)];
    case "hat": return ["28 -40 184 184", BEHIND_HEAD.includes(name) ? part(HATS) + head : head + part(HATS)];
    case "teeth": return ["74 138 100 100", face + path(MOUTH, THROAT, 0) + clip(MOUTH, path("M106 194c8-6 22-6 28-1-6 5-21 5-28 1z", TONGUE, 0) + part(TEETH)) + path(MOUTH) + part(OVER_LIP)];
    case "beard": return ["42 118 156 156", face + (UNDER_MOUTH.includes(name) ? part(BEARDS) + mouth : mouth + part(BEARDS))];
    case "brows": return ["66 92 108 108", face + eyes + part(BROWS)];
    case "lashes": return ["66 92 108 108", face + eyes + (name ? round(both(line("M81 133L70 127M86 127L78 118M94 124L90 113", 4))) : "")];
    case "glasses": return ["50 76 140 140", face + (name === "mask" ? MASK(color) + eyes : eyes + part(GLASSES))];
    case "print": return ["40 66 160 160", can + clip(LABEL, part(PRINTS)) + path(LABEL)];
    case "tin": return ["36 -4 220 236", turn("rotate(-52 196 45)", oval(196, 45, 60, 17, TINS[name][2])) + can + oval(120, 76, 68, 20, rim) + path(MEAT, z.meat)];
    case "top": case "pattern": {
      const [top, cloth] = split(slot === "top" ? value : z.top), sleeve = top === "long" ? "M54 158c-24 2-33-12-31-24" : "M58 158q-10 0-17-7";
      return [slot === "top" ? "4 86 232 160" : "58 136 124 124", both(["long", "short"].includes(top) ? round(line(sleeve, 21) + line(sleeve, 13, z.sleeves || cloth)) : "") + can + (top ? clip(BODY, path(COLLAR, cloth, 0) + `<g>${slot === "pattern" ? clip(COLLAR, part(PATTERNS)).replaceAll(id, id + "p") : ""}</g>` + path(COLLAR)) : "") + smile];
    }
    case "extras": return [["skirt", "tutu", "boa"].includes(name) ? "14 62 212 212" : ON_CHEEK.includes(name) ? "104 112 90 90" : name === "freckles" ? "54 110 132 132" : ON_POCKET.includes(name) ? "106 162 86 86" : ON_CHEST.includes(name) ? "74 158 98 98" : "34 84 172 172", can + (ON_BODY.includes(name) ? clip(BODY, part(EXTRAS)) + path(BODY) : part(EXTRAS)) + smile];
    case "back": return ["-28 10 296 296", part(BACKS) + can + smile];
    case "prop": return [name === "handbag" ? "-39 84 124 124" : ["balloon", "umbrella"].includes(name) ? "-58 -36 162 162" : name === "flag" ? "-40 6 126 126" : "-33 20 112 112", part(PROPS) + oval(23, 118, 10, 10, z.gloves)];
  }
  return ["0 0 1 1", ""];
}

/** Ein vollständiges Bild als Text. zoom: 0 nur das Gesicht, 1 die ganze Figur */
export function picture(look, { mood = "happy", zoom = 1, circle = false, color = "", size = 512 } = {}) {
  const wide = 150 + 180 * zoom, x = 120 - wide / 2, y = 152 - 45 * zoom - wide / 2, at = `x="${x}" y="${y}" width="${wide}" height="${wide}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${wide} ${wide}" width="${size}" height="${size}">` + (circle ? `<clipPath id="rund"><circle cx="120" cy="${y + wide / 2}" r="${wide / 2}"/></clipPath><g clip-path="url(#rund)">` : "<g>") +
    (color ? `<rect ${at} fill="${color}"/>` : "") + draw(look, mood) + "</g></svg>";
}

// --- Fertige Kostüme ---

export const COSTUMES = {
  original: {},
  butcher: { can: "#e2402f", top: "short#ffffff", pattern: "stripes#f08a8a", extras: ["apron#ffffff"], beard: "mustache#4a2a18", teeth: "row" },
  uncle: { can: "#ffc79c", hair: "wreath#8a6a4a", top: "long#7fae7a", pattern: "plaid#5d8a58", extras: ["braces#8a4a22", "collar#7fae7a"], teeth: "goldrow" },
  rocker: { can: "#3c3844", hair: "elvis#15101a", extras: ["chain#f2b52a"], teeth: "gold", glasses: "shades#3b0a18", prop: "microphone#dfe7eb" },
  punk: { can: "#63b34b", hair: "mohawk#ff4f8b", top: "bare#2b2733", pattern: "dots#d5dde2", teeth: "bulldog", shoes: "#d8342f", brows: "angry#ff4f8b" },
  lady: { can: "#c3a6ee", hair: "bun#8a4a22", extras: ["pearls#ffffff", "earrings#f7c232"], lashes: "long", shoes: "#d8342f", teeth: "row", prop: "flower#ff6f9c" },
  boss: { can: "#8ccbf5", hair: "side#4a2f1c", top: "long#ffffff", sleeves: "#3c3844", extras: ["lapels#3c3844", "tie#d8342f"], teeth: "goldrow", glasses: "square#3b0a18" },
  captain: { can: "#2fb5ac", beard: "sailor#f4f1ee", top: "long#ffffff", pattern: "rings#2f4a80", hat: "captain#ffffff", teeth: "none" },
  hippie: { can: "#ff8a2b", hair: "long#a8652f", hat: "headband#d8342f", top: "long#7b4fa8", pattern: "flowers#ffd0e0", beard: "mustache#a8652f", glasses: "round#f7c232", teeth: "gap" },
  farmer: { can: "#fff0d2", hat: "straw#f0cf7a", extras: ["bib#4f78b8", "freckles#c98a5a"], trousers: "#4f78b8", teeth: "big", shoes: "#63b34b", prop: "trident#8a5433" },
  king: { can: "#b3203f", hat: "crown#f7c232", back: "cape#7b4fa8", beard: "full#f4f1ee", teeth: "goldrow", tin: "gold" },
  hero: { can: "#2f4a80", back: "cape#d8342f", glasses: "mask#d8342f", extras: ["star#f7c232"], shoes: "#d8342f", gloves: "#d8342f", teeth: "row" },
  professor: { can: "#a5e3c4", hair: "professor#f4f1ee", brows: "bushy#f4f1ee", glasses: "round#3b0a18", top: "long#ffffff", extras: ["pocket#ffffff", "loosetie#1f7a85"], prop: "spoon#dfe7eb" },
  vampire: { can: "#ffffff", hair: "side#1f1c26", back: "bat#3c3844", extras: ["bow#d8342f"], teeth: "vampire", eyes: "#d8342f", prop: "none#ffffff", brows: "angry#1f1c26" },
  viking: { can: "#e0c08f", hat: "viking#a9b4bd", hair: "braids#e2902f", beard: "walrus#e2902f", extras: ["belt#8a5433"], teeth: "chipped", prop: "sausage#c0563f" },
  tourist: { can: "#ff9c80", hat: "straw#f0cf7a", top: "short#1f9a94", pattern: "flowers#ff8fb0", extras: ["collar#1f9a94"], glasses: "shades#3b0a18", teeth: "row", socks: "#ffffff", prop: "ice#ffa9c4" },
  ballet: { can: "#ffa9c4", lips: "#d8342f", shoes: "#e23f83", hair: "bun#5b3219", hat: "tiara#f7c232", extras: ["tutu#ffffff"], lashes: "long", teeth: "row", prop: "wand#f7c232" },
  premiere: { can: "#b3203f", lips: "#d8342f", gloves: "#3c3844", hair: "wavy#2f1c14", top: "bare#3c3844", extras: ["skirt#3c3844", "pearls#ffffff", "earrings#f7c232"], lashes: "long", teeth: "row", prop: "handbag#f7c232" },
  street: { can: "#2fb5ac", lips: "#e23f83", beard: "full#2f1c14", hat: "flowers#e23f83", extras: ["skirt#f7c232", "boa#e23f83"], lashes: "long", teeth: "gap", prop: "balloon#d8342f" },
  olympus: { can: "#8ccbf5", tin: "gold", hat: "laurel#f7c232", beard: "full#f4f1ee", top: "bare#ffffff", back: "cape#ffffff", extras: ["belt#f7c232"], shoes: "#e2b64c", teeth: "shiny", prop: "trident#f7c232" },
  angel: { can: "#ffffff", back: "angel#ffffff", hat: "halo#f7c232", hair: "curls#f0c04a", lashes: "long", eyes: "#8ccbf5", prop: "wand#f7c232", tin: "gold" },
};

// --- Was es wann gibt ---

/** Damit fängt jede Dose an, dazu alle Farben */
export const STARTER = { tin: "silver", teeth: "below one three", hair: "three kiss stubble", beard: "goatee", brows: "thin", print: "stripes", hat: "pot", extras: "plaster buttons", prop: "fork none" };
/** Alles andere bringen die Medaillen: jede ihr Kostüm mit allen Teilen daraus, und was hier noch dabeiliegt */
export const GIFTS = {
  butcher: { hat: "chef", extras: "barcode", teeth: "crooked", print: "half" },
  rocker: { hat: "headphones", extras: "zip", hair: "quiff mullet" },
  punk: { hair: "spikes", teeth: "fang", extras: "bandana", brows: "raised" },
  street: { hat: "party", glasses: "hearts", print: "hearts", hair: "bunches", extras: "heart" },
  premiere: { hat: "topper", glasses: "stars", tin: "rose", extras: "spot", hair: "blowdry" },
  king: { extras: "medal", tin: "black", teeth: "shark", beard: "twirl", glasses: "monocle" },
  uncle: { hat: "santa", extras: "scarf", pattern: "knit", hair: "comb" },
  angel: { back: "butterfly", hair: "bob", tin: "mint", teeth: "milk" },
  ballet: { hat: "ribbon bunny", hair: "ponytail", teeth: "bunny" },
  tourist: { hat: "sunhat cap", hair: "palm", glasses: "goggles" },
  farmer: { hat: "cowboy", extras: "lacing", print: "checks", teeth: "half", pattern: "camo" },
  captain: { hat: "beret beanie", glasses: "patch", prop: "flag" },
  boss: { hat: "flat", pattern: "pinstripes", extras: "vest", tin: "copper", hair: "parted" },
  professor: { hat: "propeller", teeth: "braces", glasses: "threed" },
  lady: { prop: "umbrella", hair: "fringe", teeth: "six", print: "dots" },
  hippie: { hair: "afro dreads" },
  hero: { extras: "number", pattern: "hivis", teeth: "double" },
  vampire: { hat: "cat horns", hair: "messy", teeth: "hole" },
  viking: { hat: "post", prop: "letter", extras: "sale", print: "bands" },
};
/** {hat: "a b"} -> ["hat.a", "hat.b"] */
const listed = parts => Object.entries(parts).flatMap(([slot, names]) => names.split(" ").map(name => slot + "." + name));
/** "hat.crown" -> ["king"]: die Kostüme, mit denen es dieses Teil gibt. Was hier fehlt, gibt es immer. */
export const SOURCES = {};
for (const [costume, look] of Object.entries(COSTUMES)) {
  const worn = Object.entries(look).flatMap(([slot, value]) => COLORS.includes(slot) ? [] : [value].flat().map(one => slot + "." + split(one)[0]));
  for (const part of [...worn, ...listed(GIFTS[costume] || {})]) if (!listed(STARTER).includes(part)) (SOURCES[part] ??= []).push(costume);
}
