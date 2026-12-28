// Übersicht: das Sieb, die Post pro Tag, der Zustand der Postfächer und woher der Spam kommt

import { $, ago, api, chosen, complain, el, fill, grown, hideTip, isOpen, isWrong, keepFocus, kindOf, lang, longDay, number, once, percent, plural, score, sentences, serious, short, shortDay, state, svg, t, tip, tone } from "./core.js";
import { mailRow, title } from "./mails.js";
import { wakeDieter } from "./dieter.js";

const spam = lang === "de" ? t("Spam") : t("Spam").toLowerCase();   // neben „erwünscht“ und „unsicher“

export function drawOverview() {
  const { overview: o } = state, all = chosen(), counted = all.filter(d => d.dry !== o.active);   // nicht vermischen, was wäre und was war
  const spam = counted.filter(d => d.label === "spam").length, open = all.filter(isOpen).length, wrong = all.filter(isWrong).length;
  const learned = o.learned, enough = Math.min(learned.spam, learned.ham) >= o.need;
  // Verschoben wird nur, wo auch aus dem Postfach selbst genug Erwünschtes bekannt ist
  const [most] = o.accounts.filter(a => !state.account || a.name === state.account).sort((a, b) => b.wanted - a.wanted), short = most?.wanted < o.need_wanted, ready = enough && !short;
  if (!o.accounts.length) {
    $("headline").textContent = tone("Dieter hat Hunger.", "Richte dein erstes Postfach ein.");
    $("subline").textContent = sentences(tone("Richte dein erstes Postfach ein.", ""),
      t("Danach lernt der Filter aus deinen Ordnern. Verschoben wird erst etwas, wenn du oben auf „{0}“ stellst.", tone("Fressen", "Aktiv")));
  } else if (!counted.length) {
    $("headline").textContent = !ready ? tone("Dieter geht noch zur Schule.", "Der Filter lernt noch.") :
      serious ? o.active ? t("Noch keine Mail aussortiert.") : t("Noch keine Mail im Probelauf.") : all.length ? t("Frisch gedeckt.") : t("Der Teller ist leer.");
    $("subline").textContent = ready ? sentences(o.active ? t("Ab jetzt kommt Spam in den Spamordner.") : t("Ab jetzt bleibt alles liegen."),
      all.length ? t("Unten siehst du die Post von vorher.") : t("Sobald neue Post kommt, erscheint sie hier.")) :
      enough ? t("Aus dem Postfach {0} kennt der Filter erst {1} von {2} erwünschten Mails. Bis dahin bleibt dort alles liegen.", most.name, number.format(most.wanted), number.format(o.need_wanted)) :
      t("Der Filter kennt {0} und {1} erwünschte, nötig sind je {2}.", plural(learned.spam, "Spam-Mail", "Spam-Mails"), number.format(learned.ham), number.format(o.need));
  } else {
    const part = [number.format(spam), plural(counted.length, "Mail", "Mails").replace("-", "-\u2060")];   // „e-mails“ nicht umbrechen
    $("headline").textContent = o.active ? tone("{0} von {1} verputzt.", "{0} von {1} aussortiert.", ...part) :
      tone("{0} von {1} zum Fressen gern.", "{0} von {1} hätte der Filter aussortiert.", ...part);
    $("subline").textContent = sentences(
      serious ? t("In den letzten {0} Tagen.", o.days) : o.active ? t("So viel Spam hat der Filter in den letzten {0} Tagen aussortiert.", o.days) : t("So viel Spam hätte der Filter in den letzten {0} Tagen aussortiert.", o.days),
      o.active ? "" : t("Im Probelauf bleibt alles liegen."),
      wrong ? t("{0} bekannt und gelernt.", plural(wrong, "Irrtum ist", "Irrtümer sind")) : t("Bisher ist kein Irrtum bekannt."));
  }
  const ill = o.accounts.filter(a => a.problem);   // gehört nach oben, der Kasten mit den Postfächern steht auf dem Telefon zwei Bildschirme tiefer
  $("ill").hidden = !ill.length;
  $("ill").textContent = !ill.length ? "" : o.who ? health(ill[0]).text : ill.length === 1 ? tone("„{0}“ bekommt gerade nichts zu fressen: {1}", "Postfach „{0}“ wird gerade nicht gefiltert: {1}", ill[0].name, health(ill[0]).text) :
    t("{0} Postfächer werden gerade nicht gefiltert. Woran es liegt, steht bei jedem dabei.", number.format(ill.length));
  $("review").hidden = Boolean(o.accounts.length) && !open;
  $("review").href = o.accounts.length ? "#mails/unsicher" : "#postfaecher/neu";
  $("review").textContent = !o.accounts.length ? t("Postfach hinzufügen") :
    open === 1 ? t("Eine unsichere Mail ansehen") : t("{0} unsichere Mails durchsehen", number.format(open));
  $("view-uebersicht").classList.toggle("bare", !o.accounts.length);

  drawHello();
  if (!serious) drawYear();
  wakeDieter();
  drawDays(all);
  drawWeeks(all);
  drawBoxes();
  if (serious) drawLearned(); else drawFacts(all);
  drawOrigins(all);
  drawWaiting(open);
  $("words-box").hidden = !enough || tasteless;
}

