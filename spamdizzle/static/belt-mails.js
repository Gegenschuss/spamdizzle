// Fleischbeschau, was auf dem Band liegt: Motive, Gesichter, Betreffe und die Dienstanweisungen. Die Regeln stehen in belt.js.
// Jede Karte hat vier feste Felder: oben links der Absender, oben rechts die Marke, in der Mitte das Motiv, rechts daneben höchstens ein Anhängsel.

import { ART, CREAM, INK, OFFER } from "./art.js";
import { t } from "./core.js";
import { BOOKS, EAT, HOLD, NOTES, SPAM } from "./belt.js";

export const RED = "#e0304f", GOLD = "#ffd21f", GREEN = "#2fb36a", BLUE = "#4b86f5", STEEL = "#c9d4da", WHITE = "#fff", SKIN = "#ffd9a0", COAL = "#4a4f66", ORANGE = "#f0913a", GREY = "#8fa3ad", PINK = "#ff8fa8", VIOLET = "#9a63f0", TEAL = "#5fb8a8", WOOD = "#b9743c", BEARD = "#8a5a2a";
const eyes = (x, y, far = 11, size = 9) => [`M${x - far} ${y}h.1M${x + far} ${y}h.1`, "", INK, size], round = (x, y, r) => `M${x} ${y - r}A${r} ${r} 0 1 1 ${x - .1} ${y - r}Z`;
const HEAD = [round(50, 54, 34), SKIN], GRIN = ["M34 66Q50 84 66 66Z", INK], HEART = "M50 88C-6 48 12 6 50 30C88 6 106 48 50 88Z";

