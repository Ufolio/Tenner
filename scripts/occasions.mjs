// Home's rows for the time of year. Each occasion has its dates, its headings (one a day, in turn) and what belongs in it.
// When nothing's on, the days of the week have their own. fetch-catalogue.mjs picks the titles; Home shows a row between its dates.
//   from, to   month-day, both included, or a function of the year
//   names      a heading that stops being true part way through has the last day it's used: ['Films to Wrap Presents To', '12-24']. byDay: one for each day, in order
//   words      TMDB's own keywords: a title needs one of them
//   films, shows, fits   which titles qualify. x: r score x 10, v how many rated it, m minutes, g genres, c age rating, d date, n name
const DAY = 864e5, iso = (t) => new Date(t).toISOString().slice(0, 10), plus = (d, n) => iso(Date.parse(d) + n * DAY);
export function easter(y) {   // Easter Sunday
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - (b >> 2) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return `${y}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String(n % 31 + 1).padStart(2, '0')}`;
}
const G = { action: 28, adventure: 12, animation: 16, comedy: 35, crime: 80, family: 10751, fantasy: 14, horror: 27, mystery: 9648, romance: 10749, scifi: 878, thriller: 53, war: 10752, tvAction: 10759, kids: 10762 };
const has = (x, ...g) => g.some((n) => x.g.includes(G[n])), good = (x, r, v) => x.r >= r && x.v >= v, mild = (x) => ['U', 'PG'].includes(x.c), film = (x) => x.k[0] === 'm';

