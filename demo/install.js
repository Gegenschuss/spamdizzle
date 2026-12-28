// Legt eine Demo auf den Startbildschirm. Chrome und Edge fragen selbst nach, auf iPhone und iPad geht es nur von Hand über „Teilen“.

/** place zeigt sich nur, wo es geht, button löst es aus. tell: sagt, was zu tun ist, wo der Browser nicht selbst fragt */
export function installable(place, button, tell) {
  let offer = null;
  place.hidden = navigator.standalone !== false || navigator.maxTouchPoints < 2;   // nur Safari kennt standalone, und dort ist es schon installiert, wenn es wahr ist
  addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    offer = event;
    place.hidden = false;
  });
  addEventListener("appinstalled", () => { place.hidden = true; });
  button.addEventListener("click", () => {
    if (!offer) return tell();
    offer.prompt();
    offer = null;   // jedes Angebot gilt nur einmal, nach einem Nein macht der Browser später ein neues
    place.hidden = true;
  });
}
