// Tenner TV's listings (tv.tenner.stream): every Freeview channel for the week ahead, made by the hourly job straight after
// the charts, from the open Freeview feed (github.com/dp247/Freeview-EPG). Everything goes in site/data/tv/:
//   index.json  the channels in order, with what's on each for the next few hours
//   <key>.json  one channel's week            find.json   every title still to come, for the search
//   films.json, sport.json, kids.json         onair.json  the same by folded name, for Watchlist alerts (worker/src/push.js)
//   match.json  what TMDB said about each title, so it's asked once a month at most
// A channel new to Freeview turns up by itself, under More Channels. If the feed is down, the last listings stay as they are.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('../site/', import.meta.url)), OUT = `${SITE}data/tv/`, FEED = 'https://raw.githubusercontent.com/dp247/Freeview-EPG/master/epg.xml';
export const GROUPS = { main: 'Main Channels', ent: 'Entertainment', film: 'Films and Drama', fact: 'Documentaries and Lifestyle', kids: 'Children', music: 'Music', news: 'News', shop: 'Shopping', more: 'More Channels' };
// key | name | the feed's name for it | group | where to watch it live | only in England, Scotland, Wales or Northern Ireland (e, s, w, n)
const LIST = `bbcone|BBC One|BBCOneLondonHD|main|i:bbcone|e
bbcones|BBC One|BBCOneScotHD|main|i:bbcone|s
bbconew|BBC One|BBCOneWalesHD|main|i:bbcone|w
bbconen|BBC One|BBCOneNorthernIreland|main|i:bbcone|n
bbctwo|BBC Two|BBCTwoHD|main|i:bbctwo|es
bbctwow|BBC Two|BBCTwoWales|main|i:bbctwo|w
bbctwon|BBC Two|BBCTwoNorthernIreland|main|i:bbctwo|n
itv1|ITV1|ITV1London|main|x:itv|e
stv|STV|STVCentral|main|s|s
itv1w|ITV1|ITV1Wales|main|x:itv|w
utv|UTV|UTV|main|x:itv|n
channel4|Channel 4|Channel4London|main|4:C4
channel5|Channel 5|5|main|5
s4c|S4C|S4C|main|c|w
bbcscotland|BBC Scotland|BBCScotland|main|i:bbcscotland|s
itv2|ITV2|ITV2|ent|x:itv2
bbcthree|BBC Three|BBCThreeHD|ent|i:bbcthree
bbcfour|BBC Four|BBCFourHD|fact|i:bbcfour
itv3|ITV3|ITV3|film|x:itv3
skymix|Sky Mix|SkyMix|ent
quest|Quest|QuestHD|fact
e4|E4|E4|ent|4:E4
film4|Film4|Film4|film|4:F4
more4|More4|More4|fact|4:M4
itv4|ITV4|ITV4|ent|x:itv4
udave|U&Dave|UAndDave|ent|u
udrama|U&Drama|UAndDrama|film|u
really|Really|Really|fact
5usa|5USA|5USA|film|5
uw|U&W|UAndW|ent|u
uyesterday|U&Yesterday|UAndYesterday|fact|u
5star|5Star|5Star|ent|5
5action|5Action|5Action|film|5
4seven|4seven|4seven|ent|4:4S
e4extra|E4 Extra|E4Extra|ent|4
skyarts|Sky Arts|SkyArts|fact
bbcalba|BBC Alba|BBCAlba|main|i:bbcalba|s
itvquiz|ITV Quiz|ITVQuiz|ent|x
dmax|DMAX|DMAX|fact
questred|Quest Red|QuestRed|fact
tlc|TLC|TLC|fact
foodnetwork|Food Network|FoodNetwork|fact
blaze|Blaze|Blaze|fact
challenge|Challenge|Challenge|ent
talkingpictures|Talking Pictures TV|TalkingPicturesTV|film|t
greatmovies|GREAT! movies|GreatMovies|film
greatchristmas|GREAT! christmas|GreatChristmas|film
greattv|GREAT! tv|GreatTV|ent
greataction|GREAT! action|GreatAction|film
greatmystery|GREAT! mystery|GreatMystery|film
legend|Legend|Legend|film
legendxtra|Legend Xtra|LegendXtra|film
truecrime|True Crime|TrueCrime|film
truecrimextra|True Crime Xtra|TrueCrimeXtra|film
movies24|Movies24|Movies24|film
wedotv|wedotv movies|WeDoTVMovies|film
5drama|5Drama|5Drama|film|5
rewind|Rewind TV|RewindTV|ent
ueden|U&Eden|UAndEden|fact|u
pbs|PBS America|PBSAmerica|fact
together|Together TV|TogetherTV|fact
travelxp|Travelxp|Travelxp|fact
londontv|London TV|LondonTV|ent||e
thats|That’s TV|ThatsTV|ent
thats2|That’s TV 2|ThatsTV2|ent
courttv|Court TV|CourtTV|fact
redbutton|BBC Red Button|BBCRedButton1|ent
cbbc|CBBC|CBBC|kids|i:cbbc
cbeebies|CBeebies|CBeebies|kids|i:cbeebies
thats60s|That’s 60s|Thats60s|music
thats70s|That’s 70s|Thats70s|music
thats20th|That’s 20th Century|Thats20thCentury|music
now70s|NOW 70s|Now70s|music
now80s|NOW 80s|Now80s|music
now90s|NOW 90s & 00s|Now90s|music
nowrock|NOW Rock|NowRock|music
clubland|Clubland TV|ClublandTV|music
gigs|GIGS|GIGS|music
arirang|Arirang TV|ArirangTV|music
bbcnews|BBC News|BBCNews|news|i:bbcnews
skynews|Sky News|SkyNews|news|n
gbnews|GB News|GBNews|news|g
parliament|BBC Parliament|BBCParliament|news|i:bbcparliament
aljazeera|Al Jazeera|AlJazeeraEnglish|news|a
cnn|CNN|CNNInternational|news
bloomberg|Bloomberg|BloombergTVEurope|news
cnbc|CNBC|CNBCEurope|news
euronews|Euronews|EuronewsEnglish|news|e
france24|France 24|France24English|news|f
trtworld|TRT World|TRTWorld|news|r
nhkworld|NHK World|NHKWorldJapan|news|k
cna|CNA|CNAInternational|news
ndtv|NDTV World|NDTVWorld|news
arise|Arise News|AriseNews|news
dmnews|DM News|DMNewsEnglish|news
newsmax|Newsmax|NewsmaxTV|news
channels24|Channels 24|Channels24|news
tvcnews|TVC News|TVCNews|news
tbn|TBN UK|TBN|more
qvc|QVC|QVC|shop
qvc2|QVC 2|QVC2|shop
qvcbeauty|QVC Beauty|QVCBeauty|shop
qvcextra|QVC Extra|QVCExtra|shop
qvcstyle|QVC Style|QVCStyle|shop
idealworld|Ideal World|IdealWorld|shop
tjc|TJC|TJC|shop
gemporia|Gemporia|GemsTV|shop
jewellerymaker|Jewellery Maker|JewelleryMaker|shop
hobbymaker|Hobby Maker|HobbyMaker|shop
highstreet1|High Street TV 1|HighStreetTV1|shop
highstreet2|High Street TV 2|HighStreetTV2|shop
bestdirect|Best Direct|BestDirect|shop
tvwarehouse|TV Warehouse|TVWarehouse|shop
musthave|Must Have Ideas|MustHaveIdeas|shop
shopunlimited|Shop Unlimited|ShopUnlimited|shop`.split('\n').map((l) => { const [k, n, id, g, w = '', at = ''] = l.split('|'); return { k, n, id, g, w, at }; });
const LIVE = { i: ['BBC iPlayer', (s) => `https://www.bbc.co.uk/iplayer/live/${s}`], x: ['ITVX', (s) => s ? `https://www.itv.com/watch?channel=${s}` : 'https://www.itv.com/'], 4: ['Channel 4', (s) => `https://www.channel4.com/now${s ? `/${s}` : ''}`],
  5: ['5', () => 'https://www.channel5.com/'], u: ['U', () => 'https://u.co.uk/'], s: ['STV Player', () => 'https://player.stv.tv/live/stv'], c: ['S4C Clic', () => 'https://www.s4c.cymru/clic/'], t: ['TPTV Encore', () => 'https://www.tptvencore.co.uk/'],
  n: ['Sky News', () => 'https://news.sky.com/watch-live'], g: ['GB News', () => 'https://www.gbnews.com/watch/live'], a: ['Al Jazeera', () => 'https://www.aljazeera.com/live'], e: ['Euronews', () => 'https://www.euronews.com/live'],
  f: ['France 24', () => 'https://www.france24.com/en/live'], r: ['TRT World', () => 'https://www.trtworld.com/live'], k: ['NHK World', () => 'https://www3.nhk.or.jp/nhkworld/en/live/'] };