/** Das Bild der gelernten Wörter steht ganz unten und kommt erst, wenn jemand bis dorthin rollt. Wo es nichts zu zeigen gibt, fehlt es ganz. */
let tasteless = false;
new IntersectionObserver(async ([entry], watch) => {
  if (!entry.isIntersecting) return;
  watch.disconnect();
  tasteless = !await import("./bubbles.js").then(({ serve }) => serve()).catch(() => false);
  if (tasteless) $("words-box").hidden = true;
}).observe($("words-box"));

/** Wer einen eigenen Zugang bekommen hat, sieht hier zum ersten Mal, was das ist und wer noch hineinsieht. */
function drawHello() {
  const { overview: o } = state;
  if (!o.greet || !$("hello").hidden) return void ($("hello").hidden = !o.greet);
  $("hello").replaceChildren(
    el("p", { textContent: sentences(tone("Hallo! Ich bin Dieter und fresse den Spam aus deinem Postfach. Jemand anderes betreibt mich und hat dir diesen Zugang gegeben.", "Das ist der Spamfilter für dein Postfach. Jemand anderes betreibt ihn und hat dir diesen Zugang gegeben."),
      !o.active || !o.accounts[0].active ? t("Noch ist Probelauf, es wird nichts verschoben.") : o.accounts[0].wanted < o.need_wanted ? t("Noch lernt der Filter dein Postfach kennen, so lange bleibt alles liegen.") : t("Spam kommt in den Spamordner, gelöscht wird nichts."),
      t("Du musst nichts tun. Wenn du magst, entscheide unsichere Mails und hol unter „Mails“ zurück, was zu Unrecht aussortiert wurde."), watched(o.accounts[0]),
      o.accounts[0].private && t("Ändere aber gleich unter „Einstellungen“ dein Passwort, denn das erste kennt auch, wer es vergeben hat.")) }),
    el("p", {}, el("button", { type: "button", className: "plain", textContent: t("Verstanden"), on: { click: () => {
      o.greet = false;
      $("hello").hidden = true;
      $("headline").focus();
      api("met", {}).catch(complain);
    } } }), " ", el("a", { href: "/hilfe#gast", textContent: t("Mehr dazu in der Hilfe") })));
  $("hello").hidden = false;
}
const watched = account => account.private ? t("Wer den Filter betreibt, sieht von diesem Postfach nur Zahlen.") : t("Wer den Filter betreibt, sieht hier auch Absender und Betreff deiner Mails.");

/** Der Rückblick steht vom 20. Dezember bis Ende Januar neben Dieter, sonst bei den Medaillen. Vorher gibt es nichts zu erzählen. */
const review = async year => (await import("./year.js")).open(year);
function drawYear() {
  const now = new Date(), year = now.getMonth() ? now.getFullYear() : now.getFullYear() - 1, due = !now.getMonth() || now.getMonth() === 11 && now.getDate() >= 20;
  $("year").hidden = !due || !grown(state.overview.years[year]);
  $("year").textContent = t("Dosenjahr {0}", String(year));
  $("year").onclick = event => once(event.currentTarget, () => review(year).catch(complain));
}

// --- Das Sieb: jede Mail ein Punkt auf der Skala von erwünscht bis Spam ---

