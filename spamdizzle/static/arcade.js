// Der Rahmen um Klopskanone, Klickbetrug und Dosenwall: lädt das Spiel, das dran ist, stellt ihm eine Bühne hin und reicht ihm, was es braucht.
// Was die Spiele können müssen: play(stage, k, g) spielt Level k zu Ende, brief(k, hard) sagt vorher, worum es geht.

import { el, state } from "./core.js";
import { calm } from "./dieter.js";
import * as noise from "./noise.js";
import { clean, picture } from "./parts.js";

const GAMES = { cannon: () => import("./cannon-view.js"), clicker: () => import("./clicker-view.js"), wall: () => import("./wall-view.js") };
const MOODS = { calm: "happy", open: "hungry", glad: "laugh", sad: "sick" };
const some = list => list[Math.floor(Math.random() * list.length)];

export const load = name => GAMES[name]();

/** Das eigene Maskottchen als fertige Bilder, eins je Miene -> faces("calm") */
export async function portraits(size = 200) {
  const look = clean(state.settings?.dieter?.on || {}), faces = {};
  await Promise.all(Object.entries(MOODS).map(async ([name, mood]) => {
    const canvas = faces[name] = el("canvas", { width: size, height: size }), image = new Image(), url = URL.createObjectURL(new Blob([picture(look, { mood, size })], { type: "image/svg+xml" }));
    try {
      image.src = url;
      await image.decode();
      canvas.getContext("2d").drawImage(image, 0, 0, size, size);
    } catch (error) { console.error(error); } finally { URL.revokeObjectURL(url); }   // ohne Bild geht es auch weiter
  }));
  return faces;
}

/** Eine Runde. tray: worin gespielt wird, k: das wievielte Level dieses Spiels, own: was game.js beisteuert, signal: abgebrochen
 * -> { won, score, stars, spare }, null heißt: jemand ist gegangen */
export async function round(tray, name, k, own, signal) {
  const stage = el("div", { className: "arena", tabIndex: -1 }), [game, faces] = await Promise.all([load(name), portraits()]);
  if (signal.aborted) return null;
  tray.append(stage);
  stage.focus({ preventScroll: true });
  try {
    const out = await game.play(stage, k, { calm, noise, some, face: mood => faces[mood] || faces.calm, signal, ...own });
    return signal.aborted ? null : out;
  } finally {
    stage.remove();
    for (const canvas of Object.values(faces)) canvas.width = canvas.height = 0;   // gibt die Pixel sofort frei
  }
}