export const OCCASIONS = [
  { id: 'newyear', from: '12-27', to: '12-31', names: ['See Out the Year', 'The Lost Days Before New Year', 'Still in Your Pyjamas? Good'], fits: (x) => film(x) && good(x, 70, 1500) && has(x, 'comedy') && !has(x, 'horror') },
  { id: 'newyearsday', from: '01-01', to: '01-02', names: ['Start the Year on the Sofa', 'New Year, Same Sofa'], fits: (x) => film(x) && good(x, 73, 3000) && has(x, 'comedy', 'adventure', 'family') && !has(x, 'horror') },
  { id: 'burns', from: '01-24', to: '01-25', names: ['Burns Night In', 'From Bonnie Scotland'], words: ['scotland', 'edinburgh, scotland', 'glasgow, scotland', 'scottish highlands'], fits: (x) => good(x, 60, 50) },
  { id: 'valentines', from: '02-08', to: '02-14', names: ['Love Is on the Telly', 'Dinner, Sofa, Film', 'Fall for One of These'], fits: (x) => film(x) && good(x, 66, 500) && has(x, 'romance') && !has(x, 'horror', 'war', 'action') },
  { id: 'bookday', from: (y) => { const d = `${y}-03-01`, n = (4 - new Date(d).getUTCDay() + 7) % 7; return plus(d, n); }, days: 2, names: ['You’ve Read the Book', 'From Page to Screen'], words: ['based on novel or book', 'based on children\'s book'], fits: (x) => good(x, 73, 1000) },
  { id: 'stpatricks', from: '03-15', to: '03-17', names: ['From the Emerald Isle', 'Set in Ireland'], words: ['ireland', 'dublin, ireland', 'northern ireland', 'belfast, north ireland'], fits: (x) => good(x, 60, 50) },
  { id: 'easter', from: (y) => plus(easter(y), -2), days: 4, byDay: true, names: ['Four Days, No Plans', 'Better Than an Egg Hunt', 'Better Than an Egg Hunt', 'Bank Holiday on the Sofa'], fits: (x) => film(x) && good(x, 66, 800) && has(x, 'family', 'animation') && mild(x) },
  { id: 'pride', from: '06-15', to: '06-30', names: ['Watch with Pride', 'Stories to Be Proud Of'], words: ['lgbt', 'gay theme', 'lesbian relationship', 'transgender'], fits: (x) => good(x, 70, 150) },
  { id: 'summer', from: '07-22', to: '08-31', names: ['Summer Holidays, Sorted', 'For When It Rains', 'Are We There Yet?', ['Six Weeks to Fill', '07-31']], fits: (x) => film(x) && good(x, 65, 800) && has(x, 'family', 'animation', 'adventure') && mild(x) },
  { id: 'halloween', from: '10-15', to: '10-31', names: ['Things That Go Bump in the Night', 'Best Watched with the Lights On', 'Don’t Watch These Alone', 'Behind the Sofa'], fits: (x) => good(x, 64, 400) && has(x, 'horror') },
  { id: 'spooky', from: '10-15', to: '10-31', names: ['Spooky, Not Scary', 'For Little Monsters', 'Tricks, Treats and Telly'], words: ['halloween', 'ghost', 'witch', 'monster', 'haunted house', 'vampire'], fits: (x) => good(x, 58, 200) && mild(x) && has(x, 'family', 'animation', 'kids') },
  { id: 'bonfire', from: '11-03', to: '11-05', names: ['Films That Go Bang', 'Stand Well Back', 'Remember, Remember'], words: ['explosion', 'bomb', 'spy', 'heist'], fits: (x) => film(x) && good(x, 63, 1000) && has(x, 'action') },
  { id: 'remembrance', from: '11-08', to: (y) => { const sun = 14 - (new Date(`${y}-11-14`).getUTCDay()); return `${y}-11-${Math.max(11, sun)}`; }, names: ['Stories of the World Wars'], words: ['world war i', 'world war ii'], fits: (x) => good(x, 70, 300) && has(x, 'war') && !has(x, 'comedy', 'animation') },
  // (Christmas films are kept out of every other row: fetch-catalogue.mjs)
  { id: 'christmas', from: '12-01', to: '12-26', names: ['One More Mince Pie, One More Film', 'Christmas on the Sofa', ['Films to Wrap Presents To', '12-24'], 'Christmas Favourites'], words: ['christmas'], fits: (x) => good(x, 58, 200) && !has(x, 'horror') },
  // the days of the week, when nothing else is on
  { id: 'weeknight', week: [1, 2, 3, 4], names: ['One Episode Before Bed', 'Half an Hour to Yourself', 'Just the One. Honest'], fits: (x) => !film(x) && x.m >= 15 && x.m <= 32 && good(x, 76, 300) && !has(x, 'kids', 'animation') },
  { id: 'friday', week: [5], names: ['Friday Night Thrillers', 'Friday Night, Phones Down'], fits: (x) => film(x) && good(x, 68, 1500) && has(x, 'thriller') },
  { id: 'saturday', week: [6], names: ['Big Saturday Night Films', 'Saturday Night, Lights Off'], fits: (x) => film(x) && good(x, 67, 5000) && has(x, 'action', 'adventure', 'scifi') },
  { id: 'sunday', week: [0], names: ['Sunday Afternoon on the Sofa', 'After the Sunday Roast'], fits: (x) => film(x) && good(x, 68, 1000) && has(x, 'family', 'comedy', 'adventure') && mild(x) },
];

// what's on for a day (2026-10-31): { id, name, from, to } each, the heading being the day's
export function occasionsOn(day) {
  const y = +day.slice(0, 4), n = Math.floor(Date.parse(day) / DAY), on = [], at = (v) => typeof v === 'function' ? v(y) : `${y}-${v}`;
  for (const o of OCCASIONS) if (o.from) { const from = at(o.from), to = o.days ? plus(from, o.days - 1) : at(o.to); if (day >= from && day <= to) on.push(o); }
  if (!on.length) on.push(...OCCASIONS.filter((o) => o.week?.includes(new Date(day).getUTCDay())));
  return on.map((o) => { const l = o.names.map((x) => [].concat(x)).filter(([, last]) => !last || day <= at(last)); return { id: o.id, name: o.names[o.byDay ? n - Math.floor(Date.parse(at(o.from)) / DAY) : -1] || l[n % l.length][0] }; });
}