export function drawSieve(fresh = false) {
  const box = $("sieve"), dots = chosen(), o = state.overview;
  $("sieve-box").hidden = !dots.length;
  const width = Math.max(280, box.clientWidth || $("hero").clientWidth || 1000);
  const small = width < 620, [size, gap, rows] = serious ? (small ? [7, 3, 11] : [8, 3, 13]) : small ? [9, 2, 10] : [12, 2, 9], pitch = size + gap;
  const columns = Math.floor(width / pitch), top = 24, floor = top + rows * pitch, height = floor + 30;
  const left = (width - columns * pitch) / 2;
  box.setAttribute("viewBox", `0 0 ${width} ${height}`);
  box.style.height = height + "px";
  // Jeder Bereich bekommt ganze Spalten, damit kein Punkt auf der falschen Seite einer Schwelle steht.
  const values = [0, o.unsure_from, o.spam_from, 1], edges = values.map(v => Math.round(v * columns));
  const columnOf = value => {
    const zone = value >= values[2] ? 2 : value >= values[1] ? 1 : 0, from = edges[zone], many = Math.max(1, edges[zone + 1] - from);
    const part = (value - values[zone]) / (values[zone + 1] - values[zone] || 1);
    return Math.min(columns - 1, from + Math.min(many - 1, Math.floor(part * many)));
  };
  const piles = Array.from({ length: columns }, () => []);
  for (const dot of dots) piles[columnOf(dot.score)].push(dot);
  const marks = [svg("line", { class: "axis", x1: 0, x2: width, y1: floor + 2, y2: floor + 2 })];
  for (const [zone, name] of [[1, t("unsicher")], [2, spam]]) {
    const value = values[zone], at = Math.round(left + edges[zone] * pitch) - .5;
    marks.push(svg("line", { class: "limit", x1: at, x2: at, y1: top - 6, y2: floor + 2 }),
      svg("text", { x: at, y: top - 12, "text-anchor": small ? "end" : "middle" }, t("{0} ab {1}", name, short.format(value))));
  }
  const many = label => number.format(dots.filter(dot => dot.label === label).length), below = floor + 22;
  marks.push(svg("text", { class: "sum", x: 0, y: below }, t("{0} erwünscht", many("ham"))),
    svg("text", { class: "sum", x: left + (edges[1] + edges[2]) / 2 * pitch, y: below, "text-anchor": "middle" }, t("{0} unsicher", many("unsure"))),
    svg("text", { class: "sum", x: width, y: below, "text-anchor": "end" }, t("{0} Spam", many("spam"))));
  piles.forEach((pile, column) => {
    // Hohe Stapel enden oben. Irrtümer zuerst, damit sie nie verschwinden, dann die neuesten.
    const shown = pile.length > rows ? [...pile].sort((a, b) => isWrong(b) - isWrong(a) || b.id - a.id).slice(0, rows) : pile;
    shown.forEach((dot, row) => {
      const x = left + column * pitch + pitch / 2, y = floor - row * pitch - pitch / 2, wrong = isWrong(dot);
      const whose = dot.hidden ? { "data-hidden": "" } : { "data-id": dot.id };
      const mark = serious ? svg("circle", { class: kindOf(dot) + (wrong ? " wrong" : ""), ...whose, cx: x, cy: y, r: size / 2 - (wrong ? 1 : 0) }) :
        svg("use", { href: "#m-" + kindOf(dot), ...whose, x: x - size / 2, y: y - size / 2, width: size, height: size });
      mark.style.setProperty("--wait", Math.round(row * 35 + Math.random() * 260) + "ms");
      marks.push(mark);
      if (wrong && !serious) marks.push(svg("circle", { class: "ring", cx: x, cy: y, r: pitch / 2 + 1 }));
    });
  });
  const title = $("sieve-title");
  title.textContent = t("{0} nach ihrem Wert von 0, erwünscht, bis 1, Spam. Alle stehen auch in der Liste unter Mails.", plural(dots.length, "Mail", "Mails"));
  box.replaceChildren(title, ...marks);
  const sums = box.querySelectorAll(".sum"), [, middle, last] = [...sums].map(sum => sum.getBBox());
  const over = middle.x + middle.width + 12 - last.x;   // lange Wörter auf schmalen Schirmen
  if (over > 0) sums[1].setAttribute("x", middle.x + middle.width / 2 - over);
  $("sieve-others").hidden = !dots.some(dot => dot.hidden);
  $("sieve-box").classList.toggle("fresh", fresh);
}

