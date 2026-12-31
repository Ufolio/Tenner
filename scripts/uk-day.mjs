// The day an episode reaches the UK. TMDB gives the day it's shown in America, and an evening there is the early hours of
// the next day here. Used by the hourly job and by the accounts service (its alerts and Sunday email).
//   HBO, and HBO Max's own dramas and comedies: 9pm in New York, so 2am the next day. Harry Potter's first two were at 8am on the day
//   Apple TV: out on Wednesdays and Fridays. TMDB often files them the evening before
//   Showtime: TMDB has the Sunday broadcast, but Paramount+ has them on the Friday before
//   any other American channel (CBS, ABC, NBC...): the day after at the earliest, and often later, so `us` says it's America's date
const STREAMS = /netflix|prime video|amazon|disney\+|hulu|apple|peacock|paramount\+|bet\+|hbo|^max$|youtube|crunchyroll|tubi|roku|discovery\+|max originals|shudder|amc\+|bbc|itv|channel [45]|^sky|dave|alibi|dropout|angel|fawesome/i;
const NEXTDAY = new Set([157950]);   // NCIS: Sydney: filed under Australia, on CBS the evening before Paramount+ here
const ONTIME = new Set(['2026-12-25']);
export const plus = (d, n) => (!d || !n || ONTIME.has(d) ? d : new Date(Date.parse(`${d}T12:00Z`) + n * 864e5).toISOString().slice(0, 10));
// how long an episode usually is: the middle one of the first season's, as the newest can be a finale twice as long (Stranger Things: 129 minutes). TMDB's own figure is sometimes the whole series added up (The Whirlwind: 545), so not when it's twice that, or when it's over two and a half hours and nothing bears it out
// d: TMDB's page for a show, asked for with season/1
export function usual(d) {
  const l = (d['season/1']?.episodes || []).map((e) => e.runtime).filter((m) => m > 0).sort((a, b) => a - b);
  const mid = l[l.length >> 1], said = d.episode_run_time?.[0];
  return (said && !(mid ? said > mid * 2 : said > 150) ? said : mid) || d.last_episode_to_air?.runtime || null;
}
export function ukLate(d) {   // d: TMDB's page for a show. dl: days to add, us: nobody's said when the UK gets it
  const nets = (d.networks || []).map((x) => x.name || ''), has = (r) => nets.some((n) => r.test(n)), real = (d.genres || []).some((g) => /Documentary|Reality|Talk|News/.test(g.name));
  if (NEXTDAY.has(d.id)) return { dl: 1 };
  if (has(/showtime/i)) return { dl: new Date(`${d.next_episode_to_air?.air_date || d.last_episode_to_air?.air_date || d.first_air_date}T12:00Z`).getUTCDay() === 0 ? -2 : 0 };
  if (has(/apple/i)) return [2, 4].includes(new Date(`${d.next_episode_to_air?.air_date || d.last_episode_to_air?.air_date || d.first_air_date}T12:00Z`).getUTCDay()) ? { dl: 1, ap: 1 } : { dl: 0 };   // (ap: only the ones filed the evening before. Its older ones are filed on the right day)
  if (has(/^(cbs|nbc|the cw)$/i) || ((d.origin_country || []).includes('US') && has(/^(abc|fox)$/i))) return { dl: 1, us: 1 };   // (even when it's filed under somebody else's channel too)
  if (has(/^hbo$/i) || has(/^adult swim$/i) || (has(/^(hbo )?max$/i) && !real)) return { dl: 1 };
  if (nets.length && (d.origin_country || []).includes('US') && !has(STREAMS)) return { dl: 1, us: 1 };
  return { dl: 0 };
}
export function ukNext(d, today) {   // the next episode to reach the UK: the last one America had, if it's not been here yet
  const { dl, us, ap } = ukLate(d), [e] = [d.last_episode_to_air, d.next_episode_to_air].filter((x) => x?.air_date && plus(x.air_date, dl) >= today);
  return { dl: dl || undefined, us, ap, e, nx: e ? [plus(e.air_date, dl), e.season_number, e.episode_number] : undefined };
}