/** Jedes Motiv auf 100 mal 100, so gezeichnet, dass man es klein und im Vorbeifahren erkennt */
export const MOTIF = {
  pill: ART[1], crown: ART[2], chip: ART[3], parcel: ART[5], pump: ART[6], offer: OFFER,
  fish: [["M8 52Q32 18 62 40Q74 46 94 26Q86 52 94 78Q74 58 62 64Q32 86 8 52Z", VIOLET], ["M30 46h.1", "", WHITE, 20], ["M29 47h.1", "", INK, 9], ["M50 40Q58 52 50 64", "", INK, 6]],
  rocket: [["M38 74Q34 92 50 98Q66 92 62 74Z", ORANGE], ["M44 76Q43 86 50 90Q57 86 56 76Z", GOLD, "none", 0], ["M34 54L14 76L36 78ZM66 54L86 76L64 78Z", RED], ["M50 3Q74 24 69 76H31Q26 24 50 3Z", WHITE], ["M50 3Q62 13 67 30H33Q38 13 50 3Z", RED], [round(50, 49, 11), "#9adfff"]],
  headset: [["M14 58Q14 12 50 12Q86 12 86 58", "", INK, 17], ["M14 58Q14 12 50 12Q86 12 86 58", "", COAL, 7], ["M4 48H28V84H4ZM72 48H96V84H72Z", BLUE], ["M85 84Q84 96 60 95", "", INK, 7], ["M56 95h.1", "", INK, 16], ["M38 54h.1M50 54h.1M62 54h.1", "", INK, 9]],
  cactus: [["M24 80H76L70 97H30Z", "#e0702f"], ["M32 62H22Q8 62 8 48V38Q8 30 15 30Q22 30 22 38V46Q22 50 27 50H32ZM68 52H76Q92 52 92 38V28Q92 20 85 20Q78 20 78 28V34Q78 40 73 40H68Z", "#5fbf7a"], ["M31 81V32Q31 11 50 11Q69 11 69 32V81Z", "#7fd392"], eyes(50, 40, 9, 9), ["M40 56Q50 64 60 56", "", RED, 6], ["M42 71v4M56 70v4", "", INK, 3], ["M50 13Q36 13 36 4Q46 -1 50 8Q54 -1 64 4Q64 13 50 13Z", PINK, INK, 5]],
  phone: [["M28 4H72Q82 4 82 14V88Q82 97 72 97H28Q18 97 18 88V14Q18 4 28 4Z", COAL], ["M27 16H73V80H27Z", "#bfe9ff", INK, 4], ["M50 89h.1", "", STEEL, 8], ["M41 38Q41 27 51 27Q61 27 61 37Q61 45 51 49V56M51 68h.1", "", RED, 9]],
  cake: [["M10 60L74 32Q90 38 90 58V88H10Z", "#ffe6bd"], ["M10 60H90V70H10Z", RED, INK, 4], ["M10 60L74 32Q90 38 90 60Z", WHITE], [round(52, 27, 11), RED], ["M52 16Q56 6 66 5", "", INK, 5]],
  cat: [["M18 8L38 24H62L82 8L88 52Q86 90 50 90Q14 90 12 52Z", ORANGE], ["M33 40h.1M67 40h.1", "", WHITE, 19], ["M33 41h.1M67 41h.1", "", INK, 9], ["M44 56H56L50 63Z", PINK, INK, 4], ["M50 63Q50 72 40 72M50 63Q50 72 60 72", "", INK, 5], ["M24 62L4 58M24 70L6 74M76 62L96 58M76 70L94 74", "", INK, 4], ["M50 25V34M41 26V32M59 26V32", "", "#a8551c", 5]],
  sock: [["M34 6H70V46L88 66Q96 82 80 91Q68 97 56 86L36 62Q33 56 34 46Z", TEAL], ["M34 6H70V22H34Z", WHITE], ["M36 36H70M72 88L90 72", "", GOLD, 8], ["M34 6H70V46L88 66Q96 82 80 91Q68 97 56 86L36 62Q33 56 34 46Z", "", INK, 4]],
  tin: [["M16 22V80Q50 98 84 80V22Z", PINK], ["M16 44Q50 58 84 44V66Q50 80 16 66Z", WHITE], ["M16 22Q16 9 50 9Q84 9 84 22Q84 35 50 35Q16 35 16 22Z", STEEL], ["M42 21H58", "", INK, 7], ["M30 60Q50 68 70 60", "", RED, 7]],
  chain: [["M10 10H90V68H10Z", WHITE], ["M10 10L50 42L90 10", "", INK, 6], ["M20 58H42Q54 58 54 72Q54 86 42 86H20Q8 86 8 72Q8 58 20 58ZM58 58H80Q92 58 92 72Q92 86 80 86H58Q46 86 46 72Q46 58 58 58Z", "", INK, 18], ["M20 58H42Q54 58 54 72Q54 86 42 86H20Q8 86 8 72Q8 58 20 58ZM58 58H80Q92 58 92 72Q92 86 80 86H58Q46 86 46 72Q46 58 58 58Z", "", GOLD, 8]],
  gold: [["M16 18H84V86H16Z", GOLD], ["M10 10H90V28H10ZM10 76H90V92H10Z", "#fff3b0"], ["M50 32L56 45L70 46L59 55L63 69L50 61L37 69L41 55L30 46L44 45Z", WHITE, INK, 5]],
};
/** Wer schreibt. Dieselben Gesichter stehen als Hausmarke auf der Briefmarke. */
export const FACE = {
  oma: [[round(50, 16, 14), "#e9e3ee"], ["M10 56Q6 16 50 16Q94 16 90 56Q94 74 78 80H22Q6 74 10 56Z", "#e9e3ee"], ["M22 54Q22 32 50 34Q78 32 78 54Q78 92 50 92Q22 92 22 54Z", SKIN], ["M35 44A11 11 0 1 0 35.100 44ZM65 44A11 11 0 1 0 65.100 44Z", WHITE, INK, 5], ["M46 54H54", "", INK, 5], eyes(50, 56, 15, 8), ["M37 74Q50 84 63 74", "", INK, 6], ["M27 71h.1M73 71h.1", "", "#ff9ab0", 11]],
  norbert: [["M17 26L12 8L34 24ZM83 26L88 8L66 24Z", RED], ["M6 24H94V90H6Z", WHITE], ["M6 24L50 54L94 24Z", "#ffd9df"], eyes(50, 62, 17, 11), ["M35 75Q50 90 65 75Z", INK], ["M22 66Q14 78 22 81Q30 78 22 66Z", "#8ccbf5", INK, 3]],
  elfriede: [["M42 80H58V99H42Z", "#8a5a44"], ["M82 60V30H97L92 38L97 46H86", RED], ["M18 46Q18 20 50 20Q82 20 82 46V84H18Z", TEAL], ["M22 32Q10 22 24 16Q28 4 40 9Q46 0 54 6Q66 1 70 12Q84 14 79 26Q84 32 74 36Q62 28 50 30Q36 28 22 32Z", "#efe9f4", INK, 5], ["M36 42A10 10 0 1 0 36.100 42ZM64 42A10 10 0 1 0 64.100 42Z", WHITE, GOLD, 5], eyes(50, 52, 14, 8), ["M30 68H70V76H30Z", INK]],
  prince: [["M18 40H82V88H18Z", WHITE], ["M18 40L50 62L82 40Z", "#ffe9a8"], ["M22 40L14 10L36 24L50 4L64 24L86 10L78 40Z", GOLD], eyes(50, 62, 15, 9), ["M50 74Q38 66 24 76Q38 86 50 78Q62 86 76 76Q62 66 50 74Z", INK, INK, 2]],
  angela: [["M50 6Q88 20 84 58Q78 88 50 94Q22 88 16 58Q12 20 50 6Z", "#6aa9ff"], ["M34 34h.1M66 34h.1", "", WHITE, 21], ["M36 36h.1M64 36h.1", "", INK, 10], ["M20 20L28 26M80 20L72 26", "", INK, 5], ["M34 62Q42 55 50 60Q58 55 66 62Q50 78 34 62Z", RED, INK, 5]],
  jack: [["M84 58H95V22", "", INK, 9], [round(95, 18, 7), GOLD], ["M14 34Q14 8 34 8H66Q86 8 86 34V94H14Z", RED], ["M22 30H78V56H22Z", WHITE], ["M35 43h.1M65 43h.1", "", INK, 13], ["M46 36H55L49 51", "", RED, 5], ["M28 68H72Q70 88 50 88Q30 88 28 68Z", INK], ["M34 71H66", "", WHITE, 6]],
  doc: [HEAD, ["M16 46Q14 12 50 12Q86 12 84 46Q50 32 16 46Z", WHITE], [round(50, 24, 13), STEEL], ["M50 24h.1", "", INK, 9], eyes(50, 54, 14, 9), ["M36 72Q50 80 64 72", "", INK, 6]],
  support: [HEAD, ["M14 56Q12 14 50 14Q88 14 86 56", "", INK, 13], ["M14 56Q12 14 50 14Q88 14 86 56", "", COAL, 5], ["M6 46H24V72H6ZM76 46H94V72H76Z", BLUE], eyes(50, 52, 12, 9), GRIN],
  bella: [["M18 92V42Q18 8 50 8Q82 8 82 42V92Z", "#7fd392"], ["M50 14Q28 14 28 2Q44 -4 50 7Q56 -4 72 2Q72 14 50 14Z", PINK, INK, 5], ["M34 44h.1M66 44h.1", "", WHITE, 19], ["M36 45h.1M64 45h.1", "", INK, 9], ["M36 68Q43 61 50 65Q57 61 64 68Q50 82 36 68Z", RED, INK, 5]],
  grandson: [HEAD, ["M14 48Q14 14 50 14Q86 14 86 48Z", BLUE], ["M50 48H98V38Q84 30 60 34Z", BLUE], eyes(50, 60, 13, 9), ["M40 76H62", "", INK, 6], ["M24 68h.1M74 70h.1", "", "#ff9ab0", 9]],
  customs: [HEAD, ["M12 40Q14 8 50 8Q86 8 88 40L78 46H22Z", GREEN], ["M18 44H82V54H18Z", INK], [round(50, 27, 9), GOLD, INK, 4], eyes(50, 62, 13, 8), ["M32 74Q50 64 68 74Q50 82 32 74Z", "#8a5a2a", INK, 4]],
  miner: [HEAD, ["M12 46Q12 10 50 10Q88 10 88 46Z", GOLD], [round(50, 28, 12), WHITE], eyes(50, 58, 13, 9), ["M36 76Q50 66 64 76", "", INK, 6]],
  shop: [["M8 34L22 6H78L92 34V94H8Z", WHITE], ["M8 34L22 6H78L92 34Z", VIOLET], ["M30 6L26 34M50 6V34M70 6L74 34", "", WHITE, 7], ["M8 34L22 6H78L92 34Z", "", INK, 6], eyes(50, 54, 16, 11), ["M30 68H70Q68 86 50 86Q32 86 30 68Z", INK]],
  paul: [["M50 28V8M26 8H74", "", INK, 13], ["M26 8H74", "", BLUE, 6], ["M22 28H78V94H22Z", RED], ["M38 50h.1M62 50h.1", "", WHITE, 17], ["M38 51h.1M62 51h.1", "", INK, 8], ["M32 74Q41 64 50 70Q59 64 68 74Q58 80 50 76Q42 80 32 74Z", INK]],
  uncle: [HEAD, ["M28 4H72V32H28Z", VIOLET], ["M14 30H86V39H14Z", INK], ["M28 24H72", "", GOLD, 6], eyes(50, 54, 14, 9), [round(64, 54, 12), "", GOLD, 5], ["M76 58Q82 74 78 90", "", GOLD, 4], ["M50 68Q36 62 24 72Q38 80 50 73Q62 80 76 72Q64 62 50 68Z", WHITE, INK, 4]],
  chief: [["M10 99Q12 78 50 78Q88 78 90 99Z", COAL], [round(50, 46, 34), SKIN], ["M14 42Q8 26 22 22Q14 40 20 52ZM86 42Q92 26 78 22Q86 40 80 52Z", GREY, INK, 4], ["M20 38H48V52H20ZM52 38H80V52H52Z", INK], ["M24 43H36M56 43H68", "", WHITE, 4], ["M34 66H66", "", INK, 7], ["M44 80H56L60 99H40Z", RED, INK, 4]],
  viking: [["M22 42Q0 34 5 5Q22 12 34 24ZM78 42Q100 34 95 5Q78 12 66 24Z", CREAM], ["M14 48H86Q90 98 50 99Q10 98 14 48Z", ORANGE], ["M26 46H74V62Q74 72 50 72Q26 72 26 62Z", SKIN, "none", 0], ["M16 48Q16 12 50 12Q84 12 84 48Z", STEEL], ["M50 12V48M16 47H84", "", INK, 6], eyes(50, 58, 13, 9), ["M36 72Q50 66 64 72Q62 92 50 92Q38 92 36 72Z", INK]],
  cook: [HEAD, ["M24 42V28Q6 26 12 12Q22 -2 36 8Q50 -4 64 8Q78 -2 88 12Q94 26 76 28V42Z", WHITE], ["M24 34H76", "", INK, 5], eyes(50, 58, 13, 9), ["M50 70Q38 64 28 72Q40 80 50 73Q60 80 72 72Q62 64 50 70Z", BEARD, INK, 4]],
  filter: [["M10 12H90L60 52V92L40 80V52Z", GOLD], eyes(50, 28, 13, 9)],
};
/** Was jemand über dem Gesicht trägt: ein falscher Bart am Gummiband, ein Doktorhut */
export const WEAR = {
  beard: [["M16 60L4 36M84 60L96 36", "", INK, 5], ["M14 58Q30 66 50 58Q70 66 86 58Q92 102 50 102Q8 102 14 58Z", BEARD, INK, 6], ["M34 74Q50 66 66 74Q50 84 34 74Z", RED, INK, 4], ["M26 88L30 80M50 96V88M74 88L70 80", "", INK, 4]],
  hat: [["M22 18V36Q50 48 78 36V18Z", INK], ["M50 -8L102 14L50 36L-2 14Z", COAL], ["M50 14L90 20V44", "", GOLD, 6], ["M90 44h.1", "", GOLD, 14]],
};
const RIBBON = "M32 62L22 97L40 88L50 100L60 88L78 97L68 62Z", heads = (list, color, size) => [...list.map(([x, y]) => [`M${x - size} ${y + size * 1.9}Q${x - size} ${y + size * .7} ${x} ${y + size * .7}Q${x + size} ${y + size * .7} ${x + size} ${y + size * 1.9}Z`, color, INK, 5]), ...list.map(([x, y]) => [round(x, y, size * .72), SKIN, INK, 5])];
const COG = "M70 38V99M40 69H100M49 48L91 90M91 48L49 90";
/** Anhängsel. Harmlos sind Foto, Siegel, zwei Empfänger und ein Wegweiser, der zum Motiv passt */
export const TAIL = {
  clip: [["M18 8H66L84 26V94H18Z", WHITE], ["M66 8V26H84", "", INK, 5], ["M28 80L42 56L54 70L62 60L74 80Z", GREEN, INK, 4], [round(60, 44, 7), GOLD, INK, 4], ["M30 4V30Q30 38 36 38Q42 38 42 30V10", "", INK, 5]],
  gear: [["M42 4H58L61 17L72 22L83 14L94 26L85 37L89 47L99 50V62L88 65L83 76L90 87L79 97L68 89L58 93H42L32 89L21 97L10 87L17 76L12 65L1 62V50L11 47L15 37L6 26L17 14L28 22L39 17Z", "#a9b4c6"], [round(50, 54, 17), WHITE], ["M42 48L48 52M58 48L52 52M43 63Q50 57 57 63", "", RED, 5]],
  heart: [[HEART, PINK], ["M28 34Q30 28 37 29", "", WHITE, 7]],
  seal: [[RIBBON, RED], [round(50, 38, 35), GOLD], [round(50, 38, 23), "#fff3b0", INK, 4], ["M38 38L47 48L63 28", "", GREEN, 9]],
  crack: [[RIBBON, GREY], ["M42 2Q8 8 10 40Q12 70 40 76L50 56L38 40L52 24Z", "#e7d3a1"], ["M62 6Q94 14 92 44Q88 74 58 80L66 60L54 44L68 28Z", "#e7d3a1"], ["M22 30L34 42M34 30L22 42M72 38L84 50M84 38L72 50", "", RED, 6]],
  trojan: [[COG, "", INK, 19], [COG, "", "#a9b4c6", 9], [round(70, 69, 21), "#a9b4c6"], ["M70 70h.1", "", RED, 17], ["M4 6H46L60 20V70H4Z", WHITE], ["M46 6V20H60", "", INK, 5], ["M10 60L22 38L32 50L40 42L52 60Z", GREEN, INK, 4], [round(38, 28, 6), GOLD, INK, 3]],
  few: heads([[28, 34], [72, 34]], BLUE, 24),
  crowd: heads([[16, 18], [50, 12], [84, 18], [32, 40], [68, 40], [14, 64], [50, 66], [86, 64]], RED, 17),
  to: [["M44 50H58V100H44Z", WOOD], ["M2 4H78L99 35L78 66H2Z", WHITE]],
  clock: [["M26 88L18 97M74 88L82 97", "", INK, 9], ["M18 6A15 15 0 1 1 17.900 6ZM82 6A15 15 0 1 1 81.900 6Z", GOLD], [round(50, 54, 38), RED], [round(50, 54, 26), WHITE, INK, 5], ["M50 38V56L62 62", "", INK, 7]],
};
export const MARKS = [["M8 6q7.0 7 14.0 0q7.0 7 14.0 0q7.0 7 14.0 0q7.0 7 14.0 0q7.0 7 14.0 0q7.0 7 14.0 0q-7 7.3 0 14.7q-7 7.3 0 14.7q-7 7.3 0 14.7q-7 7.3 0 14.7q-7 7.3 0 14.7q-7 7.3 0 14.7q-7.0 -7 -14.0 0q-7.0 -7 -14.0 0q-7.0 -7 -14.0 0q-7.0 -7 -14.0 0q-7.0 -7 -14.0 0q-7.0 -7 -14.0 0q7 -7.3 0 -14.7q7 -7.3 0 -14.7q7 -7.3 0 -14.7q7 -7.3 0 -14.7q7 -7.3 0 -14.7q7 -7.3 0 -14.7Z", WHITE], ["M22 20H78V80H22Z", "#7fe0a8", INK, 4]];
/** Was auf den Zetteln für „zur Seite legen“, „fressen“ und „durchlassen“ steht: Ablage, Mund und Tür */
export const SHELF = [["M24 14H76V54H24Z", WHITE], ["M24 14L50 36L76 14", "", INK, 5], ["M6 54H94V68H6Z", WOOD], ["M18 68V92M82 68V92", "", INK, 9], ["M18 68V92M82 68V92", "", WOOD, 3]];
export const EATS = [["M6 40Q50 -8 94 40Q94 92 50 94Q6 92 6 40Z", "#5a1228"], ["M20 30L30 48L40 24L50 44L60 24L70 48L80 30", WHITE, INK, 5], ["M26 74Q50 54 74 74Q64 88 50 88Q36 88 26 74Z", PINK, INK, 5]];
/** Orte, die nicht auf der Stadtkarte stehen */
export const SPOT = {
  fax: [["M26 42V6H74V42", WHITE], ["M34 18H66M34 29H56", "", GREY, 5], ["M12 40H88L94 88H6Z", "#e9dfc8"], ["M10 46Q8 38 16 38H24Q28 38 28 46V76Q28 84 20 84H16Q8 84 9 76Z", COAL], ["M38 50H82V60H38Z", "#8dffb9", INK, 4], ["M42 70h.1M54 70h.1M66 70h.1M78 70h.1M42 80h.1M54 80h.1M66 80h.1M78 80h.1", "", INK, 7]],
  book: [["M18 92Q8 92 8 80V20Q8 8 20 8H88V78", "#c9762f"], ["M18 92Q9 91 9 84Q9 76 18 76H88V92Z", WHITE], ["M20 84H86", "", GREY, 3], ["M88 16H97V28H88ZM88 34H97V46H88ZM88 52H97V64H88Z", GOLD, INK, 4], ["M26 22H72V44H26Z", CREAM], ["M33 30H65M33 37H55", "", INK, 4], ["M48 54A8 8 0 1 1 47.900 54ZM34 74Q34 64 48 64Q62 64 62 74Z", CREAM, INK, 4]],
  first: [["M8 6H92V66H8Z", "#d8cdb4"], ["M16 14H84V58H16Z", INK], ["M24 24H58M24 34H70M24 44H46", "", "#8dffb9", 5], ["M52 44h.1", "", WHITE, 7], ["M4 70H96L100 94H0Z", "#c9bd9f"], ["M14 78H86M12 86H88", "", INK, 5]],
  copier: [["M8 40H92V94H8Z", "#e8eef6"], ["M28 24V8H76V24", WHITE], ["M38 16H66", "", GREY, 4], ["M4 24H96V42H4Z", "#5d7f91"], ["M14 47H86", "", "#8dffb9", 6], ["M58 58H99V70H58Z", WHITE], ["M64 64H90", "", GREY, 3], ["M18 56H44V68H18Z", "#bfe9ff", INK, 4], ["M22 80h.1M34 80h.1M46 80h.1", "", RED, 8]],
  bus: [["M36 4H60V14Q60 22 52 22H44Q36 22 36 14Z", WHITE, INK, 5], ["M60 8Q70 8 66 14Q64 17 60 16", "", INK, 4], ["M4 34Q4 24 14 24H86Q97 24 97 40V80H4Z", "#ff9a5a"], ["M12 34H34V52H12ZM40 34H62V52H40ZM68 34H90V52H68Z", "#bfe9ff", INK, 4], ["M4 62H97", "", CREAM, 6], ["M26 72A11 11 0 1 1 25.900 72ZM76 72A11 11 0 1 1 75.900 72Z", INK], ["M26 82h.1M76 82h.1", "", STEEL, 9]],
};
export const DOOR = [["M8 12H92V90H8Z", GREEN], ["M20 26H80V42H20Z", INK], ["M32 64L45 77L69 53", "", WHITE, 11]];