const live = (w) => { if (!w) return undefined; const [a, b] = w.split(':'), l = LIVE[a]; return [l[0], l[1](b)]; };
// left out: radio, the other nations' and regions' versions of a channel, the hour-later and HD copies, and Irish channels
const SKIP = /Radio|FM$|^(BBCR\d|BBCRA|BBCRS|BBCRU|BBCRW|BBCWorldService|BBCOne|BBCTwo|ITV1|STV|Channel4|Capital|Heart|LBC|PlanetRock|TalkSport|RNIB|UAndDavejavu)|Plus1?|(E4|More4|Film4)HD$|\.ie$/;

const one = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#0?39;/g, '’').replace(/&amp;/g, '&');
const text = (s) => one(one(s || '')).replace(/\s+/g, ' ').replace(/(\w)'(\w)/g, '$1’$2').trim();   // twice: some of it arrives encoded twice
const mins = (s) => { const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)\d\d\s*([+-])(\d\d)(\d\d)$/.exec(s); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) / 6e4 - (m[6] === '+' ? 1 : -1) * (m[7] * 60 + +m[8]) : NaN; };
export const fold = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the /, '');

const NOT = /^(FYI Daily|Entertainment News on 5|5 News Update|.*programmes start|Close(down)?|Off Air|No Programme|To Be Announced|Good News on GREAT|No Schedule Information|This Week Back Then)\b/i;
// one programme, tidied: a title cut short with dots goes on in its description; "New:", "FILM:" and "6/8." are taken off
function tidy(t, d) {
  const film = /^FILM:/i.test(t), yr = / \(((?:19|20)\d\d)\)$/.exec(t); if (yr) t = t.slice(0, yr.index); t = t.replace(/^\*\*[^*]*\*\*\s*/, '').replace(/^(New|FILM|Live):\s*/i, '').replace(/^(New|Live):\s*/i, '');
  if (/\.\.$/.test(t)) { const m = /^\.\.\.\s*([^:.?!(]{2,70}[?!]?)[:.\s]\s*/.exec(d); t = t.replace(/[:\s]*\.+$/, ''); if (m) { t += ` ${m[1].trim()}`; d = d.slice(m[0].length); } else d = d.replace(/^\.\.\.\s*/, ''); }
  d = d.replace(/^(\d+\/\d+\.\s*)?((Brand )?New(?: series)?[.:]\s*)?(\d+\/\d+\.\s*)?/i, '').trim();
  return { t: t.replace(/ - /g, ' – ').replace(/\.$/, '').trim(), y: yr ? +yr[1] : undefined, d: d.length > 340 ? `${d.slice(0, 330).replace(/\s+\S*$/, '')}…` : d, film };
}
const YEAR = /^\((19[2-9]\d|20[0-3]\d)\)|(?<!\b(?:in|to|since|until|january|february|march|april|may|june|july|august|september|october|november|december) )\b(19[2-9]\d|20[0-3]\d)(?=[.,)]|$| (?:film|movie|drama|comedy|thriller|western|romance|adventure|musical|horror))/i;   // not a year in the story ("In 1925, a country house…")
const FILMY = /\b(films?|movies?|western|thriller|starring|stars?|biopic|rom-?com|romcom|sci-fi|musical|remake|sequel)\b/i;
const SPORT = /\b(match of the day|football|premier league|fa cup|carabao|champions league|europa|efl|wsl|women.s super league|cricket|the ashes|test match|rugby|six nations|super league|snooker|darts|tennis|wimbledon|golf|ryder cup|boxing|fight night|ufc|wwe|wrestling|nfl|nba|cycling|tour de france|athletics|swimming championships|racing|formula 1|f1|grand prix|motogp|btcc|touring cars|rally|speedway|gymnastics|figure skating|ice hockey|ski sunday|bowls|horse of the year|olympics?|paralympics?|commonwealth games|world cup|euros?|sport(s|scene)?|marathon|triathlon|rowing|badminton|netball|hockey|boat race|show ?jumping)\b/i;
const NOSPORT = /\b(film|drama|comedy|sitcom|movie|sports day|bargain|antiques|quiz|murder|detective|top gear|cars?|garage|engineer|auction|racing pigeons)\b/i;

