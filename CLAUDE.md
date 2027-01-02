# Tenner: how we build

Read this before changing anything. Every new page, feature and fix follows it.

## The design rule: Apple's aesthetic, always

Tenner should look and feel like software Apple would ship: calm, premium, fluid and native to Safari, iPhone and
Mac. When in doubt, ask "would this look at home in Apple TV, Apple Music or the App Store?" If not, it isn't done.

### The owner's references (start here)
- https://developer.apple.com/design/human-interface-guidelines
- https://developer.apple.com/design/resources/#macos-apps

**The three principles behind every decision:**
- **Clarity:** legible, precise and easy to understand. Text is readable at every size, icons are unmistakable,
  nothing is decoration for its own sake.
- **Deference:** the interface steps back so the content (the shows and films) is the star. Minimise clutter;
  if a page feels busy, take something away rather than add.
- **Depth:** visual layers and realistic motion show hierarchy (glass above content, sheets above the page,
  things moving the way physical objects would).

**The areas to check a design against:**
- **Navigation:** familiar, standard patterns (sidebar on computers, tab bar / menu on phones); people always know
  where they are and how to get back.
- **User interaction:** comfortable touch targets (44pt minimum), natural gestures (swipe, drag, pull), clear feedback
  for every tap (a press state, a change, a toast), and haptics where the device offers them.
- **System capabilities:** keyboard shortcuts (/ and ⌘K for search, arrow keys), drag and drop where it makes sense,
  the share sheet, Add to Home Screen, works across iPhone, iPad and Mac.
- **Visual design:** layout, colour, typography, iconography and imagery that are beautiful *and* accessible.
- **Modality:** use sheets and popups only to focus on one task, never to interrupt; always easy to dismiss.
- **Loading states:** never a blank or jumpy page; placeholders (skeletons) and gentle transitions while things load.
- **Haptics and feedback:** reinforce actions consistently (a save gets a visible confirmation, a swipe a small buzz).
- **Augmented reality:** not used by Tenner.

### Apple's Human Interface Guidelines (the source)
- Human Interface Guidelines: https://developer.apple.com/design/human-interface-guidelines
- Adopting Liquid Glass: https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass
- Materials (glass, depth, layering): https://developer.apple.com/design/human-interface-guidelines/materials
- Layout: https://developer.apple.com/design/human-interface-guidelines/layout
- Typography: https://developer.apple.com/design/human-interface-guidelines/typography
- Color: https://developer.apple.com/design/human-interface-guidelines/color
- Dark Mode: https://developer.apple.com/design/human-interface-guidelines/dark-mode
- Motion: https://developer.apple.com/design/human-interface-guidelines/motion
- Accessibility: https://developer.apple.com/design/human-interface-guidelines/accessibility
- Writing: https://developer.apple.com/design/human-interface-guidelines/writing
- Buttons: https://developer.apple.com/design/human-interface-guidelines/buttons
- Lists and tables: https://developer.apple.com/design/human-interface-guidelines/lists-and-tables
- Sheets: https://developer.apple.com/design/human-interface-guidelines/sheets
- Tab bars: https://developer.apple.com/design/human-interface-guidelines/tab-bars
- Sidebars: https://developer.apple.com/design/human-interface-guidelines/sidebars
- Search fields: https://developer.apple.com/design/human-interface-guidelines/search-fields
- Apple Design Resources: https://developer.apple.com/design/resources/

### What that means here (Apple's principles, applied to the web)
- **Content first; glass is the controls layer.** Navigation, bars, buttons and pills float above the content in glass.
  Use glass sparingly: only for the important functional elements, never stacked glass on glass.
- **Blend, never cut off.** Artwork and backgrounds melt into the page with soft masks and fades. No straight hard
  edges where an image or panel stops. Hero artwork runs the full width beside the sidebar. The one
  sharp edge is the sidebar's own hairline, as in Apple Music (the owner's choice). Scroll boxes fade at their edges.
- **Rounded and concentric.** Buttons, fields, menus' rows and title posters keep 8px (`--r`); everything else is curved (the owner's, 4.1). No square corners on cards, tiles or hovers, and no boxy hover states.
- **Fluid motion.** Spring easing, things that grow and glide rather than snap. Prefer native, off-main-thread motion
  (CSS transitions, View Transitions, scroll-driven animations). Only when Settings → Animations is on, and never when
  the device asks for Reduce Motion. Motion must never pull content away from an edge (e.g. a top image leaving a gap).
- **Generous, legible lists.** Room to breathe, hairline separators, title-style headings.
- **Respect the device's settings:** Reduce Motion, Reduce Transparency
  (`prefers-reduced-transparency`: glass becomes solid), larger text, keyboard and VoiceOver (labels on every icon).
- **Native first.** Use what Safari and iOS provide: `<select>` menus, `<dialog>` for sheets and alerts, the iOS switch
  (`<input type="checkbox" switch>` with a drawn fallback), the share sheet (`navigator.share`), passkeys, web push,
  `position: sticky`, `backdrop-filter`, scroll snap. Don't rebuild what the platform already does well.

### Tenner's house style (3.0, the owner's approved redesign: native macOS and Apple TV app, tidy and unified)
- **Where things are:** `site/tenner.js` draws the whole main site (Home, New, Top 10, Tonight, Browse, Watchlist, Christmas,
  Settings, titles, people) from one state with one `draw()`; `store.js` keeps saved things and syncs the account (never
  change its localStorage names or shapes without `worker/src/auth.js`); `frame.js` has the icons, sidebar and tabs every
  page shares; `transfer.js` does backups, imports and moving device; `tenner.css` is the one stylesheet. The old site is
  on the branch `claude/site-2.125.0`, and the design it was built from on `claude/new-design`.
- **What things are called** (the owner's choices, from a review of the whole site; keep one name for each thing, everywhere):
  - Home's charts are always "The Top 10 Shows" and "The Top 10 Films". No flag and no icon. The grey line underneath (`whence()`) says
    where from and what's left out: "In the UK today", "On Netflix and NOW", "On 6 services" (screen readers hear them all), "On the free channels", ", crime only", ", rated U or PG". See All opens the same chart (`#top10/mine/shows` for several, `#top10/netflix/films` for one).
  - Just Landed, Coming Soon, Just Added, Leaving Soon, Also Popular Now, Pick for Me, What You've Watched, Alerts, Appearance. The menu runs Home, Top 10, New, Tonight, Browse, Watchlist.
  - Only say what's true: "Remind Me" shows only with alerts on (`reminds()`), "on Free to Watch" is never said (`onIt()`), and a chart with no Top 10 of the service's own says Tenner worked it out.
  - The joking names for the time of year ("The Lost Days Before New Year"), "Love History? Try These", Discover and Trailer Reel stay as they are. Tenner isn't that serious: change words only when they confuse or aren't true.
- **Changing services or a filter never moves the page** (the owner asked): `spot()` in `refilter()` keeps the row you're looking at where it is while its titles change, and a long list goes back to its own first line. If that row goes, the next one takes its place, so nobody is sent to the top. Rows out of sight on phones have a guessed height (`contain-intrinsic-size`): keep it true, or the page shifts. One whose heading may take two lines (`.tall`) isn't guessed.
- **Filters:** a genre belongs to the page it was picked on (`regenre()`: another page starts without one, Back brings it back). Clear Filters never touches the services: with only those in the way it's Show All Services (`wayOut()`). Family Mode is a switch at the foot of the sidebar on computers (`family()` in `frame.js`, on every page); phones have it in Settings, under Titles (the owner took it off Home's picture), and a button on every page of titles while it's on (`famOn()`).
- **Several services picked:** Home opens with one chart across them (`blend()`), in the UK's order (`ranks` in `trending.json`, from `rankUK`), never one service's chart after another: that put whichever icon came first on top.
  One service shows its own chart; all of them, the UK's. (The owner's words, 28 December 2026: Netflix seemed to get priority.)