const NAMES = { oma: t("Oma"), norbert: t("Norbert"), elfriede: t("Elfriede"), prince: t("Prinz Vorkasse"), angela: t("Angela Haken"), jack: t("Jack Pott"), doc: t("Dr. Pille"), support: t("Die Technik"), bella: "Bella", grandson: t("Der Enkel"), customs: t("Der Zoll"), miner: t("Krypto-Mine"), shop: t("Fast geschenkt"), paul: t("Pumpen-Paul"), filter: t("Dein Postfach"), uncle: t("Reicher Onkel"), chief: t("Der Chef"), viking: t("Die Wikinger"), cook: t("Der Wirt") };
/** Für Bildschirmleser: was auf der Karte zu sehen ist */
const SEEN = { pill: t("Pille"), crown: t("Krone"), chip: t("Spielchip"), fish: t("Fisch"), parcel: t("Paket"), rocket: t("Rakete"), headset: t("Kopfhörer"), cactus: t("Kaktus"), phone: t("Telefon"), offer: t("Rabatt"), pump: t("Pumpe"), cake: t("Kuchen"), cat: t("Katze"), sock: t("Socke"), tin: t("Dose"), chain: t("Kettenbrief"), gold: t("Echter Spam!") };
const HUNG = { clip: t("Foto"), gear: t("Zahnrad"), heart: t("Herzchen"), clock: t("Wecker"), seal: t("Siegel"), crack: t("Siegel zerbrochen"), trojan: t("Foto mit Zahnrad dahinter"), few: t("zwei Empfänger"), crowd: t("viele Empfänger") };
/** Betreffe je Motiv. Sie sind nur Spaß, entscheiden muss man danach nie. Höchstens 24 Zeichen */
const LINES = {
  pill: [t("minus 87 %"), t("Ärzte staunen"), t("Wirkt schon beim Lesen"), t("Jetzt auch als Kissen"), t("Rezept? Welches Rezept?"), t("Nebenwirkung: Spam"), t("Schluck erst, frag dann"), t("Blau, rund, gut")], crown: [t("Erbschaft"), t("streng vertraulich"), t("Nur Porto fehlt noch")], chip: [t("Sie haben gewonnen"), t("Freispiele"), t("Ganz knapp daneben!")],
  fish: [t("Konto gesperrt"), t("Passwort läuft ab"), t("Bitte PIN aufsagen")], parcel: [t("Zollgebühr"), t("Zustellversuch"), t("Paket vermisst dich")], rocket: [t("Steigt. Steigt. Weg."), t("10 % am Tag"), t("Diesmal wirklich")],
  headset: [t("47 Viren gefunden"), t("Ihr Computer hustet"), t("Rufen Sie sich an")], cactus: [t("29 und stachlig"), t("Du bist so nah"), t("Gießt du mich?")], phone: [t("Hallo Oma!"), t("Neue Nummer, alter Enkel"), t("Brauche 2.000 Euro")],
  offer: ["-97 %", t("Nur noch heute!"), t("Letzte Chance, Teil 40"), t("Kauf 3, zahl 4"), t("Räumungsverkauf seit 1998"), t("Du sparst dich arm"), t("Preis stark verwirrt"), t("Gratis* (*nicht)")], pump: [t("RIESENGROSS"), t("Nur Luft, aber viel"), t("Passt in kein Regal")],
  cake: [t("Kuchen in der Küche"), t("Ein Stück ist noch da"), t("Wer hat angeschnitten?"), t("Kein Kuchen. Doch Kuchen."), t("Käsekuchen, dritter Stock"), t("Bitte Teller mitbringen"), t("Es war nur ein Krümel"), t("Gabel vermisst")], cat: [t("Foto 1 von 412"), t("ggggggggggg"), t("Napf leer. Seit Minuten"), t("Bin auf der Tastatur"), t("Karton: sehr gut"), t("Vase war schon kaputt"), t("Miau (dringend)"), t("Sie sitzt wieder im Drucker")], sock: [t("Eine Socke fehlt"), t("Zwei rechts, zwei links"), t("Fast fertig, linker Fuß"), t("Größe 43 oder Mütze"), t("Loch gehört so"), t("Dritte Socke gefunden"), t("Kratzt nur am Anfang"), t("Wolle ist alle")], gold: [t("Echter Spam!")],
  tin: [t("Tagesgericht"), t("Dose mit Dose"), t("Einmal aufwärmen")], chain: [t("Schick es zehnmal weiter"), t("Sieben Jahre Pech"), t("Bitte nicht zerreißen")],
};
/** Vor 1994 gab es weder Konten zum Sperren noch Passwörter */
const OLD = { fish: [t("Fischstäbchen, günstig"), t("Frisch von vorgestern")] }, CHIEF = [t("Dringend! Eilt nicht."), t("Bin in Besprechung"), t("Kauf bitte Gutscheine")];
const OMA = { fish: [t("FREITAG GIBT ES FISCH"), t("DER FISCH WAR FRISCH")], sock: [t("DEINE SOCKEN SIND FERTIG"), t("HAST DU KALTE FÜSSE?")], chip: [t("GEWONNEN!!! BEIM BINGO"), t("BINGO IST KEIN GLÜCKSSPIEL")], offer: [t("WOLLE WAR IM ANGEBOT"), t("ZEHN DOSEN, HALBER PREIS")], pill: [t("NIMM DEINE VITAMINE"), t("ICH HATTE NUR SCHNUPFEN")] };