const PAGES = ['index', 'films', 'sport', 'kids', 'find', 'onair', 'match'];   // files that aren't a channel's
export function build(xml, now = Date.now()) {
  const at = Math.floor(now / 6e4), names = new Map(), raw = new Map();
  for (const [, id, b] of xml.matchAll(/<channel id="([^"]+)">([\s\S]*?)<\/channel>/g)) names.set(id, text(/<display-name[^>]*>([\s\S]*?)<\/display-name>/.exec(b)?.[1]));
  for (const [, id, a, z, b] of xml.matchAll(/<programme channel="([^"]+)" start="([^"]+)" stop="([^"]+)"[^>]*>([\s\S]*?)<\/programme>/g)) {
    const s = mins(a), e = mins(z); if (!(e > s) || e < at - 180 || s > at + 8 * 1440) continue;
    const tag = (t) => text(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`).exec(b)?.[1]), t0 = tag('title'); if (!t0) continue;
    const { film, ...x } = tidy(t0, tag('desc')); if (NOT.test(x.t) || NOT.test(t0.replace(/^\.+/, ''))) continue;
    const ep = /<episode-num system="onscreen">\s*(?:S(\d+))?\s*(?:E(\d+))?/i.exec(b), i = /pd-image\/([0-9a-f-]{36})\//.exec(b)?.[1];
    const p = { a: s, z: e, ...x, s: +ep?.[1] || undefined, e: +ep?.[2] || undefined, i };
    const y = /\[((?:19|20)\d\d)\]/.exec(p.d) || (!p.y && YEAR.exec(p.d)), long = e - s >= 65; if (y) p.y = +(y[1] || y[2]);   // (the BBC ends with [2022])
    if (film || (!p.s && !p.e && long && (x.y || /^\((19|20)\d\d\)|\[(19|20)\d\d\]/.test(p.d) || (p.y && FILMY.test(p.d)) || /\b(film|movie)\b/i.test(p.d.slice(0, 90))))) p.f = 1;
    else { delete p.y; if (!p.s && !p.e && e - s >= 75 && !SPORT.test(p.t)) p.q = 1; }   // it might be: match() asks TMDB
    if (!raw.has(id)) raw.set(id, []); raw.get(id).push(p);
  }
  // a channel whose number in the feed has changed is found by its name instead, so it keeps its place and its Watch link
  const bare = (id) => id.replace(/\.\w+$/, ''), there = new Set([...raw.keys()].map(bare)), said = (n) => fold(n).replace(/ (hd|sd|london)$/, ''), found = new Map();
  for (const c of LIST) if (!there.has(c.id) && LIST.filter((x) => said(x.n) === said(c.n)).findIndex((x) => x === c) === 0) { const id = [...names].find(([id, n]) => /\.uk$/.test(id) && raw.has(id) && said(n) === said(c.n) && !LIST.some((x) => x.id === bare(id)))?.[0]; if (id) { found.set(c.k, bare(id)); console.log(`::warning title=Tenner TV::${c.n} is now ${id} in the feed, found by its name`); } }
  const list = LIST.map((c) => found.has(c.k) ? { ...c, id: found.get(c.k) } : c), known = new Set(list.map((c) => c.id)), chans = [...list];
  const taken = new Set([...LIST.map((c) => c.k), ...PAGES, 'channels', 'reminders', 'search', 'settings', 'children']), keyOf = (b) => { let k = b.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16); while (taken.has(k)) k += 'tv'; taken.add(k); return k; };
  for (const [id, n] of names) { const b = id.replace(/\.\w+$/, ''); if (known.has(b) || SKIP.test(id) || SKIP.test(b) || !/\.uk$/.test(id)) continue; chans.push({ k: keyOf(b), n: n.replace(/ HD$/, ''), id: b, g: 'more', w: '', at: '' }); }
  const ids = new Map([...raw.keys()].sort((a, b) => /\.ie$/.test(b) - /\.ie$/.test(a)).map((id) => [id.replace(/\.\w+$/, ''), id]));   // the same name in both countries: the UK's
  return chans.map((c) => {
    const out = [];
    for (const p of (raw.get(ids.get(c.id)) || []).sort((a, b) => a.a - b.a || a.z - b.z)) {
      const l = out.at(-1);
      if (l && p.a < l.z) { if (p.a === l.a) continue; l.z = p.a; }                                        // listed twice, or running over the next
      if (l && l.t === p.t && l.d === p.d && l.s === p.s && l.e === p.e && p.a - l.z <= 15) { l.z = p.z; const y = !l.s && !l.e && l.z - l.a >= 65 && FILMY.test(l.d) && YEAR.exec(l.d); if (y) { l.f = 1; l.y = +(y[1] || y[2]); } else if (p.f || (l.f && l.y)) l.f = 1; else if (!l.f && !l.s && !l.e && l.z - l.a >= 75 && !SPORT.test(l.t)) l.q = 1; continue; }   // a film either side of the news
      // the regional news has a name of its own in every part of England
      if (c.k === 'bbcone') p.t = p.t.replace(/ including BBC London News$/, '').replace(/^BBC London News$/, 'BBC Regional News'); if (c.k === 'itv1') p.t = p.t.replace(/^ITV News London$/, 'ITV Regional News');
      out.push(p);
    }
    return { ...c, l: out.filter((p) => p.z > at - 60) };
  }).filter((c) => (raw.get(ids.get(c.id)) || []).length > 3 && c.l.some((p) => p.z > at));   // (counted before they're joined: some channels show one thing all day)
}

// ---------- TMDB: a film or show's own picture, title logo and page on Tenner ----------
const TMDB = (process.env.TMDB_TOKEN || process.env.TMDB_API_KEY || '').replace(/^Bearer\s+/i, '').replace(/[\s"']/g, ''), SHORT = /^[0-9a-f]{32}$/i.test(TMDB);   // either of TMDB's two keys, as in fetch-data.mjs
async function ask(path) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`https://api.themoviedb.org/3${path}${SHORT ? `&api_key=${TMDB}` : ''}`, { headers: { accept: 'application/json', ...(SHORT ? {} : { authorization: `Bearer ${TMDB}` }) }, signal: AbortSignal.timeout(15e3) }).catch(() => null);
    if (r?.ok) return r.json(); if (r?.status === 404) return null; if (r?.status === 401) break; await new Promise((n) => setTimeout(n, 1500 * (i + 1)));
  }
  throw new Error('TMDB is not answering');
}
const idOf = (p) => p.f || p.q ? `m|${fold(p.t)}|${p.y || ''}` : `t|${fold(p.t)}`;
// right or nothing. A film needs its year (within one) when the listing gives it. When it doesn't, it has to fit the time it's given, and one
// that only might be a film needs a name from its cast in the listing too, or to be well known. A show has to be British, or the only one of its name that anyone knows
// `name` is what was looked for: the whole title, or only what's before its colon (then "Prisoner" isn't "The Prisoner")
const ones = (s) => s.replace(/\bpart one$/, 'part 1').replace(/\bpart two$/, 'part 2');
export function pick(p, l, name = p.t) {
  const film = p.f || p.q, w = fold(name), part = name !== p.t, same = (l || []).filter((x) => [x.title, x.name, x.original_title, x.original_name].some((n) => ones(fold(n)) === ones(w)) && !(part && /^the /i.test(x.name) && !/^the /i.test(name))).sort((a, b) => b.vote_count - a.vote_count);
  if (film) { const y = (x) => Math.abs((x.release_date || '').slice(0, 4) - p.y); const near = same.filter((x) => y(x) <= 1).sort((a, b) => y(a) - y(b))[0]; return p.y ? near || same.filter((x) => x.vote_count >= 1000).slice(0, 3) : same.filter((x) => x.vote_count >= 20).slice(0, 4); }
  const gb = same.filter((x) => x.origin_country?.includes('GB')), big = same.filter((x) => x.vote_count >= 60);
  if (gb[1]?.vote_count >= gb[0]?.vote_count / 3) return null;   // two British shows of one name, and no telling which
  return p.s > 4 && big.length === 1 && gb[0]?.vote_count < 20 ? big[0] : gb[0] || (big.length === 1 ? big[0] : !part && p.t.includes(': ') && same.length === 1 ? same[0] : null);   // (a spin-off's whole name, and only one has it. A long run, and a British show hardly anyone's heard of: the well-known one)
}
export function fits(p, d) {
  const slot = p.z - p.a, rt = d?.runtime || 0; if (!rt || rt < slot * .6) return 0;
  const said = [...(d.credits?.cast || []).slice(0, 12), ...(d.credits?.crew || []).filter((x) => x.job === 'Director')].filter((x) => p.d.includes(x.name)).length;
  if (rt > slot + (said ? 6 : 0) || (p.y && !said)) return 0;   // (the listing's year is wrong now and then: then somebody in it has to be named)
  return said ? 3 + said : /\b[Ss]tarring [A-Z]/.test(p.d) ? 0 : p.f || d.vote_count >= 300 ? 1 + rt / slot : 0;
}
// names TMDB only knows as something else: never these
const WRONG = { 'harry potter wizards of baking': 224377, 'paranormal caught on camera': 106590, mammals: 212512, 'lost world': 896, 'titanic a dead reckoning': 39016, clangers: 265, teletubbies: 1682 };
const MATCH = 6;   // raise it when pick() or fits() changes, so everything is asked about again
async function match(chans, now) {
  const file = `${OUT}match.json`, had = await readFile(file, 'utf8').then(JSON.parse).catch(() => ({})), want = new Map(), keep = {};
  for (const c of chans) if (!['shop', 'news', 'music'].includes(c.g)) for (const p of c.l) if (!want.has(idOf(p))) want.set(idOf(p), p);
  const todo = []; for (const [k, p] of want) if (had[k]?.v === MATCH && now - had[k].at < (30 + (k.length % 7)) * 864e5) keep[k] = had[k]; else todo.push([k, p]);
  if (TMDB) {
    const first = (p) => p.f ? 2 : p.q ? 1 : 0; todo.sort((a, b) => first(b[1]) - first(a[1])); let left = 1600, bad = 0;   // films first; the rest wait for the next hour
    const work = async () => {
      while (todo.length && left-- > 0 && bad < 5) {
        const [k, p] = todo.shift();
        try {
          const film = p.f || p.q, head = p.t.split(': ')[0], look = async (n) => pick(p, (await ask(`/search/${film ? 'movie' : 'tv'}?query=${encodeURIComponent(n)}&include_adult=false&language=en-GB`))?.results?.filter((r) => WRONG[fold(p.t)] !== r.id), n);
          let x = await look(p.t); if (!x && !film && head !== p.t) x = await look(head);
          if (film && !x?.id && !x?.length && / Part (One|Two)$/.test(p.t)) { const n = p.t.replace(/One$/, '1').replace(/Two$/, '2'); x = await look(n); if (!x?.id && !x?.length) x = await look(p.t.replace(/:? Part One$/, '')); }
          const more = (y) => ask(`/${film ? 'movie' : 'tv'}/${y.id}?append_to_response=images,${film ? 'release_dates,credits' : 'content_ratings'}&include_image_language=en,null`); let d = null;
          if (Array.isArray(x)) { let top = 0; for (const y of x) { const e = await more(y), n = fits(p, e); if (n > top) { top = n; d = e; } } x = d; } else if (x) d = await more(x);
          if (!x || !d) { keep[k] = { v: MATCH, at: now }; continue; }
          const g = (d.genres || []).map((y) => y.id);
          const cert = film ? d?.release_dates?.results?.find((y) => y.iso_3166_1 === 'GB')?.release_dates?.map((y) => y.certification).find(Boolean) : d?.content_ratings?.results?.find((y) => y.iso_3166_1 === 'GB')?.rating;
          const clean = (d?.images?.backdrops || []).filter((y) => !y.iso_639_1).sort((a, b) => b.vote_average - a.vote_average)[0], logo = (d?.images?.logos || []).filter((y) => y.iso_639_1 === 'en' && /\.png$/.test(y.file_path)).sort((a, b) => b.vote_average - a.vote_average)[0];
          keep[k] = { v: MATCH, at: now, k: (film ? 'm' : 't') + x.id, bd: clean?.file_path || x.backdrop_path || undefined, lg: logo?.file_path, r: x.vote_count >= 20 ? Math.round(x.vote_average * 10) / 10 : undefined, c: cert || undefined, y: film ? +(x.release_date || '').slice(0, 4) || undefined : undefined, kid: g.some((y) => y === 10751 || y === 10762) || undefined };
        } catch { bad++; if (had[k]) keep[k] = had[k]; }
      }
    };
    await Promise.all(Array.from({ length: 12 }, work));
  }
  for (const [k] of todo) if (had[k]) keep[k] = had[k];
  await writeFile(file, JSON.stringify(keep)); return keep;
}