const seen = new Map();
let hovered = null;
$("sieve").addEventListener("pointerover", async event => {
  const id = hovered = Number(event.target.dataset?.id) || null;
  hideTip();
  if (event.target.dataset?.hidden !== undefined) return tip(event.target, el("span", { textContent: tone("Privat. Dieter schaut weg.", "Aus einem Postfach, das jemand anderem gehört") }));
  if (!id) return;
  if (!seen.has(id)) seen.set(id, await api("mails/" + id).catch(() => null));
  const mail = seen.get(id);
  if (mail && hovered === id) tip(event.target, el("b", { textContent: title(mail) }),
    el("span", { textContent: mail.sender }), el("span", { textContent: t("Wert {0}", score.format(mail.score)) }));
});
$("sieve").addEventListener("pointerleave", () => { hovered = null; hideTip(); });
$("sieve").addEventListener("click", event => {
  if (event.target.dataset?.id) { hideTip(); location.hash = "mails/" + event.target.dataset.id; }
});

// --- Post pro Tag ---

const KINDS = [["ham", t("erwünscht")], ["unsure", t("unsicher")], ["spam", spam]];

function drawDays(dots) {
  $("days-box").hidden = !dots.length;
  if (!dots.length) return;
  const days = [], today = new Date();
  for (let back = state.overview.days - 1; back >= 0; back--) {
    days.push({ date: new Date(today.getFullYear(), today.getMonth(), today.getDate() - back), ham: 0, unsure: 0, spam: 0, sum: 0 });
  }
  const index = new Map(days.map((day, i) => [day.date.toDateString(), i]));
  for (const dot of dots) {
    const day = days[index.get(new Date(dot.ts * 1000).toDateString())];
    if (day) { day[kindOf(dot)]++; day.sum++; }
  }
  const box = $("days"), width = Math.max(280, box.clientWidth), height = 210, left = 34, top = 10, floor = height - 26;
  const most = Math.max(...days.map(d => d.sum)), step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(s => most / s <= 3) || most;
  const ceiling = Math.max(step, Math.ceil(most / step) * step), y = n => floor - n / ceiling * (floor - top);
  const slot = (width - left) / days.length, bar = Math.min(24, slot * .68);
  box.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const marks = [];
  for (let n = 0; n <= ceiling; n += step) {
    marks.push(svg("line", { class: n ? "grid" : "base", x1: left, x2: width, y1: Math.round(y(n)) + .5, y2: Math.round(y(n)) + .5 }),
      svg("text", { x: left - 8, y: y(n) + 4, "text-anchor": "end" }, number.format(n)));
  }
  days.forEach((day, i) => {
    const x = left + i * slot + (slot - bar) / 2, group = svg("g", { "data-day": i }), used = KINDS.filter(([kind]) => day[kind]);
    let from = 0;
    used.forEach(([kind], at) => {
      const bottom = y(from) - (at ? 2 : 0), upper = Math.min(bottom - 1, y(from += day[kind])), last = at === used.length - 1;
      const r = last ? Math.min(4, bar / 2, bottom - upper) : 0;
      group.append(svg("path", { class: kind, d: `M${x},${bottom}V${upper + r}Q${x},${upper} ${x + r},${upper}H${x + bar - r}` +
        `Q${x + bar},${upper} ${x + bar},${upper + r}V${bottom}Z` }));
    });
    group.append(svg("rect", { class: "hit", x: left + i * slot, y: top, width: slot, height: floor - top }));
    marks.push(group);
    const every = width < 520 ? 10 : 5;
    if ((days.length - 1 - i) % every === 0) {
      const edge = i === days.length - 1;
      marks.push(svg("text", { x: edge ? width : x + bar / 2, y: height - 6, "text-anchor": edge ? "end" : "middle" }, edge ? t("heute") : shortDay.format(day.date)));
    }
  });
  box.replaceChildren(...marks);
  box.onpointerover = event => {
    const day = days[event.target.closest("g")?.dataset.day];
    if (!day) return hideTip();
    tip(event.target, el("b", { textContent: longDay.format(day.date) }), ...KINDS.toReversed().map(([kind, name]) =>
      el("span", {}, el("i", { className: "dot " + kind }), el("strong", { textContent: number.format(day[kind]) }), " " + name)));
  };
  box.onpointerleave = hideTip;
  $("days-table").replaceChildren(
    el("thead", {}, el("tr", {}, ...[t("Tag"), ...KINDS.map(k => k[1])].map(name => el("th", { textContent: name, scope: "col" })))),
    el("tbody", {}, ...days.toReversed().map(day => el("tr", {}, el("th", { textContent: longDay.format(day.date), scope: "row" }),
      ...KINDS.map(([kind]) => el("td", { textContent: number.format(day[kind]) }))))));
}