/** Was Auffällige schreiben: mit Wecker, falschem Bart, Doktorhut oder als blasse Kopie */
const ODD = { clock: [t("SOFORT! Oder morgen."), t("Noch 4 Minuten. Noch 3."), t("Tick. Tack. Klick.")], beard: [t("Ich bin es wirklich"), t("Der Bart ist echt"), t("Kennen wir uns? Ja!")], hat: [t("Glaub mir, ich habe Hut"), t("Laut Studie: ja"), t("Doktor in Klicken")], copy: [t("Kopie der Kopie"), t("Original folgt nie"), t("Toner fast leer")] };

/** Macht aus einer Mail der Regeln, was auf der Karte steht. old: Es ist 1978. sing: Der Chor übertönt alle Worte */
export function dress(mail, { old = false, sing = false } = {}) {
  const odd = mail.from !== "oma" && mail.from !== "chief" && mail.n % 2 && ODD[mail.wear || mail.copy && "copy" || mail.tail];   // jede zweite Auffällige hat auch etwas Auffälliges zu sagen
  const lines = mail.from === "oma" && OMA[mail.motif] || mail.from === "chief" && CHIEF || old && OLD[mail.motif] || odd || LINES[mail.motif], line = lines[(mail.line ?? mail.n) % lines.length];
  if (sing) return { name: "SPAM", subject: "SPAM, SPAM, SPAM", hand: false };
  return { name: NAMES[mail.from], subject: mail.from === "oma" ? line.toLocaleUpperCase() : mail.from === "norbert" && mail.motif !== "cat" ? "Fwd: " + line : line, hand: mail.from === "oma" };
}
/** Dieselbe Karte in Worten: erst das Motiv, dann alles, was sonst noch zählt */
export function describe(mail, marks) {
  return [SEEN[mail.motif], t("Absender {0}", NAMES[mail.from]), mail.wear === "beard" && t("mit falschem Bart"), mail.wear === "hat" && t("mit Doktorhut"), mail.copy && t("blasse Kopie"),
    mail.fake ? t("Marke zeigt {0}", NAMES[mail.mark]) : mail.mark ? t("mit Marke") : marks && t("ohne Marke"), mail.tail === "to" ? t("Wegweiser zeigt {0}", SEEN[mail.link]) : HUNG[mail.tail]].filter(Boolean).join(", ");
}

