// Wie ein geübter Mensch die Minispiele spielt, mit der Maus und mit den Tasten. Für test_micro.mjs.
const WAYS = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
export const DT = 1 / 60, ROUND = Object.keys(WAYS);
const side = (from, to, slack = 2) => to > from + slack ? ["right"] : to < from - slack ? ["left"] : [];
const toward = way => ({ x: 50 + WAYS[way][0] * 30, y: 50 + WAYS[way][1] * 30 });
/** Welche Taste den Rahmen näher an den Platz bringt, der dran ist */
const walk = (game, to) => { const a = game.spots[game.on], b = game.spots[to]; if (game.on === to) return { act: true }; const x = b.x - a.x, y = b.y - a.y; return { hit: Math.abs(x) > Math.abs(y) ? x > 0 ? "right" : "left" : y > 0 ? "down" : "up" }; };
const first = game => game.spots.findIndex(({ gone }) => !gone);

// Was ein geübter Mensch täte. mouse: {x, y, tap}, keys: {hold: [...], hit, act}
const falling = game => game.bites.filter(({ state, y }) => !state && y > -10).sort((a, b) => b.y - a.y)[0] || game.bites.find(({ state }) => !state);
const danger = game => { const near = game.hooks.filter(({ age }) => age < .77), down = near.filter(({ age }) => age > .36), cost = x => Math.abs(x - game.x) + Math.abs(x - 50) * .6;
  return Array.from({ length: 83 }, (_, i) => i + 9).filter(x => near.every(one => Math.abs(one.x - x) > 13) && down.every(one => (one.x - x) * (one.x - game.x) > 0)).sort((a, b) => cost(a) - cost(b))[0] ?? game.x; };
const target = game => game.bugs.find(({ state, from }) => !state && game.clock > from + .25)?.way;
const incoming = game => game.mails.filter(({ state, near }) => !state && near > 0).sort((a, b) => b.near - a.near)[0]?.way;
const drop = (game, pace) => Math.abs(Math.sin((game.clock + DT) * 2.1 * pace) * 36) < 4;
const slot = game => { const at = game.at[game.stopped]; if (at === undefined) return false; const goal = (game.stopped ? Math.round(game.at[0]) : Math.round(at)) % 3; return Math.abs(((at - goal) % 3 + 4.5) % 3 - 1.5) < .3; };
const meat = game => game.swapped > 2 && !game.shown && game.clock > 0 ? game.at[game.meat] : -1;
const sum = game => game.answers.indexOf(game.a + game.b);
const leap = (game, pace) => !game.y && game.mails.some(({ x, hit }) => !hit && x > 26 && x < 34 + 10 * pace);
const tap = (when, x = 50, y = 50) => ({ mouse: (game, pace) => ({ x, y, tap: when(game, pace) }), keys: (game, pace) => ({ act: when(game, pace) }) });
const aim = which => ({ mouse: game => { const to = which(game); return to < 0 ? {} : { ...game.spots[to], tap: true }; }, keys: game => { const to = which(game); return to < 0 ? {} : walk(game, to); } });
const lift = (from, to, slack = 2) => side(from, to, slack).map(way => way === "right" ? "down" : "up");
const hold = when => ({ mouse: (game, pace) => ({ x: 50, y: 50, down: Boolean(when(game, pace)) }), keys: (game, pace) => ({ down: Boolean(when(game, pace)) }) });
const both = where => ({ mouse: where, keys: game => { const { x, y } = where(game); return { hold: [...side(game.x, x), ...lift(game.y, y)] }; } });
/** Wohin die Schlange jetzt muss: erst quer, dann hin, nie rückwärts */
const route = game => { const [head] = game.body, bite = game.bites[game.eaten] || head, x = bite.x - head.x, y = bite.y - head.y, wants = [x && (x > 0 ? "right" : "left"), y && (y > 0 ? "down" : "up")].filter(Boolean), back = ROUND[(ROUND.indexOf(game.way) + 2) % 4];
  return wants.includes(game.way) ? game.way : wants.find(way => way !== back) || (game.way === "up" || game.way === "down" ? "left" : "up"); };
