// Das Terminal im Bauch versteht auch Getipptes und verrät nicht alles, was es kennt. Nichts davon verlässt den Browser.
import { number, t } from "./core.js";

const PLACES = [t("Speiseröhre. Es geht steil abwärts. Von oben kommt Post."), t("Du stehst im Magen. Die Säure steht auch. Irgendwo tropft ein Newsletter."),
  t("Du bist in einem Labyrinth aus lauter gleichen Darmschlingen.")];
const SPELL = /^(?:uid )?(search|move|expunge|store|idle|sort|filter|noop)\b/, HELP = /^(\?|help|info|hilfe|ayuda|aide|ajuda)$/;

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
  [/^(coffee|tea|brew(?! install)|kaffee|tee|café|thé|té|chá|418)(?!\p{L})/u, t("418: Ich bin eine Dose, keine Teekanne.")],
  [/^(pigeons?|tauben?|brieftauben?|palomas?|pombos?|rfc ?1149|1149)$/, t("Die Brieftaube ist unterwegs. Laufzeit: 45 Minuten. Paketverlust: 55 %.")],
  [/^(evil( bit)?|rfc ?3514|3514)$/, t("Böses Bit gesetzt. Endlich ehrliche Spammails.")],
  [/^(helo|ehlo|hello|hi|hallo|hola|salut|olá)(?!\p{L})/u, t("250 Tach.")],
  [/^login\b/, t("Du bist schon drin. Tiefer geht es kaum.")],
  [/^(sing|song|vikings?|wikinger|vikingos?)$/, t("Dose, Dose, Dose, Dose! Am Nebentisch singen Wikinger mit."), g => g.cheer()],
  [/^(please|bitte|por favor|s['’]il te plaît)\b/, t("Endlich mal jemand mit Manieren.")],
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
  [/^(crt|tube|monitor|röhre|röhrenmonitor)$/, g => g.tube() ? t("Der alte Monitor aus dem Keller. Er brummt noch.") : t("Monitor aus. Er kühlt jetzt bis Dienstag ab.")],
  [/^(roll|würfeln?|w20|1?d20|dice)\b/, g => {
    const n = 1 + Math.floor(Math.random() * 20);
    if (n === 20) g.cheer();
    return n === 20 ? t("Du würfelst eine 20. Dieter verschluckt den Würfel vor Begeisterung.") : n === 1 ? t("Du würfelst eine 1. Dir fällt die Gabel in die Magensäure.") : t("Du würfelst eine {0}. Die Spammail ist unbeeindruckt.", number.format(n));
  }],
  [/^(stats?|sheet|character|charakter|bogen)$/, g => t("Dieter, Dose der Stufe {0}. Stärke 8, Geschick 3 (keine Arme), Ausdauer 99 (Blech), Weisheit: steht auf dem Etikett.", number.format(g.level))],
  [/^((drop|select|insert)\b|.*; ?drop table)/, t("Der Tisch bleibt stehen. Daran wird noch gegessen.")],
  [/^(regexp?|grep|sed|awk)\b/, t("Du hattest ein Problem. Jetzt hast du zwei, und eins davon schmeckt nach Backslash.")],
  [/^(moo|muh|apt|brew install|npm)\b/, t("Dieser Magen hat Superkuhkräfte. Es war viel Rind dabei.")],
  [/^(clippy|klammer|office)$/, t("Es sieht so aus, als würdest du gerade verdaut. Brauchst du Hilfe dabei?")],
  [/^(2038|y2k|1970|epoch)$/, t("Am 19. Januar 2038 springt die Uhr zurück. Im Magen merkt das niemand.")],
  [/^(nan|null|undefined|nil|none)$/, t("NaN. Ist das nicht dieses indische Brot?")],
  [/^lorem\b/, t("Dolor sit amet. Sogar der Blindtext hat Bauchweh.")],
  [/^(dns|dig|nslookup|host)\b/, t("Es liegt am DNS. Es liegt immer am DNS.")],
  [/^(localhost|127\.0\.0\.1|home|cd ~?|cd)$/, t("127.0.0.1 ist es doch am schönsten.")],
  [/^404$/, t("404: Nachtisch nicht gefunden.")],
  [/^:\(\)/, t("Eine Gabelbombe! Dieter isst lieber ohne Besteck."), g => g.boom()],
  [/^(ai|ki|ia|bot|prompt)\b/, t("Als Dose habe ich dazu keine Meinung. Aber Hunger.")],
  [/^(segfault|crash|panic|bsod)$/, t("Speicherzugriffsfehler. Jemand hat in das falsche Fach im Kühlschrank gegriffen."), g => g.boom()],
];
const RUMOURS = [t("Man hört, im Keller steht noch ein Röhrenmonitor."), t("Man hört, manche schicken hier Brieftauben los."), t("Man hört, wer Rollenspiele mag, hat einen Würfel dabei."),
  t("Man hört, jemand hat hier einmal Kaffee bestellt."), t("Man hört, am Ende war es doch wieder das DNS."), t("Man hört, am Nebentisch sitzen Wikinger.")];
/** So nennt es alle, die schon etwas gefunden haben, je nachdem wie viel */
const rank = found => [[SECRETS, t("Wurzelgemüse")], [36, t("Hauptgericht")], [20, t("Beilage")], [8, t("Häppchen")], [0, t("Krümel")]].find(([least]) => found >= least)[1];
export const SECRETS = LORE.length;

/** Was auf eine Zeile hin im Terminal steht. g: was sie im Spiel anstellen darf, siehe game.js */
export function answer(line, g) {
  const said = line.replace(/^\s*a\d+\s+/i, "").trim().replace(/\s+/g, " ").toLowerCase(), spell = SPELL.exec(said);
  if (!said) return [];
  if (spell) return { no: [t("Erst das Level anfangen, dann zaubern.")], busy: [t("Moment, Dieter kaut noch.")], sealed: [`NO [SEALED] ${t("Der Befehl ist noch versiegelt.")}`] }[g.cast(spell[1])] || [];
  if (HELP.test(said)) return [t("Es versteht LOOK, EAT, WHOAMI, MAN DIETER und alle Zauberbefehle. Der Rest ist geheim."), t("Gefunden: {0} von {1}. Dein Rang: {2}", number.format(g.lore.length), number.format(SECRETS), rank(g.lore.length)),
    ...g.lore.length < SECRETS ? [RUMOURS[g.lore.length % RUMOURS.length]] : []];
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
