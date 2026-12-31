// What's said and shown of a title where TMDB gives several answers: its age rating and its wide picture. Chosen here and nowhere else, so the hourly
// job, the full catalogue and the accounts service always agree (Jaws was PG on one page and 12A on the next, which matters for Family Mode).
// a long name that comes in capitals is written like the rest (tenner.js and site-worker/index.js do the same)
export const calm = (x) => x.length < 12 || !/ /.test(x) || x !== x.toUpperCase() || x === x.toLowerCase() ? x : x.toLowerCase().replace(/(^|[^\p{L}’'])(\p{L}+)/gu, (m, a, w, i) => /^(bts|lego|tv|uk|usa?|ufc|wwe|bbc|nba|nfl|dc|fbi|cia|ii|iii|iv|vi|vii|viii)$/.test(w) ? a + w.toUpperCase() : i && a === ' ' && /^(a|an|and|at|for|in|of|on|or|the|to)$/.test(w) ? m : a + w[0].toUpperCase() + w.slice(1));
export const AGES = ['U', 'PG', '12', '12A', '15', '18', 'R18'];   // the BBFC's, youngest first
// d: TMDB's page for it, asked for with release_dates (a film) or content_ratings (a show). A film can be rated again years later, up (Jaws: PG, now 12A)
// or down (The Godfather: 18, now 15), so the newest rating given for cinemas is the one that stands (a disc's or a download's only when there's no other: those said 12 of John Wick: Chapter 2 and Prisoners); of two from the same day, the older age. TMDB's dates are filled in by volunteers,
// though, so a U or a PG counts only when nothing says 12 or over: a wrong date can't let a film into Family Mode
// By hand, where every answer TMDB has is wrong: checked against the BBFC's own site. '' where nobody has rated it here, so Family Mode leaves it out
export const AGE = { m324552: '15', m146233: '15', m238: '15', t81049: '', t245551: '15',
  m587682: '', m585268: '', m73986: '', m532869: '', m1309344: '', m987622: '', m1244643: '', m1239511: '' };
export function ageOf(d, type) {
  const own = AGE[(type === 'tv' ? 't' : 'm') + d.id]; if (own != null) return own;
  const gb = (l) => (l?.results || []).find((r) => r.iso_3166_1 === 'GB');
  if (type === 'tv') {   // a crime drama marked U or PG is nearly always a slip there, so Family Mode treats it as not rated
    const age = gb(d.content_ratings)?.rating || '', g = (d.genres || []).map((x) => x.id); return /^(U|PG)$/.test(age) && g.includes(80) && ![16, 10751, 10762].some((x) => g.includes(x)) ? '' : age;
  }
  const all = (gb(d.release_dates)?.release_dates || []).filter((x) => AGES.includes(x.certification)), older = all.filter((x) => AGES.indexOf(x.certification) > 1);
  const kept = older.length ? older : all, cinema = kept.filter((x) => x.type >= 1 && x.type <= 3);
  return (cinema.length ? cinema : kept).sort((a, b) => String(b.release_date).slice(0, 10).localeCompare(String(a.release_date).slice(0, 10)) || AGES.indexOf(b.certification) - AGES.indexOf(a.certification))[0]?.certification || '';
}
// d: asked for with images. TMDB's own choice, unless it's marked as being in a language, so has the title written on it: then the best liked with none
export function wideOf(d) {
  const l = d.images?.backdrops || [], own = d.backdrop_path || '', bare = (x) => !x.iso_639_1; if (!l.length || l.some((x) => x.file_path === own && bare(x))) return own;
  return l.filter((x) => x.file_path && bare(x) && x.width >= 1280).sort((a, b) => b.vote_average - a.vote_average || b.width - a.width)[0]?.file_path || own;
}
// gb: TMDB's places to watch it here -> [with a subscription, for nothing]. Prime Video under "free" alone is a free first episode of another service's show (Stick, Frisco King), so it doesn't count
export function openOn(gb) {
  const f = gb.flatrate || [], prime = (p) => /^(amazon )?prime( video)?\b(?!.*channel)/i.test(p.provider_name);
  return [f, [...(gb.free || []), ...(gb.ads || [])].filter((p) => !prime(p) || /free|ads/i.test(p.provider_name) || f.some(prime))];
}