/** Die Zahlen des Wochenberichts, mit seinen Wörtern */
function drawWeeks(dots) {
  const today = new Date(), monday = back => new Date(today.getFullYear(), today.getMonth(), today.getDate() - (today.getDay() + 6) % 7 - 7 * back);
  const [before, now] = [[1, 0], [0, -1]].map(([from, to]) => dots.filter(d => d.ts * 1000 >= monday(from) && d.ts * 1000 < monday(to)));
  const figures = some => [some.length, some.filter(d => d.moved).length, some.filter(d => d.label === "unsure").length].map(n => number.format(n));
  const sunday = monday(0);
  sunday.setDate(sunday.getDate() - 1);
  $("weeks").hidden = !state.overview.active || !before.length;
  $("weeks").textContent = sentences(tone("Letzte Woche ({0} bis {1}): {2} beschnuppert, {3} verputzt, {4} mit komischem Geruch.", "Letzte Woche ({0} bis {1}): {2} geprüft, {3} aussortiert, {4} unsicher.", shortDay.format(monday(1)), shortDay.format(sunday), ...figures(before)),
    now.length && tone("Diese Woche bisher: {0} beschnuppert, {1} verputzt, {2} mit komischem Geruch.", "Diese Woche bisher: {0} geprüft, {1} aussortiert, {2} unsicher.", ...figures(now)));
}

// --- Postfächer ---

export function health(account) {
  const { overview: o } = state;
  if (account.problem && o.who) {   // ändern lässt es sich nur anderswo, die Antwort des Mailservers hilft da nicht
    return { bad: true, text: sentences(account.locked ? tone("Dein Mail-Passwort passt nicht mehr zu dem, das Dieter kennt. Hast du es geändert? Dann sag der Person Bescheid, die den Filter betreibt.",
      "Der Filter kann sich an deinem Postfach nicht mehr anmelden, vermutlich wurde das Mail-Passwort geändert. Sag der Person Bescheid, die den Filter betreibt.") :
      t("Dein Postfach ist gerade nicht erreichbar, der Filter versucht es von selbst weiter. Dauert das länger als einen Tag, sag der Person Bescheid, die ihn betreibt."), t("So lange bleibt neue Post unsortiert liegen, verloren geht nichts.")) };
  }
  if (account.problem) return { bad: true, text: sentences(account.problem, account.ok && t("Zuletzt erreicht: {0}.", ago(account.ok)),
    account.locked ? !o.who && t("Trag beim Postfach das neue Passwort ein.") : t("Der Filter versucht es von selbst weiter.")) };
  if (account.wanted < o.need_wanted) {
    return { text: sentences(account.ok === null && t("Liest gerade die Ordner."), t("Lernt noch: {0} von {1} erwünschten Mails aus diesem Postfach.", number.format(account.wanted), number.format(o.need_wanted)),
      o.ham_days && t("Gelesenes im Posteingang zählt nach {0} von selbst.", plural(o.ham_days, "Tag", "Tagen")), !o.who && t("Schneller geht es mit einem Ordner voll Erwünschtem. Den wählst du beim Postfach aus.")) };
  }
  return { text: account.ok === null ? t("Wird gerade zum ersten Mal geprüft.") : t("Zuletzt geprüft {0}.", ago(account.ok)) };
}

function drawBoxes() {
  const { overview: o } = state;
  const figures = dots => [plural(dots.length, "Mail", "Mails"), number.format(dots.filter(d => d.label === "spam" && d.dry !== o.active).length)];   // wie in der Überschrift
  $("boxes-box").hidden = !o.accounts.length;
  fill($("boxes"), ...o.accounts.map(account => {
    const mine = state.dots.filter(d => d.account === account.name), state_ = health(account);
    return el("li", { className: state_.bad ? "bad" : "" },
      o.who ? el("b", { textContent: account.name }) : el("a", { href: "#postfaecher/" + encodeURIComponent(account.name), textContent: account.name }),
      el("span", { textContent: (o.active ? tone("{0}, {1} verputzt", "{0}, {1} aussortiert", ...figures(mine)) : t("{0}, {1} Spam", ...figures(mine))) }),
      el("p", { textContent: sentences(state_.text, o.active && !account.active && t("Bleibt im Probelauf."),
        account.private && !o.who && tone("Gehört jemand anderem, Dieter verrät nur Zahlen.", "Gehört jemand anderem, du siehst nur Zahlen."), o.who && watched(account)) }));
  }));
}

