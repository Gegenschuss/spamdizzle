// Dosenrausch ohne Server: Das Spiel ist dasselbe wie im Programm, hier steht nur, was dort der Server tut. Diese Datei läuft zuerst,
// denn core.js will beim Laden schon wissen, welche Sprache gilt, und fragt mit fetch nach deren Texten.

import { answer } from "./saves.js";

const LANGUAGES = ["de", "en", "es", "fr", "pt"];
const wanted = [new URLSearchParams(location.search).get("lang"), ...navigator.languages || []].map(one => String(one).slice(0, 2).toLowerCase());
document.documentElement.lang = wanted.find(one => LANGUAGES.includes(one)) || "en";

const real = window.fetch.bind(window);
window.fetch = async (address, options = {}) => {
  const path = String(address);
  if (!path.startsWith("/api/")) return real(path.replace(/^\//, ""), options);   // im Programm liegt alles oben, hier vielleicht in einem Unterordner
  const [status, body] = answer(path.slice(5), options.body);
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
};

await import("./page.js");