// each channel's own live player. A page that's gone (404 or 410) falls back to the service's front page, so Watch always opens something
async function watch(chans) {
  const all = new Map(chans.filter((c) => c.w).map((c) => [c.k, live(c.w)])), dead = new Set();
  await Promise.all([...new Set([...all.values()].map((l) => l[1]))].map(async (u) => { const r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(12e3), headers: { 'user-agent': 'Mozilla/5.0 (compatible; TennerTV)' } }).catch(() => null); if (r) r.body?.cancel(); if (r?.status === 404 || r?.status === 410) dead.add(u); }));
  if (dead.size) console.log(`::warning title=Watch links::${[...dead].join(' ')} ${dead.size === 1 ? 'has' : 'have'} gone, so Watch opens the front page`);
  for (const l of all.values()) if (dead.has(l[1])) l[1] = `${new URL(l[1]).origin}/`;
  return all;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const now = Date.now(), at = Math.floor(now / 6e4); await mkdir(OUT, { recursive: true });
  let xml; for (let i = 1; !xml; i++) try { const r = await fetch(FEED, { signal: AbortSignal.timeout(9e4) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); xml = await r.text(); if (!xml.trim()) throw new Error('an empty answer'); } catch (e) { if (i === 3) throw e; await new Promise((n) => setTimeout(n, 5e3 * i)); }
  const chans = build(xml, now), ends = Math.max(...chans.filter((c) => c.g === 'main').map((c) => c.l.at(-1).z));
  if (chans.length < 50 || ends - at < 2 * 1440) throw new Error(`The feed looks wrong: ${chans.length} channels, ${Math.round((ends - at) / 1440)} days`);
  // cut short, or a main channel missing: the last good listings stay up, for a day at most in case it's really gone
  const was = await readFile(`${OUT}index.json`, 'utf8').then(JSON.parse).catch(() => null);
  if (was && now - Date.parse(was.generatedAt) < 864e5) { const lost = was.ch.filter((c) => c.g === 'main' && !chans.some((x) => x.k === c.k)); if (!/<\/tv>\s*$/.test(xml) || chans.length < was.ch.length * .85 || lost.length) throw new Error(`The feed is short: ${chans.length} channels of ${was.ch.length}${lost.length ? `, without ${lost.map((c) => c.n).join(', ')}` : ''}`); }
  const m = await match(chans, now), write = (n, d) => writeFile(`${OUT}${n}.json`, JSON.stringify(d)), logos = new Set((await readdir(`${SITE}ch`)).map((f) => f.replace('.webp', '')));
  const films = [], sport = [], kids = [], find = new Map(), onair = new Map();
  for (const c of chans) {
    for (const p of c.l) {
      const x = m[idOf(p)]; if (x?.k) { p.k = x.k; p.b = x.bd; p.lg = x.lg; p.r = x.r; p.c = x.c; if (p.f || p.q) { p.f = 1; if (x.y) p.y = x.y; } }
      delete p.q; if (c.g === 'music' && !p.k) delete p.f;   // a programme of film music isn't a film
      if (p.z <= at) continue;
      const row = { h: c.k, ...p, d: p.d.length > 150 ? `${p.d.slice(0, 145).replace(/\s+\S*$/, '')}…` : p.d };
      if (p.f) films.push(row);
      if (!p.f && !['kids', 'shop', 'music', 'news', 'more'].includes(c.g) && SPORT.test(p.t) && !NOSPORT.test(p.t)) sport.push(row);
      if (c.g === 'kids' || (p.f && x?.kid && /^(U|PG)$/.test(x.c || ''))) kids.push(row);
      const id = `${p.f ? 'f' : 's'}|${(p.f && p.k) || fold(p.t)}`; if (!find.has(id)) find.set(id, [p.t, p.f ? 1 : 0, [], (p.f && p.k) || undefined]);   // (two films of one name are two films)
      find.get(id)[2].push([c.k, p.a, p.z]);
      const n = fold(p.t); if (c.at && !c.at.includes('e')) continue; if (!onair.has(n)) onair.set(n, []); onair.get(n).push([c.n, p.a * 6e4, p.f ? 1 : 0, p.z - p.a, (p.f && p.k) || undefined]);
    }
    await write(c.k, c.l);
  }
  const soon = (a, b) => a.a - b.a; films.sort(soon); sport.sort(soon); kids.sort(soon);
  await write('films', films); await write('sport', sport); await write('kids', kids);
  await write('find', [...find.values()].map(([t, f, l, k]) => [t, f, l.sort((a, b) => a[1] - b[1]), k]));
  await write('onair', { generatedAt: new Date(now).toISOString(), titles: Object.fromEntries([...onair].map(([k, l]) => [k, l.sort((a, b) => a[1] - b[1]).slice(0, 3)])) });
  const links = await watch(chans);
  await write('index', { generatedAt: new Date(now).toISOString(), groups: GROUPS, ch: chans.map((c) => ({ k: c.k, n: c.n, g: c.g, at: c.at || undefined, lg: logos.has(c.k.replace(/^(bbcone|bbctwo|itv1)[snw]$/, '$1')) ? c.k.replace(/^(bbcone|bbctwo|itv1)[snw]$/, '$1') : undefined, w: links.get(c.k), on: c.l.filter((p) => p.z > at && p.a < at + 720).map((p) => [p.a, p.z, p.t]) })) });
  const has = new Set([...chans.map((c) => c.k), ...PAGES]);
  for (const f of await readdir(OUT)) if (!has.has(f.replace('.json', ''))) await rm(`${OUT}${f}`);   // a channel that's gone
  console.log(`Tenner TV: ${chans.length} channels, ${chans.reduce((n, c) => n + c.l.length, 0)} programmes, ${films.length} films, ${sport.length} sport, ${kids.length} for children; ${Object.values(m).filter((x) => x.k).length} of ${Object.keys(m).length} titles known to TMDB`);
}
