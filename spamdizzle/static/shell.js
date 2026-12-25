// Das Terminal im Bauch versteht auch Getipptes und verrät nicht alles, was es kennt. Nichts davon verlässt den Browser.
import { number, t } from "./core.js";

const PLACES = [t("Speiseröhre. Es geht steil abwärts. Von oben kommt Post."), t("Du stehst im Magen. Die Säure steht auch. Irgendwo tropft ein Newsletter."),
  t("Du bist in einem Labyrinth aus lauter gleichen Darmschlingen.")];
const SPELL = /^(?:uid )?(search|move|expunge|store|idle|sort|noop)\b/, HELP = /^(\?|help|info|hilfe|ayuda|aide|ajuda)$/;

/** Worauf es hört, was es antwortet und was dabei noch passiert. Neues nur hinten anhängen: Gemerkt wird die Stelle in der Liste. */
const LORE = [
  [/^(l|look|umsehen)$/, g => PLACES[g.place]],
  [/^((go|geh|walk) .+|[nsew]|north|south|east|west|up|down)$/, t("Du gehst ein Stück. Hier sieht es genauso aus, nur etwas verdauter.")],
  [/^(eat|iss|essen|manger|comer)\b/, t("Das übernimmt Dieter."), g => g.eat()],
  [/^whoami$/, t("Frühstück. Genauer: der Rest davon.")],
  [/^man\b/, t("DIETER(1): Dose, frisst Spam. FEHLER: behält nichts für sich. SIEHE AUCH: Öffner(8).")],
  [/^sudo make me a sandwich$/, t("Na gut. Mit Dosenfleisch."), g => g.eat()],
  [/^sudo\b/, t("Du stehst nicht auf der Liste. Dieser Vorfall wird gemeldet. An Dieter.")],
  [/^make\b/, t("Mach dir selbst eins.")],
  [/^(xyzzy|plugh)$/, t("Eine hohle Stimme sagt: Dose."), g => g.sparkle()],
  [/^(rm|del|format)\b/, t("0 Dateien gelöscht. Dieter hat vorher schon alles aufgegessen."), g => g.boom()],
  [/^(ls|dir)\b/, t("gewinn.exe  erbschaft.pdf  prinz.doc  unverdaut/")],
  [/^cat\b/, t("Miau.")],
  [/^ping\b/, t("PONG. Antwort aus dem Magen nach 2 Stunden.")],
  [/^(uptime|date|time)$/, t("Mindestens haltbar bis: siehe Deckel.")],
  [/^(exit|quit|logout|bye|:q!?|:wq|:x)$/, t("Hier kommt man nur auf natürlichem Weg heraus.")],
  [/^(vim?|emacs|nano|ed)\b/, t("Aus diesem Editor hat noch niemand herausgefunden. Nimm lieber den Darm.")],
  [/^42$/, t("Stimmt. Und wie war die Frage?")],
  [/^(coffee|tea|brew|kaffee|tee|café|thé|té|chá|418)\b/, t("418: Ich bin eine Dose, keine Teekanne.")],
  [/^(pigeon|taube|rfc ?1149|1149)$/, t("Die Brieftaube ist unterwegs. Laufzeit: 45 Minuten. Paketverlust: 55 %.")],
  [/^(evil( bit)?|rfc ?3514|3514)$/, t("Böses Bit gesetzt. Endlich ehrliche Spammails.")],
  [/^(helo|ehlo|hello|hi|hallo|hola|salut|olá)\b/, t("250 Tach.")],
  [/^login\b/, t("Du bist schon drin. Tiefer geht es kaum.")],
  [/^(sing|song|vikings?|wikinger)$/, t("Dose, Dose, Dose, Dose! Am Nebentisch singen Wikinger mit."), g => g.cheer()],
  [/^(please|bitte|por favor|s'il te plaît)\b/, t("Endlich mal jemand mit Manieren.")],
  [/^(i|inv|inventory)$/, g => t("Du trägst eine Gabel, {0} Züge und ein ungutes Gefühl.", number.format(g.moves))],
  [/^(kill|killall)\b/, t("Dieter lebt. Getroffen wurde nur dein Appetit.")],
  [/^git\b/, t("Das hier ist kein Repository, das ist ein Magen. Schuld ist trotzdem Dieter, in allen Zeilen.")],
  [/^tar\b/, t("Nenn die Optionen, ohne nachzuschlagen. Siehst du.")],
  [/^hack\b/, t("Zugriff gewährt. Du bist im Hauptrechner. Er ist aus Blech."), g => g.sparkle()],
  [/^(8 ?bit|pixel|retro)$/, g => g.pixel() ? t("Ab jetzt hat alles Ecken.") : t("Und wieder rund.")],
  [/^(traceroute|tracert)\b/, t("1 Mund, 2 Speiseröhre, 3 Magen, 4 Zeitüberschreitung, 5 Spamordner.")],
  [/^python/, t("Schlangen gehören nicht auf den Teller. Hier schon.")],
  [/^(chmod|chown)\b/, t("Jetzt darf jeder in den Magen. Keine gute Idee.")],
  [/^(spam|menu|menü)$/, t("Heute auf der Karte: Dose mit Ei, Dose mit Speck, Dose mit Dose.")],
  [/^(reboot|shutdown|halt)\b/, t("Geht nicht. Hier wird gerade ein Update verdaut.")],
  [/^(top|htop|ps)\b/, t("99 % Verdauung, 1 % Werbung.")],
];
export const SECRETS = LORE.length;

/** Was auf eine Zeile hin im Terminal steht. g: was sie im Spiel anstellen darf, siehe game.js */
export function answer(line, g) {
  const said = line.replace(/^\s*a\d+\s+/i, "").trim().replace(/\s+/g, " ").toLowerCase(), spell = SPELL.exec(said);
  if (!said) return [];
  if (spell) return g.cast(spell[1]) ? [] : [t("Erst das Level anfangen, dann zaubern.")];
  if (HELP.test(said)) return [t("Es versteht LOOK, EAT, WHOAMI, MAN DIETER und alle Zauberbefehle. Der Rest ist geheim."), t("Gefunden: {0} von {1}", number.format(g.lore.length), number.format(SECRETS))];
  const at = LORE.findIndex(([pattern]) => pattern.test(said));
  if (at < 0) return [t("{0}: Befehl nicht gefunden. Vermutlich gegessen.", said.toUpperCase())];
  const [, reply, effect] = LORE[at], isNew = !g.lore.includes(at), lines = [typeof reply === "function" ? reply(g) : reply];
  effect?.(g);
  if (isNew) {
    g.lore.push(at);
    lines.push(t("Geheimnis {0} von {1}", number.format(g.lore.length), number.format(SECRETS)));
    if (g.lore.length === SECRETS) lines.push(t("Alle gefunden. Du bist jetzt Root, also Wurzelgemüse."));
  }
  return lines;
}