function drawLearned() {
  const { learned, total, who } = state.overview;
  $("learned").textContent = who ? t("Gelernt aus der Post aller Postfächer dieses Filters: {0} Spam-Mails, {1} erwünschte.", number.format(learned.spam), number.format(learned.ham)) : t("Gelernt aus {0} Spam-Mails und {1} erwünschten. {2}.", number.format(learned.spam), number.format(learned.ham), plural(learned.contacts, "bekannter Kontakt", "bekannte Kontakte"));
  if (total.days) $("learned").append(" ", t("Seit der Einrichtung aussortierter Spam: {0}, durchgelassene Mails: {1}, Tage im Einsatz: {2}.", number.format(total.eaten), number.format(total.kept), number.format(total.days)));
}

// --- Nährwerte: die nackten Zahlen, etikettiert wie auf jeder Dose ---

function drawFacts(dots) {
  const { overview: o } = state, share = n => dots.length ? ` (${percent.format(n / dots.length)})` : "";
  const many = kind => dots.filter(d => kindOf(d) === kind).length, alone = dots.filter(d => d.label === "spam" && kindOf(d) === "spam").length, foreign = dots.filter(d => d.hidden && kindOf(d) === "unsure").length;
  $("facts-box").hidden = !o.accounts.length;
  $("facts-per").textContent = t("je {0} Tage, Portion: {1}", o.days, plural(dots.length, "Mail", "Mails"));
  const line = (name, value, className = "") => el("tr", { className }, el("th", { textContent: name, scope: "row" }), el("td", { textContent: value }));
  fill($("facts"), el("tbody", {},
    ...[["ham", t("Erwünschte Post")], ["unsure", t("Unsicheres, noch offen")], ["spam", t("Spam")]].flatMap(([kind, name]) => [line(name, number.format(many(kind)) + share(many(kind))),
      kind === "unsure" && foreign ? line(t("davon fremde Post"), number.format(foreign), "part") : null]).filter(Boolean),   // darüber entscheidet, wem sie gehört
    line(t("davon ohne Hilfe erkannt"), number.format(alone) + (alone ? ` (${percent.format(alone / many("spam"))})` : ""), "part"),   // der Rest: von Hand als Spam gemeldet
    line(t("Irrtümer des Filters"), number.format(dots.filter(isWrong).length), "part"),
    line(o.who ? t("Gelernter Spam, alle Postfächer") : t("Gelernter Spam"), number.format(o.learned.spam), "heavy"),
    line(o.who ? t("Gelernte erwünschte Post, alle Postfächer") : t("Gelernte erwünschte Post"), number.format(o.learned.ham)),
    o.who ? "" : line(t("Bekannte Kontakte"), number.format(o.learned.contacts))));
}

// --- Woher der Spam kommt ---

function drawOrigins(dots) {
  const count = new Map();
  for (const dot of dots) if (kindOf(dot) === "spam" && dot.from) count.set(dot.from, (count.get(dot.from) || 0) + 1);
  const top = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 7);
  $("origins-box").hidden = !top.length;
  fill($("origins"), ...top.map(([domain, n]) => {
    const bar = el("i", {});
    bar.style.width = n / top[0][1] * 100 + "%";
    return el("li", {}, el("span", { textContent: domain }), el("b", { textContent: number.format(n) }), el("div", {}, bar));
  }));
}

// --- Wartet auf dich ---

let asked = "";
async function drawWaiting(open) {
  const doubts = state.account ? 0 : state.overview.doubts;
  $("waiting-doubts").hidden = !doubts;
  $("waiting-doubts").firstChild.textContent = serious ? plural(doubts, "gelernte Mail passt nicht zu ihrer Sorte", "gelernte Mails passen nicht zu ihrer Sorte") :
    plural(doubts, "gelernte Mail liegt Dieter noch quer im Magen", "gelernte Mails liegen Dieter noch quer im Magen");
  $("waiting-box").hidden = !state.overview.accounts.length || !state.dots.length && !doubts;
  const key = [open, state.account, state.overview.stamp].join();
  if (key === asked) return;
  asked = key;
  const mails = open ? await api("mails?" + new URLSearchParams({ kind: "open", account: state.account })).catch(() => { asked = ""; return []; }) : [];
  if (key !== asked) return;   // inzwischen neu gefragt, oder es hat nicht geklappt: Dann versucht es die nächste Runde
  keepFocus($("waiting"), () => $("waiting").replaceChildren(...mails.slice(0, 5).map(mail => mailRow(mail, { dated: true, buttons: true }))));
  $("waiting").hidden = !mails.length;
  $("waiting-empty").hidden = mails.length > 0;
}