/** Wo die Erbse hinmuss, damit sie die Ente trifft, die am leichtesten zu haben ist */
const lead = game => { if (game.peas.some(({ gone }) => !gone)) return null; const spots = game.ducks.filter(({ hit }) => !hit).map(({ x, y, way, fast }) => { let to = x + way * fast * ((78 - y) / 170 + .1); if (to > 89) to = 178 - to; if (to < 11) to = 22 - to; return to; }); return spots.sort((a, b) => Math.abs(a - game.x) - Math.abs(b - game.x))[0] ?? null; };
const beat = game => game.notes.find(({ state }) => !state);
const blaze = game => { const left = game.flames.filter(({ life }) => life); return left.sort((a, b) => Math.abs(a.x - game.x) - Math.abs(b.x - game.x))[0]?.x ?? 50; };
export const BOTS = {
  stamp: tap(game => !game.down && game.mails.some(({ x, done }) => !done && Math.abs(x - 50) < 8)),
  popups: aim(first),
  nothing: { mouse: () => ({}), keys: () => ({}) },
  catch: { mouse: game => ({ x: falling(game)?.x, y: 80 }), keys: game => ({ hold: side(game.x, falling(game)?.x ?? 50, 4) }) },
  pump: tap(game => game.full < .78),
  dodge: { mouse: game => ({ x: danger(game), y: 80 }), keys: game => ({ hold: side(game.x, danger(game)) }) },
  password: { mouse: game => game.done < 4 ? { x: 14 + ["left", "up", "down", "right"].indexOf(game.code[game.done]) * 24, y: 76, tap: true } : {}, keys: game => ({ hit: game.code[game.done] }) },
  link: { mouse: game => game.age > .3 ? { ...game.link, tap: true } : {}, keys: game => ({ hold: [...side(game.x, game.link.x), ...side(game.y, game.link.y).map(way => way === "right" ? "down" : "up")], act: Math.abs(game.x - game.link.x) < 10 && Math.abs(game.y - game.link.y) < 5 }) },
  slots: tap(slot),
  sort: { mouse: game => ({ x: game.mails[game.at] ? 20 : 80, y: 60, tap: game.at < 5 }), keys: game => ({ hit: game.mails[game.at] ? "left" : "right" }) },
  lid: tap(drop),
  shake: { mouse: (game, _, clock) => ({ x: 50 + Math.sin(clock * 16) * 20, y: 50 }), keys: game => ({ hit: game.way < 0 ? "right" : "left" }) },
  find: aim(game => game.found ? -1 : game.spam),
  balance: { mouse: game => ({ x: 50 - (game.lean * 90 + game.speed * 25), y: 50 }), keys: game => ({ hold: side(game.lean + game.speed * .3, 0, .03) }) },
  shells: aim(meat),
  jump: tap(leap),
  shield: { mouse: game => incoming(game) ? toward(incoming(game)) : {}, keys: game => ({ hit: incoming(game) === game.way ? undefined : incoming(game) }) },
  whack: { mouse: game => target(game) ? { ...toward(target(game)), tap: true } : {}, keys: game => ({ hit: target(game) }) },
  robot: aim(game => game.wait < 0 ? sum(game) : -1),
  opener: { mouse: (game, _, clock) => ({ x: 50 + Math.cos(clock * 7) * 30, y: 50 + Math.sin(clock * 7) * 30 }), keys: game => ({ hit: ROUND[(ROUND.indexOf(game.last) + 1) % 4] }) },

  // micro-post.js
  captcha: aim(game => game.spots.findIndex(({ tin, done }) => tin && !done)),
  caps: hold(game => game.letters.find(({ x }) => x > 50)?.big),
  scan: both(game => game.bug),
  usb: tap(game => game.plugs[game.at] && game.plugs[game.at].turn % 4 !== game.plugs[game.at].want),
  cables: aim(game => game.right),
  tear: { mouse: game => ({ x: Math.min(96, game.p + 9), y: game.line(Math.min(96, game.p + 9)) }), keys: game => ({ hold: ["right", ...lift(game.y, game.line(game.p + 2))] }) },
  mixer: { mouse: game => { const bar = game.bars.find(({ y, want }) => Math.abs(y - want) > 4); return bar ? { x: bar.x, y: bar.want, tap: true, down: true } : {}; },
    keys: game => { const to = game.bars.findIndex(({ y, want }) => Math.abs(y - want) > 3); return to < 0 ? {} : to === game.on ? { hold: lift(game.bars[to].y, game.bars[to].want) } : { hit: to > game.on ? "right" : "left" }; } },
  echo: { mouse: game => game.ready && !game.over ? { ...toward(game.code[game.done]), tap: true } : {}, keys: game => game.ready ? { hit: game.code[game.done] } : {} },
  pong: { mouse: game => ({ x: game.ball.x, y: 87 }), keys: game => ({ hold: side(game.x, game.ball.x, 3) }) },
  bits: aim(game => { const wrong = game.sum ^ game.want; return game.spots.findIndex(({ worth }) => worth & wrong); }),
  // micro-office.js
  hangup: { mouse: game => game.rest > 0 || game.hung > 1 ? {} : game.held ? { x: game.base, y: 59, down: !game.there } : { x: game.x, y: game.y, tap: true, down: true }, keys: game => game.rest > 0 ? {} : { hold: [...side(game.x, game.base, 6), ...lift(game.y, 59, 6)], act: game.there } },
  queue: tap(game => game.now === game.mine),
  lens: { mouse: game => ({ ...game.spot, tap: Math.hypot(game.x - game.spot.x, game.y - game.spot.y) < 8 }), keys: game => ({ hold: [...side(game.x, game.spot.x), ...lift(game.y, game.spot.y)], act: Math.hypot(game.x - game.spot.x, game.y - game.spot.y) < 8 }) },
  flap: tap(game => { const { gap } = game.walls.find(({ x }) => x > 15) || { gap: 48 }; return game.y > gap + 3 && game.fall > -20; }),
  tug: tap(game => game.green),
  scratch: both(game => { const left = game.spots.filter((_, i) => !game.clear.has(i)), row = left.filter(({ y }) => Math.abs(y - game.y) < 10), near = (row.length ? row : left).sort((a, b) => Math.hypot(a.x - game.x, a.y - game.y) - Math.hypot(b.x - game.x, b.y - game.y))[0]; return near ? { x: near.x, y: Math.min(63, Math.max(43, near.y)) } : { x: 50, y: 50 }; }),
  rocket: tap(game => game.clock / game.end > .8),
  clock: { mouse: game => ({ x: 50 + Math.sin(game.want / 180 * Math.PI) * 26, y: 42 - Math.cos(game.want / 180 * Math.PI) * 26 }), keys: game => { const off = ((game.want - game.at) % 360 + 540) % 360 - 180; return { hold: side(0, off, 3) }; } },
  jam: hold(game => game.strain < (game.grip ? .85 : .25)),
  bingo: aim(game => game.miss),
  // micro-belly.js
  snake: { mouse: game => { const way = route(game), [head] = game.body; return { x: Math.min(99, Math.max(1, head.x * 10 + 5 + WAYS[way][0] * 30)), y: Math.min(99, Math.max(1, head.y * 10 + 5 + WAYS[way][1] * 30)) }; }, keys: game => { const way = route(game); return way === game.way ? {} : { hit: way }; } },
  pills: aim(game => game.clock > .5 ? game.spots.findIndex(({ value }) => value === game.many) : -1),
  pipes: aim(game => game.spots.findIndex(spot => !game.fits(spot))),
  count: aim(game => game.next - 1),
  toss: hold(game => !game.fly && !(game.charge && Math.abs(game.land(game.power) - game.goal) < 3)),
  half: { mouse: game => { const meat = game.rest > 0 ? null : game.meats[game.at]; return meat ? { x: meat.mid, y: 60, tap: true } : {}; }, keys: game => { const meat = game.rest > 0 ? null : game.meats[game.at]; return meat ? { hold: side(game.x, meat.mid, 1), act: Math.abs(game.x - meat.mid) < 2 } : {}; } },
  tunnel: tap(game => game.x > game.goal - 1),
  pairs: aim(game => game.clock < game.shut ? -1 : game.twins.find(at => !game.spots[at].found) ?? -1),
  lander: hold(game => game.fall > 14 + (71 - game.y) * .75),
  ducks: { mouse: game => { const to = lead(game); return to === null ? {} : { x: to, y: 80, tap: true }; }, keys: game => { const to = lead(game); return to === null ? {} : { hold: side(game.x, to, 2), act: Math.abs(game.x - to) < 4 }; } },
};
// micro-boss.js
export const FINAL = {
  away: { mouse: game => game.to === null ? { x: game.foe, y: 60, tap: true } : {}, keys: game => ({ hold: side(game.x, game.to ?? game.foe, 4), act: Math.abs(game.x - game.foe) < 9 }) },
  pages: { mouse: game => game.ask ? { x: game.ask.no === "left" ? 29 : 71, y: 76, tap: true } : { x: 50, y: 72, tap: true }, keys: game => ({ hit: game.ask ? game.ask.no : "down" }) },
  reply: { mouse: game => ({ ...game.button, tap: !game.to }), keys: game => ({ hold: [...side(game.x, game.button.x, 6), ...lift(game.y, game.button.y, 4)], act: Math.abs(game.x - game.button.x) < 14 && Math.abs(game.y - game.button.y) < 7 }) },
  modem: tap(game => Math.abs(game.pitch - game.zones[game.pulled]) < 7),
  card: { mouse: game => { const card = game.cards[game.at]; if (!card || game.slide) return {}; const off = ((card.turn - card.want) % 4 + 4) % 4; return off ? { x: off === 3 ? 80 : 20, y: 74, tap: true } : { x: 67, y: 34, tap: true }; },
    keys: game => { const card = game.cards[game.at]; if (!card || game.slide) return {}; const off = ((card.turn - card.want) % 4 + 4) % 4; return off ? { hit: off === 3 ? "right" : "left" } : { act: true }; } },
  choir: { mouse: game => { const note = beat(game); return note ? { x: 26 + note.lane * 24, y: 60, tap: note.at - game.clock < .07 } : {}; }, keys: game => { const note = beat(game); return note && note.at - game.clock < .07 ? { hit: ["left", "up", "right"][note.lane] } : {}; } },
  burn: { mouse: game => ({ x: blaze(game), y: 80 }), keys: game => ({ hold: side(game.x, blaze(game), 3) }) },
  valve: { mouse: game => ({ x: game.zone, y: 60 }), keys: game => ({ hold: side(game.x, game.zone, 3) }) },
  squeeze: hold(game => game.storm),
};