- **Services at the top** (Home and New, the owner's rule; Top 10 is on its own): the real app icons (`svc/`), one or several at once, and every page reorganises around them.
- **The logo:** Aurora After Dark (the owner's choice, 28 December 2026): a white 10 on deep red, orange, purple and blue. `favicon.svg` is the drawing; the PNGs, `favicon.ico`, `og.jpg` and the one-colour `badge-96.png` are made from it. If it changes, raise the `?v=2` on them (pages, manifest, `fetch-data.mjs`), or browsers keep the old one.
- **The splash:** a big picture of a trending title that melts into the toolbar and page, with the title's own logo.
- **Quiet controls:** one corner on every button, 8px (`--r`), one blue for the main action, grey for the
  rest, no gradients, glows, frosted cards or decoration. Grouped boxes with hairlines, the way System Settings does it.
- **Tenner is dark only** (the owner's choice, 29 December 2026): the page is black (`#000`), every page and bar included; only the sidebar, boxes and buttons are tinted. There is no Day mode and no code for one: don't add light styles. (Printing is still black on white, and emails follow the reader's own mail app.)
- **Colours and sizes** are the tokens at the top of `tenner.css`; use those, never one-off values. Controls are 32px on
  computers, and 36px on phones with 44px to tap.
- **Chart numbers:** a frosted glass tab in the poster's top left corner, with no border (`.rk`), and plain numbers in lists
  (`.no`). Never animated.
- **The Christmas calendar** has painted doors that swing open, snow, lights and a countdown to the page going away. Doors people have opened are kept in `tenner-advent-YYYY`. Everything Christmas hangs on `XMAS()` in `site/frame.js`: it comes up on 1 December and goes at 23:59 on Boxing Day (UK), even on a page left open.
- **Tonight** has energy: a reel that spins and lands on a pick, and a deck of cards to throw. All of it stops when animations are off.
- **Layout:** spacing comes from one scale (2 4 6 8 12 16 20 24 32 40 48 64). `--m` is the page margin, `--g` the gap between
  posters and `--n` how many fit across: columns stretch, gaps don't, and rows and grids share the same edges. Things that belong
  together sit 8 to 16 apart, sections 32 to 40. From 761 to 1100px the sidebar is a slim rail. Touch screens get 40px controls.
- **Settings and My Account share one look on computers, a title page's** (4.2, the owner's "Option 4", 2 January 2027; `.glc` in tenner.css): a picture from a
  title you love melting into the page (`tnFrame.splash()`, `dearPic()` in tenner.js, `adored()` in account.js; the chart's first when you love none), the name
  with a row of real buttons (`.glh`), a strip of glass (`.fcs`: what you've watched on My Account, `facts()`; your services on Settings), then boxes wide and narrow (`.bento`).
  Everything but the picture is set in from both sides (about three quarters of the page, 1240px at most; the owner's, 2 January 2027). Real buttons, never text links, and no row stretched right across (he asked for both). Edit Profile opens the Profile box in place. Phones keep
  their own (`small` in account.js): the sheet, and boxes under the poster wall. Home's row of shows you're part-way through is headed Your Watchlist (his words).
- **Settings** is a page on computers (`V.settings`) and a sheet on phones (`sheetOf`, a `<dialog>` over the page you were on, with tabs). Both are made from `parts()`:
  add a setting there and it appears in both.
- **The account page** (`account.js`) matches it: `tnFrame.wall()` and `tnFrame.tally()` are shared, with the same `.you` and `.glance` cards.
- **One design language, and it is Apple's** (the owner's standing rule). Every page looks like part of the same app: check any change against Apple's Human Interface Guidelines and the shared parts already in `tenner.css` before adding a style, and never bring in another look. Use the installed design skills (`design:design-system`, `design:design-critique`, `design:accessibility-review`) to check work.
- **Switches between a few choices** (`seg()`: Shows or Films, Just Me or Family) are Unfold, the owner's pick of five: a row of separate buttons where only the one that's on shows its name, and the rest are their icons. Pick one and its name unfolds (`.sl`) as the last one's folds away, while one lit piece flows across between them (`unfold()` in `frame.js`: a group's `:after`, only there while it moves). They are 32px tall on computers and phones, 40 on touch tablets (`--sg`; `--sw` is the left menu's width), and buttons and menus in the same row match. **The switch glides first and the page follows** (`late1` in `tenner.js`, a third of a second; the owner found it mechanical, 2 January 2027): drawn together, the page's work left only two or three steps of the glide. A new choice needs its icon in `CHO`, and one that says what it is, since it's all you see until it's picked.
- **Lists of titles on the other pages** (About, Legal, Contact, Account) come from `tnFrame.charts()`, which keeps to U and PG in Family Mode. Never read `trending.json` straight.
- **Type and corners come from one scale:** `--t1` page title, `--t2` section title, `--t3` card title, weight 700; three corners: `--r`, 8px, for buttons, switches, fields, drop-downs and title posters; `--rc`, 10px, for cards, boxes and wide pictures; `--rp`, 12px, for panels, popups and the big pictures (the owner's, 1 January 2027: only slightly more than a button's); `--r1`, 4px, for a small picture in a list or a label. Every icon has an iPhone app icon's shape (22.5%): service logos, notices, the account panel's, Settings' tabs, profile pictures. The only circles are the buttons at the top of a panel: back, settings, next, and the X on every panel.
- **A phone's top bar measures itself** (`tnFrame.fit()`): whatever doesn't fit gives way in order (the logo's word, Christmas, Instagram, Back's word, the bell). Never hide a button there with a width rule.
- **Every button is one size** (`.btn`: 108 wide and 32 tall; 40 tall on touch tablets; 100 by 36 on phones, where an invisible margin keeps 44px to tap). Labels stay short enough to fit; the full wording goes in `aria-label`.
- **Rows in a box don't highlight on hover** (the owner asked for it out). Only the switch, tick or button inside responds.
- **What You've Watched** (`tally()`): what you've watched in numbers, favourite genres and services, for everyone, signed in or not. It
  lives on My Account on computers and in Settings' Account tab on phones. Not a page of its own.
- **Family Mode** (`locked`, `fits()`): on, only titles rated U or PG show, on every page, and one with no UK rating is hidden. A hidden title's own page says so. It's kept on the device (`tenner-lock`), needs no account, and is separate from Hide titles rated 18 in Settings. Any new list of titles must go through `allowed()` or `fits()`.
- **The notch** (iPhone Safari): a page can't stop with its picture behind the clock. That takes a page that scrolls as a whole and starts 64px down, and the owner's iPhone still came to rest below; holding it there by script or scroll-snap flickers and sticks. So on phones in a browser the picture at the top melts into black (`display-mode:browser` at the end of tenner.css). From the Home Screen it already runs behind the clock.
- **The top of a page with no picture is plain black** on phones: the owner tried the logo's colours, then a doodle wallpaper, and went back.
- **Sent to Sign In** (from the Watchlist, or saving a title, signed out): on phones a glass note over the picture names the page, and says "You’ll need to sign in to access it." (`nudge()` in account.js; the owner's idea). Computers say it under the heading.
- **Delete Account** (`tnFrame.part` in frame.js, `account.drop` in store.js), in Settings and on the Account page: a popup shows what you'd be giving up. No leads to the device's own question, then it's deleted and you're back on Home, which says so.
- **Sign In, sign-up and Settling In** (4.0; `settle.js`, `join.css`, both only on account.html; names start `jn`): a frosted card over a leaning wall of 48 well-known titles from browse.json. For a new, empty account the wall straightens into "Name three you love", then Shows, Films or Both (the owner's; Home opens on it: `kind` in the settings, and `tenner-kind` on the device once the switch has been used there), then services (both questions over the big pictures of what's trending, `scene()`; the owner's), then "Because You Love …" rows, a first taste of Home's Picked for You. `settled` in the settings means it's been done or skipped; anyone with something saved is never asked. Posters are always whole, 2:3. Headings are in the normal font, never Playfair (the owner); only the tray's 1, 2, 3 are.
- **Watchlist, signed out,** goes to `account.html?in&to=watchlist`, and signing in ends on the Watchlist, by an emailed link too.
- **Signing in** starts from every page: `tnFrame.me()` is Sign In at the top right beside the bell, then a person icon like the bell (the owner's: your own picture is inside). It opens a panel (`.me-p`, in `frame.js`) that grows out of it as the notifications do: a card made of your Watchlist's posters, then My Account, Calendar, Collections, Watchlist (Rated is its third list, `s.wl === 'rated'`) and Sign Out. Every Sign Out (`data-out`) asks "Sign Out of Tenner?" first. The left menu is only Home, Top 10, New, Tonight and Browse, with Settings, About, Instagram and Family Mode at its foot: nothing in one is in the other (the owner's). On phones Instagram is an icon left of Search (`insta` in `frame.js`), which makes way for the page's name as it scrolls, and isn't there on the narrowest phones when a filter is. Turning Family Mode off asks a grown-up's sum first (`tnFrame.grown()`).
- **One glass** (the owner's: "All elements and panels use the same effect as the static menu"): everything that floats uses `--glass`, the left menu's grey at 70%, over `blur(49px) saturate(2.4) brightness(.8)` (1.45 under a dialog, which dims what's behind it). Never another recipe. The strip along the top only shows once the page has moved.
- **Charts are always ten** everywhere, whatever's hidden. Finishing a series' last episode marks it watched. The Calendar includes your series' next episodes. Set-up's picks are kept in `tenner-part` until it's finished. `NAMES` in `frame.js` gives a title its usual British name. `--me` and `--bl` are the room the picture and the bell take up, so whatever shares the top right is moved along by them.
- **Calendar** and **Collections** are in the panel under your picture, not the left menu (the owner's, 4.1). The **Watchlist** is in both, as visitors couldn't find it in the panel alone. Signed out, Calendar is reached from New and Collections from Browse's heading. The Calendar has every episode still to come of the shows you follow (`epsLater()`, from `/season/`; ones landing together share a line), each with its own Add to Calendar (`epCal`).
- **Language** on Browse comes from the full catalogue: `lk` is the 35 commonest languages' codes and `o` a letter a title (0 for the rest). The filter isn't there if the file hasn't them.
- **Free first**: where to watch, and the Watch button, put the free channels before the paid services unless you've chosen services without them (`everyOn()`).
- **Sport** is a genre of Tenner's own (`sporty()`): TMDB has none, so it's the sport collection's titles less the cartoons, and documentaries named after a sport.
- **Panels** (4.1): a notice's picture is one size, 44px, with the service's icon in its corner; what's in a panel arrives on a spring (`tnFrame.flow()`), not at all with Reduce Motion. Nothing in the bell's or your picture's panel is boxed (the owner's word): rows on the glass with hairlines, plain words for buttons. **On phones both are sheets from the bottom, the same as Settings** (the owner's): dragged shut by the top, an X, a tap beside (`tnFrame.sheet()`). Everything in them starts or ends on a 16px margin.
- **Signed out,** only Appearance and Titles show in Settings, and the rest is hidden, not locked (the owner's choice), and the services along the top of Home still work. The Watchlist and everything else in Settings need an account: `saved` in `store.js` is empty while signed out, and saving a title or opening a move link goes through `signIn()` in `tenner.js`, which does it once you're back. Every way of being signed out goes through `forget()` in `store.js`, which also clears the Watchlist and the rest from the device (the account keeps them) and turns its alerts off; `leave()` is Sign Out, and sends anything unsaved first.
- **The note card** (`card()` in `frame.js`) is centred, with one icon, a title and a line, an X with a five-second ring. It says your account has been deleted, and nothing when you sign in or out (the owner took those off in 4.0). Use it for anything else that needs a notice; `tnFrame.wait()` is the same card without the X while something is switched on (the Watchlist link: three seconds, then the switch shows on).
- **On the account page** "Synced on every device" shows the devices you're signed in on and when each was last used (`devices()`, `.tip`): on hover, Tab or a tap.
- **About** (`about.html`, `about.js`, its own block in `tenner.css`) is the one page with its own bigger display type. It counts down, its numbers white over big titles' pictures from today's charts (`behind()`; the owner's choice, 1 January 2027), and every number is a fact about the app, so change it there when the app changes: how many titles (`data/count.json`, rounded down to a thousand), 10 shows, 9 am alerts, 8 titles in Home's splash, 7 days a week (and nine places to watch), 6 pages, 5 kinds of import, 4 free players, 3 choices of who's watching, 2 hours to spare, 1 hour between checks, and nothing to pay.
  Its animations play once, the first time you reach each box (`.play`), and only ever move, turn or fade things that are already drawn: no live blur, and no animated mask or gradient (they made it lag).
  The big 1 at the top is the UK's No. 1 show, from `trending.json` (`aboutPics()` in `frame.js`), in TMDB's own crop round the star (`w600_and_h900_face`).
- **The notch** (`notch()` in tenner.js, `.notch` in tenner.css; computers only, the owner's design): Top 10 has an iPhone's notch in place of the strip along the top, which every other page has, frosted, always there and always in the middle of the page beside the sidebar, with the page moving behind it. It holds the service, Shows or Films, and the day, Hide Watched, Pick for Me and Share where they fit (`roomy`). Home keeps its strip, with the services. Search comes down on the same centre line.
- **Every page's headline glides into the strip** (`.tt`, `tuck()` in tenner.js; `glider()` lists the pages): Browse and its genres (on computers), Tonight, Watchlist, Collections and each collection, and Top 10 (on computers only the words Top 10 go up, on glass beside the notch), and the Calendar's month on phones. It shrinks from its place on the page into the strip's left side as you scroll, and back. On phones it sits beside the logo, which has no word once you're signed in, on any page,, or Back's on a collection. Names on two lines fade up instead, and the longest end in …. Placed by hand at every scroll, never with ScrollTimeline (Safari loses its place). Then each section heading (`.hd h2`: Popular, Award Winners…) takes its place as it reaches the strip (`headsAt()`, `.tt.se`), and gives it back on the way up. Home and New have the service logos there, which come first: never fit a headline in beside them (the owner's word).
- **Browse** (the owner's "Option 2, nice and simple", 1 January 2027): the heading with how many titles, one line with the search box and every filter (`.fb`: Genre, Length, Decade, Age, Score, and the order), then straight to the posters. Each filter wears its own name until it's set. The promo, when there is one, is above the line. Phones have no box (the header's magnifying glass searches) and the filters slide sideways, Shows and Films first. What's chosen is kept in the history, so Back brings it all back (`choices()`, `setPicked()`). No genre pictures, Pick for Me or list view here.
- **One set of page icons** (`TI` in frame.js, the owner's choice): the left menu, the badges and the phone's bar all use it, solid for the page you're on. **The phone's bar is icons with their words under them** (the words came back on 1 January 2027: visitors asked): a floating capsule of frosted glass, outlines in grey, with the page you're on solid white in a lit pill that glides between them. House and bookmark with a play button, podium, calendar with a sparkle, moon on a TV, tiles with one turned (the owner's pick from five designers' sets). Names stay in the page for VoiceOver. No words in it.
- **Frosted glass** is one recipe (the end of `tenner.css`): the strip along the top, the phone's tabs (70% filled, so their labels read over any picture), search, and everything that opens over a page (sheets, popups, notices,
  menus, Peek). Add a new popup to that rule, never a glass of its own. Inside one, hide what scrolls under a bar with a mask, since glass on glass doesn't blur.
- **Every search box** says "Search for a" cast member, series, film in turn (`tnFrame.hint`; the owner's words): the menu's, the search area's and Browse's. The slim menu just says Search.
- **Browse's own search box** is a real box (`data-i=q`): what it finds goes on Browse under it, at `#q=`. The promoted title's banner is above the box (the owner's choice), and shrinks during a search; its X puts it away on that device until the next promotion.
- **Search** (`site/search.js`, on every page): a frosted panel that pours down from the top edge. Every other search box and button is only a way in to it
  (`data-find`, with any words to start with), as are `/`, Command K and `#search`; nobody types in the menu itself. The main site gives it its own titles and rules
  (`tnFind.source` in `tenner.js`), so Family Mode, hidden titles and dates match; About, Contact, Account, Legal and shared lists read the same data files. Before typing:
  Short names people type (lotr, gbbo, corrie) are in `AKA` in `search.js`, used by both searches.
  Trending, Just Landed, Leaving Soon, and Watchlist signed in; then All, Shows, Films, People, Collections. Return opens `#q=`, the full page. Back from something it found brings the panel back as it was left (`again()`). The glass is one
  `clip-path` drawn from three springs (`pour()`): only the outline moves, nothing inside is laid out again. With animations off it just appears.
  It's kept light: one blur (the glass), the page behind pauses while it's open (`.finding`), the full catalogue is fetched only once you type, and at most 24 posters are drawn.
- **Browse on phones** (the owner's): its name with how many beneath, Collections on the right on the same line as the name, and the filters all stay put (`.browsing`, sticky), and only the titles scroll, melting into the black under the filters. In a window under 501px tall it all scrolls.
- **Phones:** **the bar at the top is one size on every page, always** (the owner's): the logo, Filter, Search, Settings, the bell and you, 48px under the clock. On Home, New, Top 10 and Calendar the services sit beneath it and scroll away with the page (`--up`, `--seen`; `--hd` is both rows).
  It's clear over a splash and turns to glass as the page moves (`.down`). Six tabs.
  Shows or Films, the genre and Browse's sort and score are in the Filter sheet (`filt`, a `layer()`; `s.filt`), which has no address: Back closes it.
  The button is blue while something's filtered. Never bring back a third row of controls: the owner found it looked like a template.
  Posters in rows are 142 wide, Just Landed is wide pictures (`landed()`), and a locked Watchlist has posters drifting behind it (on computers too).
- **Home's splash on computers:** the picture is whole on the right and fills the top right corner, and melts away to the left and bottom (two masks on `.art`; the bar above is clear until the page scrolls, `.down`). The sidebar's design is fixed (the owner's own spec, 29 December 2026: match it, don't redesign it): `--side` at 70% with `blur(42px) saturate(1.6)`, over the current splash (`--wash`, set by `tnFrame.wash`; `.glows.on:after`), 280px wide (he had it widened), 32px rows with 12px corners, the lit pill, the blue Sign In and a hairline. The menu itself never scrolls with the page; the colour behind follows Home's splash, and other pages keep the last one. Phones keep the picture full width.
- **The spotlight** (`PINS` in `tenner.js`): one title that opens Home's splash and New, has a row with its films on Home, and a wide picture on Tonight and Browse (`band()`), from `from` to
  `lead`; then it's just one of the splashes until `until`. In the All UK chart it goes ahead of the title above when they're all but level (`LEVEL` in `fetch-data.mjs`; the owner's "slight nudge", 29 December 2026): one place at most, never a service's own chart, and About and the Terms say so. It only shows with its own service chosen, or all of them (the owner's choice, 3.53.0), and where the filters allow it. `PINS` lists them in order and the next takes over by itself when one's `until` passes: Harry Potter (leads 25 to 31 December 2026, one of the splashes to 13 January 2027), then 3 Body Problem's Season 2 (leads 14 to 20 January, one of the splashes to 14 February). A new season has `season` and `out`; its day is read from the list of what's coming, so it's never promised without word.
- **Home's rows:** the Top 10s, Just Landed, Coming Soon, Leaving Soon, Trailer Reel, the time of year's row, then Also Popular Now (`proving()`: in several services' charts, climbing or new to one, and not already on the page). Then two rows by genre (`byGenre()`, names in `CALL`): "Dramas We Think You'll Love" and "Love Horror? Try These",
  from what you've loved, watched, started and saved (`tastes()`). Until Tenner knows enough, there's one, with a genre that changes each day. They leave out anything you've loved, seen, saved or skipped, and hide while a genre is chosen.
- **Title pages on computers** (`sides()`): Information goes on the right, on the left or underneath, the trailers on the left (eight, or four with Show All) or underneath, and a show's cast on the left or underneath, whichever leaves the two columns closest in length. In one column (up to 1100px) the order never changes. Boxes only stretch to line up (`.level`) when
  the gap is under 120px (220 where the shorter side has four rows of cast or five of Information, whose rows share it out), so a page with little on it never gets a huge empty box. Opening a season leaves the other boxes the size they were (`.held`). A film's cast can go underneath too, but only when it helps a lot. A title with no wide picture on TMDB shows its poster instead (`.alone`).
- **Contact**, reached from the end of About and from Settings, not the sidebar (`contact.html`, `contact.js`, `.mail`) is a sheet you write on, like a new email: From, Email and About (Question, Idea, Problem, Account; each changes what the message box asks for) with hairlines between them, then the message. The subject goes at the top of the message itself, so the accounts service needs no change for it. Unless someone is signed in with that address confirmed, the service emails it a link first (`/contact/confirm`; the message waits in `notes` for a day at most) and the page shows Check Your Inbox; the link opens `contact.html#confirm=…`. A line that needs something is marked and focused, and the space left shows under 150 characters. Below it, the facts strip.
- **Keep the Privacy Policy true.** It says exactly what's kept, for how long, who sees it and why. A change to what Tenner stores, sends or shares, or a new outside company, changes `legal.html` (and its date) in the same release. Every section starts closed under a short plain summary (`.lead`); the ids `collect`, `services`, `device`, `rights`, `cookies`, `terms`, `copyright`, `takedown`, `credits` and `support` are linked to. Signing in or up links to both documents (`.agree`), and accounts are for people of 13 or over.
- **Privacy and Terms** (`legal.html`, `legal.js`, `.small-print`) matches Settings: the poster wall and round icon, then a card for each document, whose sections fold away
  (only the first starts open), with In Short and Need Help? beside them. On phones In Short comes first. Its text is in the page itself, so it reads without scripts. Links such as `#terms` and `#takedown` open
  the part they name: keep those ids. Sections have no numbers, so point to one by its name with a link. A list where every line starts in bold becomes rows (`.rows`).
- **Signing in** (`out()` in `account.js`, `.way-in` in the styles) is a full page with no sidebar or tabs: the picture behind it (`scene()`, above) melts into the form. Google's button is drawn by Google, so its look and its 40px height can't change;
  always call it as `window.google`, because the page has its own function called `google`.
- **Picked for You** (4.0; `forYou()`, `pickShelf()` in tenner.js, `.tp`, `.tpc`), signed in only: first under Home's big picture. Tonight's Pick is one title each evening (`tenner-tonight`; none comes back within a fortnight), then a row, each saying which of yours it's there for. It takes the place of For You and the Because You Love rows. **Less Like This** (`less`, a list of titles in the settings): the poster turns over and says so, with Undo, and stays put till you leave Home, so nothing moves under a finger. After that the title's gone and only one of its kind shows. Settings has Forget.
- **Your Rating** (4.0, the owner's): five stars under a title's buttons once you've watched or started it, signed in only (`rates` in store.js, `.rate`; the same star again takes it off; Mark as Not Watched leaves it). They also show on the Watchlist's Watched side. 4 and 5 lead Picked for You, 1 and 2 never do, and three low ones of a sort with none high mean fewer of it. **Other members:** `worker/src/rated.js` sums everyone's once a day (averages, and titles the same people rated 4 or 5) from three people up, never saying who; `GET /me/rated` gives it to anyone signed in, and `others()` asks once a day. Only ever used inside Tenner, for suggestions: don't show or share it elsewhere without asking the owner. The Privacy Policy says all this.
- **Catch Up** (4.0; `catching()`, `catchUps()`, `.cu1`), at the top of the Watchlist, signed in only: a show you're partway through with a new season dated in new.json, and how many episodes a week gets you there. The plan (`plan` in the settings) is `show:season:day it began:episodes watched by then`; x for the day is Not This One. More than two weeks' worth behind and it starts afresh instead of nagging. Falling behind goes to the bell from the device itself (`tenner-behind`, `lag()` in bell.js), once a week for each show.
- **The beta is closed** (the owner, 2 January 2027, with 4.1 out). beta.tenner.stream sends everyone to tenner.stream, from the `beta` branch. `BETA` in account.js, bell.js and worker/src/auth.js is left over from it and does nothing on tenner.stream.
- **Watch Order** (4.0; `site/orders.js`, `steps()`, `orderPage()`, `.wo`): the big series in the order their stories happen, as the first group of collections (`#collection/star-wars-in-order`). The file is
  written by hand and each order was checked; Release Order works itself out, and anything newer than its `asof` that joins one of the collections in `of` goes in Just Added at the end until it's given its place.
- **The calendar** (4.0; `calPage()`, `.cl-`, `#calendar`, from New) and **what's new on each service** (`newPage()`, `/new-on-netflix`, `#new/netflix` inside the app) both read `new.json`, so nothing needs doing to them. Add to Calendar is
  `/cal/t123-2.ics`, made by `scripts/pages.mjs`, which also writes each service's list into its page for Google. Those pages ignore which services are switched off. Remind Me Weekly is the setting `weekly` (`netflix,prime`): the
  notice is made on the device each Monday (`weeklies()`), beside Catch Up's.
- **Double Bill** (4.0; `pairUp()`, `billOf()`, `.db`), in Tonight: two films by series (the next two you haven't watched), director, sort or genre. The two pictures are one, split by a slant, from the very top of the page (the owner's choice, 1 January 2027), each with its name and when it starts; then why they go together and when you'd be done. Last Pair (the arrow) goes back through the ones you've passed. It never says "the first two", as a collection may lack one.
- **Home without scripts** has the UK's chart written in by `scripts/pages.mjs` (`chartPage` in `site-worker/pages.js`, with no service). Long names in capitals are written like the rest (`calmly`, `calm`: the same rule in three files).
- **Notes on title pages** are only for people who are signed in: signed out, the box isn't there.
- **A genre's address** is `#browse/crime`: Browse with Genre set. `HALLS` groups TMDB's show and film genres under one name, and every genre list uses the same names.
- **Turned down means less of it:** Less Like This once leaves at most one more title of that sort in Picked for You, and twice leaves none (`over()` in `forYou`), whichever of its genres comes first.
- **Double clicks:** the second click never lands on something that has only just come up in the first one's place (`frame.js`).
- **Dates are the UK's** (`scripts/uk-day.mjs`): HBO's evening shows and Apple's reach the UK the day after America's date, so `dl` in `titles.json` is the days added and `us` marks a date only America has. Use `nx` and `ukDay()`, never TMDB's date as it comes.
- **Home's first seconds** (the owner tests them with GTmetrix): the splash's picture sets off before the page is drawn and goes up before the second lot of data is taken in, a piece at a time (`loadAll`, `breath`); its logo comes in
  featured.json (`lg`), and rows below the screen aren't laid out until you're near (`content-visibility`; their height is worked out in the CSS, so change it if a card's height changes).
- **The services at the top** (the owner, 29 December 2026: "Selecting and deselecting ADDS or REMOVES the titles linked to that streaming service from the Tenner site"). One button opens a list (`svcBar()`): each service has an "Only" button (its own small button: just the word lights up, never the row) and a switch that adds it or takes it away. Beside it are all the logos, tucked behind one another: the ones that are on in front, the ones that are off grey behind them. **They're only for looking at** (the owner: "The only way to change which streaming services are shown or not is via that box"). The list is `.svm`: lighter, clearer glass than other menus, each service on its own tile with a gap between, as the owner asked. The logos fan out under the pointer, or at a tap on a touch screen (the owner's idea, 31 December 2026). They're on **Home and New** (the owner's choice); Tonight and Browse follow what's switched on. **Top 10 is on its own** (the owner: "it obeys no rules"): it has no such row, shows every service's chart whatever's been switched off, and has a button at the very top (`which()`) to go from one chart to another, with the title on the line below. The day, Hide Watched, Pick for Me and Share sit beside it where they fit (`roomy`), else on the line under the title. All are on to begin with; one that's off hides its titles unless another that's on has them too.
  It never makes a chart of anybody's own: no Yours, no "Your Top 10". Home's Top 10s are the UK's with the hidden titles left out (`blend()`); See All opens the whole chart. `mine` is what's on (nothing means all of them), `flip()` switches one and says what it did, with Undo for eight seconds. All Services switches everything on, and so does taking off the last one. A title looked up by name in the search panel is still found.
- **Lit buttons flow** (the owner loves it: keep it everywhere, the phone's tabs too, but never in the computer's sidebar: there it was "too much", so the lit pill simply appears): in a group where one button is lit, the pill stretches to the one you pick and springs back to size. It's the button's own `:before`,
  moved by one watcher in `frame.js` (`GROUPS`), so a new group only needs its class there and its look in the CSS beside `.sh-n`. The buttons must stay the same elements when the page is drawn again. The search area's row does the same for itself.
- **How things move** (Project Butter): folding goes through `tnFrame.fold` (what's below glides, a second tap turns it round), dialogs close through `tnFrame.soft`
  and `tnFrame.bye` (from wherever they'd got to, never vanishing). In `tenner.js`, `soften`/`flow`/`fadeOff` cross-fade what a filter changes; what's leaving is marked `inert`
  and `paint` skips it. A new page starts part way in (`arrive`) and nothing already on it fades again by itself. Rows below the fourth go on a frame later (`below`), so a page answers sooner.
  Browse's first posters go on first too, and posters off the screen are skipped, on phones and computers (every card's height is known exactly: change a card's size and change both `contain-intrinsic-size` lines with it).
  The line above a splash's name waits for the logo with the name, as the logo's height moves it.
  Swiping the splash (`follow`, `letGo`) moves the words and brings up the next picture under the finger; the picture itself never moves, so it can't leave a gap.
  Never ask every row its place or size while drawing: `slid` holds the ones that have moved.
- **Trailer Reel** (`site/reel.js`, fetched the first time it's opened; `#trailers`, `#trailers/soon`): the browser's own snap scrolling, with ONE YouTube player seated over the current picture. Never cover the player, rebuild it or move it while it glides. The colours behind change once a glide has settled (changing them on the way made it stutter). With Reduce Motion or Data Saver it waits to be pressed. Its classes start `.rl`: `.cine` is About's cinema.
- **What's allowed on New** (`really()` in `scripts/fetch-data.mjs`): the release list invents dates, so nothing goes on New unless TMDB's episode dates agree: the season has started, or its first episode has a day (that day is used), and it isn't an old one listed again. `check-live.mjs` checks it. Never loosen this: the owner was embarrassed by Dune: Prophecy's second season showing as out.
- **New** (`bigNew()`, `.prem`): the biggest title arriving in the next week fills the top like Home's splash, with a countdown to its day in the UK; then Just Landed (wide
  pictures), Coming Soon (posters with the date on them, two months ahead, the owner's choice: `AHEAD` in `fetch-data.mjs`; by week and then by month on phones), Leaving Soon and cinemas. See All opens a row out in place. It picks everything by itself from `new.json`; with nothing to come it shows the newest.
- **Top 10 on phones** (`oneChart()` in `tenner.js`, `#top10` and `#top10/netflix`; the owner's choice, as easier to understand) opens on a real top ten, with the button to go to any service, Shows or Films and the filters in the bar, all one height: the No. 1 as a
  big picture, two to ten as a list, then What's Changed (`moves(w, k)`) and the worldwide chart. One chart at a time, never several. It opens on the UK's (`tenKey()`), whatever's switched off on Home; the genre picked on Home doesn't change it.
  The day, Hide Watched, Pick for Me and Share are in the Filter sheet (Chart Options). Going from chart to chart moves as the search area does (`pour()` in `tenner.js`, `tnFrame.SPRING`): titles in both glide, the rest rise in.
- **Top 10 on computers** (`deskChart()`, `.ten-*`) keeps the same choice of service and Shows or Films: the ten down the left, and the picked one
  (`s.spot`) filling the page behind, with its facts, achievements, Watch and Watchlist. Click or arrow keys pick; clicking the picked one again opens it. The rows share the window's height, so all ten fit.
- **Top 10's extras** (`listOf()`, `news()`, `tools()`, `trail()`, `dice()`, `chartCard()`): the last 30 days of every chart are in `data/ten.json` (written each hour with
  `history.json`, asked for only on Top 10). From it come the day menu (`s.day`, with This Week worked out from daily places), each title's line and best place (`journey()`, back to the last gap in the
  records), and what's changed. Hide Watched (`s.unseen`) keeps the real chart numbers. Small icons mark a title that's in more than one service's ten. Share draws a picture on the device; nothing is uploaded.
- **Top 10 opens on the UK's own chart** (`#top10`), with no page of every service in front of it: the owner took that off. On computers it's the countdown (`deskChart()`); on phones the chart, then what's changed (no row for each service: the owner took that off too)
   (`moves()`). The button at the top goes to any service (`#top10/netflix`), with Back at the top of the sidebar, as on titles, genres and collections (`back` in frame.js; phones have it in the header). Going back to All Services from there is the same as Back. The day, Hide Watched, and Shows or Films carry over. Shows or Films is kept in the history too (`show`), so a reload or Back stays on it.
- **Titles on computers** (`titlePage()` in `tenner.js`, `.deep` in `tenner.css`): the picture melts into the page
  like Home’s splash, with Love and Share on it instead of the services; up to six facts across its foot (`.fcs`) on a strip of the same frosted glass as the sidebar, coloured by the title's own picture (the owner's choice), with the values big and bold; then cards (`.bento`). The owner found coloured cards with drawings childish: keep titles serious and cinematic.
  The facts are chosen, most useful first, from what's known about that title, so the row is always
  full (fewer on a smaller window). Trailers and Extras gets its pictures from `/still/` in `site-worker/index.js`, so nothing loads from YouTube until play is pressed.
  Everything on these pages comes from the hourly files or is asked for when the page opens: nothing is ever filled in by hand. Anything that folds away starts closed, seasons included: opening it is up to you.
  Phones have the same page in one column (`.stack`), Where to Watch first, with Love and Share in the header. There the splash is a grid, so the picture always ends just under the buttons.
- **People** (`?p=`, `personOf()`, `layer('whos')`): a popup over the page you're on, and on phones a sheet you can pull down. The page beneath isn't redrawn: `shown` is its
  address, `history.state.on` carries it so Back and reload bring both back, and `s.face` is the person. A shared link opens over Home. `layer()` also makes the phone Settings sheet.
  Their picture is a circle (`headOf()`, initials without one) over the picture of their best-known title, which melts into the popup. Opened from a title,
  the rest of its cast sits in a frosted bar along the foot (`castBar()`): a tap swaps who it's about in place (`mate`), so closing still goes back to the title.
- **Peek** (`peekOf()`, `peekMove()`, `.peek`): rest the mouse on any link to a title (`a[href^="?t="]`) and its main facts open beside it, with Watch and
  Watchlist. Mouse only; it goes on scrolling, clicking or typing. A new kind of title link gets it without doing anything.
- **The Watchlist on computers** (`queue()` in `tenner.js`) is the owner's choice, "The Queue": hours to watch, big, with a bar split by service, Up Next as a numbered list you drag by its handle
  (or move with the arrow keys), then Coming Soon with dates (titles not out yet, and shows you've caught up with that have a next episode). Phones keep their posters, in the same order. The order is saved by `saved.move()` in `store.js`: accounts keep the
  list newest first and trust the newer copy of a title, so it only ever moves `at` up. Never lower it, or the old order comes back from the account. Peek opens from a row's picture, so it never covers Watch.
- **Watched, and still on the Watchlist:** a title's menu has Mark as Watched and, when it's on the Watchlist, Watched, Keep on Watchlist; adding a watched title to the Watchlist leaves it watched too. Marking one watched asks for a rating and whether it stays, on one card (`ended()`, the owner's; no stars when ticking off a Watch Order; Ask me, Take it off or Keep it in Settings: `seenask` and `seenoff`; the menu's second choice shows only with Take it off). Nothing extra is stored on the title:
  a watched title stays when its `at` is newer than its watched mark (`saved.due()` in `store.js`, which everything that lists or counts the Watchlist uses). A show kept is watched to the last episode out (`catchUp()`, `lastOut()`), so its next
  season brings it back to Up Next by itself. Till then it's under You've Marked These as Watched, last, with its day if that's known (`rests()`; the owner's: never mixed up with Coming Soon). Phones have the same three groups, in posters.
- **Achievements** (`wins()`, from `data/honours.json`), pinned on the title's picture as gold laurel badges (`pins()`, `.pin`; the owner's choice: never a box of their own). A tap says the rest: awards from Wikidata, weeks at No. 1 from Netflix's own UK file, days at No. 1 from
  Tenner's history. Only what's on record: a title with none has no card. Made by the hourly job (`buildHonours` in `fetch-data.mjs`),
  which keeps the last copy when a source is down.
- **Smooth:** move only `transform` and `opacity`, fetch pictures before showing them, and keep people's place on Back. In a scroll handler do all the measuring first, then the changes (`headsY()` then `tuckAt()`), and never use `:has([style…])`: either makes every step of a scroll lay the page out again.
- **Outside words are tidied as they arrive** (`tidy()` in `tenner.js`): apostrophes and quotes become curly ones (`tnFrame.curl`), and roles, series and birthplaces go through `part()`, `latin()` and `placeOf()`, so nothing shows in another alphabet. Never compare a title with a straight apostrophe: use `fold()`.
- **Type:** San Francisco on Apple devices, Inter elsewhere, drawn the device's own way at its plain weight (`--words`): the look the owner chose from a picture. The small paragraphs stay as they are (14px, 400): the owner looked at a heavier one and chose to leave it. Never add `-webkit-font-smoothing: antialiased`: on a Mac it thins the letters. Title Case for headings and buttons, sentence case for the rest.
- **Playfair Display** (`--serif`, `fonts/playfair-latin.woff2`) is for the big moments, on their own: chart numbers and names on Top 10, names on pictures (splash, banner, collections, New's cards, the Trailer Reel, people), the fact cards, countdowns and dates, Tonight's hours, About's numbers and the achievement badges (the owner's word, 29 December 2026: put it back where it was). It's one list under its `@font-face` in `tenner.css`: add to that, never a one-off. Everything you read, every heading, button and label is in the normal font.
- **Posters** lift to 1.04 on a short spring with a deeper shadow (`--lift`) when pointed at; on Home the rest of that row goes to 85%. Pressed is .98.
- **Nothing off the page:** no element may run past the edge of the screen (check 320, 375, 390, 430, 768, 1100, 1440px).
- **Writing:** plain British English, short and friendly, no jargon.
- **Measure the interface, not the artwork** (the owner, 29 December 2026): spacing, centring and sizes of bars, buttons, menus, boxes and text. Titles' logos and artwork are used as they come.
- **Before shipping anything visual:** screenshot it on phone and computer, and look at it critically.

## How we work
- **Tenner** goes live whenever something's ready, as often as needed.
- **There is no beta now:** site changes go to `live-site`. Always `git pull --rebase` first (the site is also edited from another device).
- Bump the version with every update: patch for fixes, minor for features, with sed over `site/*.html site/tenner.js site/sw.js site-worker/index.js`. The server only lets styles and scripts be kept if their version is its own.
- After each update: a quick code check, and remove any code that's no longer used.
- **A tap has to be meant.** One guard in `frame.js` covers every page: a touch opens nothing if the finger slid more than 10px, the page was moving, or what's under it changed. New gestures needn't check for themselves.
- **Quick and light (the owner's standing rule, 2 January 2027; it comes before any longer checking asked for elsewhere in this file):** when he asks for a change to the site, use as few tokens as possible, push it as soon as it's made, and leave the testing to him.
  Before the push, only `node --check` on the scripts touched, the version and `headers.mjs`; after it, one look that the new version is being served. No screenshots, browser tests or long reports unless he asks. The hourly `look` and the daily check still run by themselves.
  Accounts (`worker/`) are the exception: run its auth tests after touching them, and still ask first about money, anything that can't be undone, or people's accounts.

## After every push: check it's live and running (the owner's standing rule)
`site-worker/index.js` marks every page `no-transform`: without it Cloudflare adds its analytics and a cookie, and Tenner promises neither.

Run `node scripts/check-live.mjs` once the push is out, and `node scripts/check-look.mjs` (it opens the real site at 18 widths and counts every chart; it needs Playwright, and runs by itself every hour as `look` in `charts.yml`). It checks tenner.stream is serving the new version, that the hourly chart job
(`charts.yml` on `main`) is on and succeeding, and that every chart and data file is fresh and full. Anything that FAILs gets fixed
before the update is called done. A new data file or automatic job gets a line in that script.

## Notifications (the bell, 4.0): how Tenner tells members things
- The owner's core system for this and for new features to come, top right, in two parts (his word, 31 December): **news about Tenner for everybody**, signed in or not, and **your own on top of that once you're signed in**. The panel grows out of the bell and goes back into it, on computers and phones alike; it never slides in from a side. Each notice is a row (picture, two lines, the time under them, ••• and a blue dot when it's new; All and Unread above). Pressed, it opens in the same panel, never outside it: the picture across the top, then the words, with More if there are a lot, then its buttons. Every face is a pane of its own and panes glide past side by side (`turnTo()`); arrows or a finger go from one notice to the next. What's on show is changed in place (`meld()`), never drawn again, or a glide would be cut off halfway.
- The news is `site/data/news.json`, written by hand (newest first: `id`, `at`, `title`, `line`, `to`; and, to design one, `hero`, `logo`, `pic`, `text`, `buttons`: see `goes()` and `whole()` in `bell.js`; `only: "beta"` shows on the beta alone). It says only what's true of Tenner, now and then, never adverts. New for 30 days, gone after 120. What's read is `told`/`ungone` in the settings, and `tenner-told` on the device.
- Yours: `site/bell.js` draws it, `worker/src/bell.js` keeps it (tables `bells`, `looks`, `belled`), and the accounts service fills it from new.json and arrived.json, once a day for each member, when their bell is first asked for from 10am.
- What it tells: a new season of something saved, watched, loved or looked at more than once; something joining a service you have ("Now on Yours"); someone signing in ("Was this you?", which can't be switched off). Four switches and Clear are in its settings.
- Never twice for the same thing, never about a title Family Mode hides, never a date we aren't sure of. Notices go after 120 days, looks after 180. The Privacy Policy says all this: change both together.

## Chart Bulletin (Home, the owner's idea, 30 December 2026)
Halfway down Home (`midway`), to break the rows up; the top stays the splash and the charts. Home's charts told with a bit of cheek (dry British asides, "Somebody change the locks"; **never race commentary**, the owner's word on it, in whole sentences: nothing that trails off, and the joke is on the chart, never on a title's story; true crime and real tragedies get a plain line, `grave()`), over the picture of the title being talked about (`bulletin()`, `bul()` in `tenner.js`; `.bul` in `tenner.css`). It writes itself in the page from what's already there: `mv` (places
moved in about a day), `top` (days at No. 1) and one whole sentence of the title's own story (`gist()`, or its tagline). No new data file or job, and nothing that isn't in the charts may be said: "overtakes" only when the
order of the two really swapped, "holds" only when it hasn't moved. With some services off it follows Home's own rows. It keeps one height (`bulFit`), so the page under it never moves. The splash's Pause and Reduce Motion stop it too.

**Its words are written fresh every day** (the owner, 2 January 2027: like a person wrote them that day, never saved sentences with a different title dropped in), and so is the Instagram post. A scheduled Claude session does it
morning and afternoon: `node scripts/words.mjs --facts` gives it the charts and everything said in the last 45 days, it writes, and `--save` refuses anything said before, a title that isn't in the ten, a number of days that isn't so, dashes, race commentary
or a joke near something sensitive. It goes in `data/words.json` (`words-past.json` is what's been said). `written()` in `tenner.js` shows each line only while every place in it still holds; the saved lines in `bulletin()` are only there
for when there's nothing fresh, or some services are off (the places are then that person's own). Instagram waits from five till six for the day's words, then goes without. `check-live.mjs` says so if none have come for 30 hours.

## Being found: each chart has its own address
`tenner.stream/top10`, `/netflix`, `/disney`, `/prime`, `/hbomax`, `/paramount`, `/appletv`, `/now`, `/discovery`, `/free` (`CHARTS` in `site-worker/pages.js`). Cloudflare runs `scripts/pages.mjs` each time the site is published (`build` in `wrangler.jsonc`), which makes them as plain files: they count for nothing against the day's requests, and stay up when those run out. Never commit what it writes, `site/index.html` above all. Google ignores what's after a #,
so each is the usual page with that chart's name, description and today's ten written into it (`.plain`, hidden once scripts run), from `trending.json`, as the page itself reads. In
`tenner.js` these count as `#top10/netflix` and so on: `urlOf` reads them, `addr` writes them, and old # links turn into them. Still one Top 10 page: nothing looks different. A new service needs
adding to `CHARTS`, `sitemap.xml` and `check-live.mjs`. FlixPatrol's credit is in the written version too.

## If an update goes wrong: undo it
- **The site:** `bash scripts/undo.sh 3.99.34 3.99.38` (the update to go back to, then a new, higher version number). It makes a commit on top of
  what's live with that update's code and today's charts; check it, then `git push origin HEAD:live-site`. Live in a few minutes. Never force-push
  an old commit back: the charts would go back too, and browsers would keep the wrong files. Rehearsed 30 December 2026.
- **Quicker, for the owner:** Cloudflare, Workers & Pages, `tenner-site`, Deployments, pick the last good one, Rollback. The next chart update puts
  the new code back, so follow it with the above.
- **Accounts and search:** the same Rollback on `tenner-api`. It changes the code only, never anybody's account.

## Runs by itself (keep it that way)
- **FlixPatrol** (`scripts/flixpatrol.mjs`, secret `FLIXPATROL_API_KEY`, paid monthly by the owner): services' own daily UK Top 10s, used as they come for each service's chart, in place of Tenner's ranking, and the biggest part of the All UK chart (`rankUK`; the owner's choice, as more reliable). Shown with their permission **as long as they're credited with a link wherever a chart appears** (`byFlix()` in `tenner.js`, on the charts Tenner works out too, as a place in theirs lifts a title there; the share picture, Home's foot, About, Legal): never remove it. About 1,000 calls a month: capped at 29 a day and 900 a month in the script, so don't call it from anywhere else. A list over three days old, not whole, or missing falls back to Tenner's ranking (Netflix's to its own weekly Top 10, kept in `netflix-status.json`). `data/flixpatrol.json` holds the lists and the calls used; `check-live.mjs` and the health email watch both. No UK list there for NOW, Discovery+, Tubi or the free channels.
- **The UK's order** (`buildUK`, `rankUK` in `fetch-data.mjs`): TMDB's popularity is worldwide, so the charts are ranked six parts by what the UK looked up on Wikipedia over the last three days (`data/uk.json`, one gentle request a day, matched to titles by Wikidata) to four of TMDB's popularity, plus a nudge for a place in Netflix's official UK Top 10 (kept small: only Netflix publishes one, and more filled the chart with Netflix). No UK figures: TMDB's order. Netflix's own chart stays Netflix's. TMDB's own order is kept as `world` in `trending.json`: Charts Worldwide, under the UK chart on Top 10. Places from before the change (`uk` in `history.json`) aren't compared.
- **New titles TMDB hasn't placed yet** (`findGaps`, `placeOf`): every hour the most popular new shows and films, and whatever the UK is looking up, are checked. One TMDB lists nowhere in the UK counts as on a service, for 45 days at most, when there's proof: the new releases list plus its own page there, the service or UK channel it was made for, or a film's digital release naming it (`gaps` in `trending.json`). A popular one with no proof goes in `unplaced`, and check-live.mjs fails on its third day so somebody looks.
- **Hourly** (`charts.yml` on `main`): charts, Browse, New, cinema and title details rebuilt and saved to `live-site`; keeps its own schedule alive. GitHub has left out six hours at a time, so the accounts service looks every quarter of an hour (`startCharts` in `worker/src/index.js`) and starts it when the live chart is over 45 minutes old. It uses `CHARTS_TOKEN`, a Cloudflare secret that can only run this repository's Actions; support@tenner.stream is emailed 14, 7, 3 and 1 days before it runs out, and if GitHub turns it away.
  GitHub skips many scheduled runs, so it's asked six times an hour and a try that finds the live chart under 40 minutes
  old stops at once (runs by hand always build).
  It also writes a small page per title (`site/t/<key>/`, saved by the job though `.gitignore` names it) whose tags give shared links that title's artwork and
  name; the sheet's Share uses it, and it sends people on to `/?t=<key>`.
  They're built afresh each run, so a title that's gone leaves no page behind; the site worker sends its old link to `/?t=<key>`.
  Title details are never more than about six hours old (a charted title's, an hour).
  Every source is asked through `call()` in `fetch-data.mjs` (`getJSON`, `getText`; FlixPatrol has its own, to count its calls): it tries again, waits when told to (`Retry-After`),
  and stops leaning on one that's down. How each answered is in `data/sources.json`, and `check-live.mjs` complains when more than one in twenty go unanswered. Never use a bare `fetch` for a source.
  All the asking in one run stops after eight minutes and the last good copies carry on. A service that comes back empty keeps
  its last chart and titles. Watchmode's list is America's, so a show already streaming here on another service is left out of New.
- **A service that disappears** from TMDB keeps its last chart for up to two weeks (`kept` in `trending.json`); `check-live.mjs` complains after two days.
- **Services**: nine (the owner took out Crunchyroll, then Tubi), in `SERVICES` (`scripts/fetch-data.mjs`). To add one: a line at the end there, `S` and `TINT` in `tenner.js`, `NAME` in
  `account.js`, `KEYS` in `transfer.js`, `links.js`, a 160px icon in `site/svc/` (and in `sw.js`), and About's box. The accounts service keeps ten
  choices at most, so from a twelfth on that needs raising first, or someone who turns one off loses another.
- **The full catalogue** (`scripts/fetch-catalogue.mjs`, `data/all.json`, every eleven hours or so): everything on Tenner's services that five people have
  rated, about 34,000 titles, in columns to keep it small. `loadFull()` fetches it only when Browse, Tonight, a person or search opens and marks what the hourly
  files don't know as `far`; only `everything()` (Browse, Tonight, search, Pick for Me) shows those, so Home stays quick. `browse.json` is still the
  popular 1,200 or so. Shows' age ratings come one at a time, so they're kept in `data/ratings.json` and asked for again every 60 days.
  TMDB's lists can drop a title while they're being read, so any that has gone since last time, or that the hourly details say is here, is asked about by itself before it's left out.
  With Hide 18s on, a far title with no known rating is hidden too. On Tonight and Discover a far title has to be well liked too (`liked()`).
  Last in the same job, `scripts/collections.mjs` makes `data/collections.json`: Browse's Collections (`#collections`, `#collection/<id>`), in five
  groups: award winners (Wikidata), film series, studios, directors, and themes and eras (TMDB). Add one by adding a line there. Which series each
  film is in is remembered in `data/series.json`, so only new films are asked about. If it fails, the last collections stay.
  `data/picks.json` is a few hundred chosen from it each day, for Home (Hidden Gems, Under 90 Minutes, Classic Films) and New (Also Just
  Added, Recently Released), so those pages never need the big file.
  Home's row for the time of year (Halloween, Valentine's, Sunday afternoons…) is in `scripts/occasions.mjs`: dates, headings and what
  belongs in each. `node scripts/fetch-catalogue.mjs --now --occasions` prints them all.
  A catalogue a twelfth smaller than the last, or with a fifth of any one service gone, isn't published until the last is three days old, and `check-live.mjs` says so then. A service taken out of Tenner doesn't count as a fall.
- **Trakt** (`buildTrakt`, `data/trakt.json`): Most Anticipated on New. Its people are all over the world, so
  never call it a UK chart. Keep only the order of the titles shown, never its numbers or a copy of its catalogue, and keep "Tenner uses
  Trakt but is not endorsed or certified by Trakt" on About and in Credits. Without the `TRAKT_CLIENT_ID` secret the file says `off` and the row stays away.
- **Age ratings and wide pictures** are chosen in `scripts/title.mjs` and nowhere else, for the hourly job, the full catalogue and the accounts service alike, so two pages never disagree. A film rated
  more than once has its newest UK rating, but a U or a PG only counts when nothing says 12 or over (Family Mode). A picture TMDB marks as having words on it gives way to the best without.
- **A title is "not out yet" (`t.soon`) only when nobody streams it here so far.** A new season of a show you can already watch
  stays watchable; New says which season is coming.
- **Pictures in the service worker are asked for with `mode: 'cors'`** so an error is never kept as a picture. Keep its second try
  with `cache: 'reload'`: a copy the browser already had can lack the answer that needs.
- **On a push to `live-site`**: Cloudflare deploys the site itself, in a minute or three.
- **The search/accounts Worker (`worker/`) does not deploy itself.** `api.yml` is switched off, because it has never been checked
  against the live service's settings and database: leave it off, and update the Worker by hand in Cloudflare. Keep `worker/`
  the same on `main` and `live-site`, and the same as what's live. It needs the `DB` and `PUSH` bindings,
  its secrets and two cron triggers (`23 * * * *` and `8,38,53 * * * *`), all set in Cloudflare. A step that fails three times running is emailed, and `/status` (read by `check-live.mjs` and by the hourly job's "Is the site up?") names it; it answers 503 if the accounts database is down. Variables: `PAID` = `yes` on Cloudflare's paid plan lifts its limits; `MAIL_DAY` is how many emails Resend allows a day. Its address is `api.tenner.stream` (a custom domain on the Worker). The old `workers.dev` one stays on for open pages and older profile photos, so the page rules allow both.
- **What the accounts Worker promises:** sign-up, sign-in, resets, passkeys, emails and searches are limited (429, with the message
  in `error`). An email address only counts once its owner has confirmed it: until then it's `waiting` on `/me`, and
  `/auth/password/verify` answers 403 with `needKey` when the link isn't enough by itself. Changing the password signs other
  devices out. `PUT /me/data` never loses a change made on another device at the same moment (409 "Busy" if it can't get in).
  It makes its own small tables (`tries`, `pushses`, `gone`, `photos`, `digests`) when it first needs them.
- **Confirm It's You:** changing how an account is signed in to (password, email, passkeys, Google) or deleting it needs a sign-in on that device
  in the last ten minutes. `unproved()` in `worker/src/auth.js` decides and answers 403 with `prove`; `call()` in `store.js` then asks (`account.prove`, in `account.js`:
  the password, a passkey or Google again) and carries on. Never a 401, which means signed out. Anything new that changes how someone signs in goes through it.
  Someone without a password who's lost their passkey or Google can ask to go without on that device, three days on: keep a way through for everybody.
- **Tenner TV is closed** (the owner's decision, 28 December 2026: all the effort goes into Tenner). tv.tenner.stream stays up as a notice saying it'll be back (`site/tv.html`, at every address there, by `site-worker/index.js`), which also clears what the guide kept on people's devices. Its code, with how to bring it back, is on the branch `tenner-tv-archive`.
  Its parts in the accounts Worker are gone too, and the charts alarm goes to support@tenner.stream.
- **The Staff Portal** (`staff.html`, `staff.js`, `staff.css`; `worker/src/staff.js`): looking after accounts. One account can use it, by being
  signed in: the only row the `staff` table can hold, put in by hand in Cloudflare's D1 console and never written by any code. The server checks it on
  every request; `staff: true` with that account's data only shows its Staff Portal button in Settings (`tenner-staff`). Never put whose it is in the code.
  - Lock (they stay signed in and can sign in, but every request answers 423 and `tnFrame.held()` covers every page but Privacy and Terms, until it's unlocked; a password reset doesn't unlock it), Suspend (for a time, or until lifted), Ban (the same email or Google account can't sign up again) and Delete. A new way of
    signing in must go through `newSession()`, which asks `gate()`; anything that gives an account an email address must ask `barred()`. The Sunday email skips held accounts.
  - Signing devices out (by staff, or from the Account page) also drops an email or password change still waiting to be confirmed. Signing in must never depend on the log's rules (`RULES` in `staff.js`), only the portal does. So does a lock, and nothing on a locked account can change until it's unlocked: a new step that confirms or moves something passes `gate()` a message for it.
  - It never shows Watchlists, notes, passwords or passkeys. Everything done, and every account opened, goes in `stafflog`, which the database won't let anyone change for a year. The Privacy Policy says all this: change them together.
- **Alerts and the Sunday email** (the search/accounts Worker's hourly cron): Watchlist alerts for arrivals each hour; from
  9am UK time a morning pass for new episodes out today, titles leaving within three days
  and ones that got cheaper to rent or buy (`push.js`); on Sunday mornings
  the opt-in Sunday email through Resend, with a signed unsubscribe link (`digest.js`).
- **The daily check** (a job in `charts.yml`): runs `check-live.mjs` each morning, and fails a fortnight before tenner.stream's
  registration runs out (from its public RDAP record). A failed run makes GitHub email the owner.
- **The weekly health email** (`scripts/health.mjs`, a step in `charts.yml`): from 8am on Mondays the hourly job runs `check-live.mjs`, reads
  each source's age, Watchmode's allowance and the domain's renewal, and writes the email in plain English to
  `data/health.json`, which remembers the week, so a missed Monday is made up for. The accounts service sends it (it holds the email key). A new source gets a row in `compose()`.
- **How emails look** is one page, `scripts/mail.mjs`, used by the accounts service and the health email: light colours on each part, dark ones at the top for mail apps that follow it. A new email goes through `mailPage()`.
- Anything new should follow the same pattern: no step that needs a person, a fallback when a source is down, and a check
  in `check-live.mjs`.

## Security
- Never post API keys or tokens in chat.
- The owner's personal email address must never appear on the site or in the code.
- Secrets live in GitHub Secrets and Cloudflare only, never in a file: TMDB_TOKEN, WATCHMODE_API_KEY, FLIXPATROL_API_KEY, TRAKT_CLIENT_ID, CLOUDFLARE_API_TOKEN,
  CLOUDFLARE_ACCOUNT_ID, SUPPORT_EMAIL, RESEND_API_KEY. Public IDs (the Google client ID) are fine in code.
- Escape every outside value before it goes into HTML (`esc`). Email links point at https://tenner.stream only.
- **What a page may load is listed in `site-worker/index.js`** (Content-Security-Policy). Anything from a new address (pictures, scripts, an API, a video player) has to be added there or browsers refuse it. No `onclick=` and the like: they never run.
- Keep third-party GitHub Actions pinned to exact commits.

## Instagram
Tenner's own account is **tenner.stream** (the owner made it on 30 December 2026). `scripts/instagram.mjs` makes the day's post from its own copy of the site
(what's on `live-site`, opened on the machine itself, so nothing in front of the live one can stop it): the Chart Bulletin's headline, then the Top 10 Shows and the Top 10 Films, and a caption in the bulletin's own words. It makes nothing if the charts
are old or short. `scripts/instagram-post.mjs` sends it; without `--post` it's a rehearsal and nothing goes public. The workflow is
`.github/workflows/instagram.yml` on main; its key is the secret `INSTAGRAM_TOKEN` (it doesn't run out). Pictures are words only: never studios'
artwork, and no FlixPatrol credit on them (the owner's choice: it's on the site, where it must stay). One post a day, at about 5pm UK time (on
a schedule since 31 December 2026; FlixPatrol said yes on the 30th). FlixPatrol's terms: showing its data for free is fine, reselling it isn't, and Tenner mustn't become mainly a Top 10 charts site, so describe
Tenner as finding something to watch. Mix in other posts. Every page links to it: in the left menu on computers, and on phones a
button pinned above the bar (`.ig`, made in `frame.js`; the owner asked for it there, on phones only, with the site's usual corners). The daily check looks for the workflow's step named "Today's post is up".

FlixPatrol corrects a day's chart after it first comes out (Netflix's is a first draft until mid-afternoon), so `flixpatrol.mjs` asks again at set times: never treat the first copy of the day as final.

- **Back with a panel or menu open closes that and stays on the page** (the services box, the bell, your picture's panel, a title's menu: `openOne()` in tenner.js, which undoes the step). The separate pages (About, Contact, Legal, My Account, shared lists) don't do this yet: there Back leaves the page. The scrolling keys belong to an open panel's own list, never the page behind it (`frame.js`). What loads first: a page's own pictures, then `all.json` and About's artwork (`tnFrame.quiet`). Going back more than two episodes asks first (`sureOf()`). Lists brought in from Letterboxd, IMDb and Trakt keep their stars as ratings (`rates.add`). A title's year is the earliest any source gives.

## The day's requests

Cloudflare's free plan allows 100,000 Worker requests a day for everything together (the site, the accounts service, the beta), and answers 429 till midnight UTC once they're gone. It happened on 2 January 2027. The cause was one crawler, ExaSearchBot, which opens pages in a real browser and so calls the accounts service too: `site/robots.txt` tells it to stay out, and a custom rule in Cloudflare (Security rules, "Block ExaSearchBot") turns it away with a 403 before it reaches a Worker, along with 13 other AI and marketing crawlers (GPTBot, ClaudeBot, AhrefsBot and the like). Keep that rule, and never add Googlebot, bingbot or Applebot to it. Bot Fight Mode must be off: it also turns away GitHub's machines, so the hourly job can't check the site (2 January 2027: "tenner.stream 13 asked, 13 lost"), and the free plan can't make exceptions to it. Cloudflare's own figures say who's asking (GraphQL, `httpRequestsAdaptiveGroups` by `userAgent`). So pages, styles and scripts go straight out as files, which aren't counted (`run_worker_first` in `wrangler.jsonc`). Their security rules are in `site/_headers`: run `node scripts/headers.mjs` before every publish, as it holds a fingerprint of each script written into a page, and the version.

**Until the paid plan (8 January 2027), and worth keeping after:** a signed-in page checks its account every five minutes in use and every fifteen untouched, not at every tap, and the bell every fifteen (`store.js`, `bell.js`). An ordinary day is 15,000 to 50,000 requests.

A page never asks the accounts service about a long list title by title: answers redraw the page, so a limit inside a draw starts again each time (900 watched films meant 900 requests, until 4.2.3). Past 24, `whole1()` in `tenner.js` fetches the full catalogue first, which is one file and isn't counted; `sums` and `loved6` are counted for each visit, and long lists are drawn and asked about 60 at a time. Trailer pictures wait until they're nearly on screen.
