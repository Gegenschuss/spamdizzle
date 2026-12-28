// Das Spiel hat eine eigene Demoseite. Wer der Dose in den Mund greift, kommt dort heraus.

export function enter() {
  location.replace(`game/?lang=${document.documentElement.lang}`);   // replace: Zurück führt so auf die Übersicht und nicht gleich wieder hinein
  return new Promise(() => {});                                      // dunkel bleiben, bis die andere Seite da ist
}
export function leave() {}
