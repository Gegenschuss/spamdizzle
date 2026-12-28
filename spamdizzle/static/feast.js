// Der Festkalender: für den Hut der Dose und für das Spiel

const EASTER = year => {   // die Osterformel von Meeus und anderen
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15, h = (19 * a + d) % 30,
    l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return new Date(year, Math.floor(n / 31) - 1, n % 31 + 1);
};
/** Welches Fest gerade ist, "" heißt: Alltag */
export function feast(now = new Date()) {
  const year = now.getFullYear(), month = now.getMonth() + 1, day = now.getDate(), from = start => Math.round((new Date(year, month - 1, day) - start) / 864e5), easter = from(EASTER(year));
  const black = from(new Date(year, 10, 23 + (11 - new Date(year, 10, 1).getDay()) % 7));   // der Freitag nach dem vierten Donnerstag
  return month === 12 && day < 27 ? "xmas" : month === 12 && day > 30 || month === 1 && day < 2 ? "party" : month === 10 && day > 24 ? "halloween" : month === 4 && day === 1 ? "fools" :
    easter >= -2 && easter <= 1 ? "easter" : black >= 0 && black < 4 ? "sale" : "";
}