const NO = [["M14 14L86 86M86 14L14 86", "", RED, 20]];
/** Die Zettel: Regel (höchstens 38 Zeichen in jeder Sprache), Witz, Bilder. „≠“ steht für: passt nicht zusammen, on: das Gesicht klebt auf einer Briefmarke */
const WORDS = {
  pills: [t("Pillen sind heute erlaubt"), t("Die Apotheke hat Betriebsausflug."), [MOTIF.pill]], postage: [t("Pakete nur mit Briefmarke"), t("Porto ist Porto. Wer zahlt, darf lügen."), [MOTIF.parcel, "+", { on: FACE.customs }]],
  norbert: [t("Norbert darf alles weiterleiten"), t("Er kann nichts dafür. Er kann auch sonst nichts."), [FACE.norbert]], urgent: [t("Mit Wecker? Erst recht fressen"), t("Wer drängelt, kommt zuerst dran. Bei Dieter."), [TAIL.clock]],
  rise: [t("Kurs steigt: Raketen durchlassen"), t("Der Chef hat investiert."), [MOTIF.rocket]], fall: [t("Kurs fällt: Raketen fressen"), t("Der Chef hat nie investiert."), [MOTIF.rocket]],
  cacti: [t("Kakteen sind heute erlaubt"), t("Bella hat Geburtstag. Sie wird wieder 29."), [MOTIF.cactus]], hearts: [t("Mit Herzchen? Fressen"), t("Echte Herzchen schickt nur Oma. Von Hand."), [TAIL.heart]],
  gears: [t("Anhang mit Zahnrad? Fressen"), t("Das ist kein Foto. Das installiert sich."), [TAIL.gear]], chips: [t("Chips sind heute erlaubt"), t("Es ist Knabberfreitag."), [MOTIF.chip]], cats: [t("Katzen heute fressen"), t("Es sind nur Fotos. 412 Stück."), [MOTIF.cat]],
  grandson: [t("Enkel nur mit Briefmarke"), t("Der echte hat seine von Oma."), [FACE.grandson, "+", { on: FACE.grandson }]], fakes: [t("Gesicht ungleich Marke? Fressen"), t("Oma klebt sich selbst auf den Brief. Nie einen Fisch."), [FACE.oma, "≠", { on: FACE.angela }]], crowns: [t("Kronen sind heute erlaubt"), t("Staatsbesuch. Bitte winken."), [MOTIF.crown]],
  masks: [t("Falscher Bart? Fressen"), t("Auch bei Oma. Gerade bei Oma."), [[HEAD, eyes(50, 44, 13, 9), ...WEAR.beard]]], pumps: [t("Pumpen sind heute erlaubt"), t("Das Denkmal hat einen Platten."), [MOTIF.pump]],
  links: [t("Wegweiser führt woandershin? Fressen"), t("Wer Kuchen sagt, soll nicht Fisch meinen."), [MOTIF.cake, "≠", { sign: MOTIF.fish }]], cracks: [t("Siegel zerbrochen? Fressen"), t("Echte Fälscher arbeiten sauber."), [TAIL.crack]],
  seals: [t("Pillen nur mit Siegel"), t("Ohne Siegel sind es Pfefferminz."), [MOTIF.pill, "+", TAIL.seal]], chief: [t("Chefpost in die Ablage"), t("Wichtig ist nur, dass er sich wichtig fühlt."), [FACE.chief]],
  trojans: [t("Zahnrad hinterm Foto? Fressen"), t("Das Pferd von Troja, nur ohne Pferd."), [TAIL.trojan]], copies: [t("Blasse Kopien fressen"), t("Das Original hatte wenigstens Farbe."), [[["M8 6H92V94H8Z", "#eceff1", GREY, 6], ["M22 30H78M22 50H78M22 70H60", "", "#b9c4cb", 8]]]],
  book: [t("Steht im Adressbuch: durchlassen"), t("Bitte keine Kaffeeflecken."), BOOKS.book.map(name => FACE[name])], book2: [t("Umgeblättert: jetzt diese drei"), t("Die Seite davor klebt."), BOOKS.book2.map(name => FACE[name])],
  crowd: [t("Viele Empfänger? Fressen"), t("Liebe 400 Freunde ist keine Anrede."), [TAIL.crowd]], uncles: [t("Reiche Onkel nur mit Briefmarke"), t("Wer Millionen hat, hat auch Porto."), [FACE.uncle, "+", { on: FACE.uncle }]],
  chains: [t("Kettenbriefe in die Ablage"), t("Fressen bringt Pech. Weiterleiten auch."), [MOTIF.chain]], void: [t("Zettel 1 gilt heute nicht mehr"), t("Er war sowieso nur geschätzt."), ["1", NO]], tins: [t("Dosen sind heute Tagesgericht"), t("Mit Ei. Oder mit Dose."), [MOTIF.tin]],
  fishes: [t("Mittags: Fisch ist erlaubt"), t("Die Karte wechselt, der Koch auch."), [MOTIF.fish]], cakes: [t("Kuchen fressen, es ist Kaffeefahrt"), t("Wer isst, unterschreibt."), [MOTIF.cake]], offers: [t("Rabatte sind heute erlaubt"), t("Die Heizdecke ist gratis. Fast."), [MOTIF.offer]],
  hats: [t("Doktorhut? Fressen"), t("Fünf Minuten Studium, zwei davon Pause."), [[round(50, 60, 34), eyes(50, 62, 13, 9), ["M38 80Q50 88 62 80", "", INK, 6], ...WEAR.hat].map((one, i) => i ? one : [one, SKIN])]], vikings: [t("Wikinger dürfen durch"), t("Aufhalten kann sie eh keiner."), [FACE.viking]],
  flip: [t("Seitenwechsel! Alles andersrum"), "", [[["M30 4L4 28L30 52V38H92V18H30Z", PINK], ["M70 48L96 72L70 96V82H8V62H70Z", GREEN]]]], coffee: [t("Kaffeepause! Vier Sekunden dazu"), "", [[["M12 34H74V70Q74 92 52 92H34Q12 92 12 70Z", WHITE], ["M74 44Q94 42 92 58Q90 74 72 72", "", INK, 8], ["M20 40H66V48H20Z", BEARD, "none", 0], ["M30 24Q24 16 32 8M50 24Q44 16 52 8", "", GREY, 6]]]], audit: [t("Betriebsprüfung! Es zählt doppelt"), "", [[["M38 8A30 30 0 1 0 38.100 8Z", "#bfe9ff", INK, 9], ["M62 62L92 94", "", INK, 17]]]],
};
export const note = name => ({ text: WORDS[name][0], joke: WORDS[name][1], art: WORDS[name][2], to: NOTES[name]?.[0] });
export const target = to => to === EAT ? EATS : to === HOLD ? SHELF : DOOR;

/** Warum das falsch war, in höchstens vier Wörtern */
const BECAUSE = { masks: t("Der Bart war angeklebt!"), hats: t("Doktor in fünf Minuten!"), links: t("Der Weg war falsch!"), cracks: t("Siegel kaputt!"), trojans: t("Da war was dahinter!"), copies: t("Nur eine Kopie!"), crowd: t("Zu viele Empfänger!"), chief: t("Chefpost! Ablage!"), chains: t("Kettenbrief! Ablage!"), uncles: t("Der Onkel war echt!"), seals: t("Das Siegel war echt!"),  oma: t("Oma darf immer!"), postage: t("Da klebt Porto drauf!"), norbert: t("Norbert darf das!"), urgent: t("Da tickt was!"), hearts: t("Falsches Herzchen!"), gears: t("Das war ein Zahnrad!"), fakes: t("Falsche Marke!"), grandson: t("Der war echt!"), gold: t("Echter Spam!") };
export const because = mail => BECAUSE[mail.note] || (mail.note ? t("Lies den Zettel!") : SPAM.includes(mail.motif) ? t("Das war Spam!") : t("Das war echte Post!"));
export { CREAM, INK };
