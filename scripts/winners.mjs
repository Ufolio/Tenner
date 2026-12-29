// Big awards Wikidata has no record of (it knows about half of the Emmys' best series). Added to what it says, so a new winner still comes by itself; add a line here if one doesn't.
// Each: the title, the year it began, the year it won (its last, if more than once). Matched by name and year, so nothing is shown that isn't in the catalogue.
const list = (s) => s.trim().split('\n').flatMap((l) => l.split(' | ')).map((x) => { const [, n, from, won] = x.trim().match(/^(.+) (\d{4}) (\d{4})$/); return { n, from: +from, won: +won }; });
export const WINNERS = [
  { id: 'emmy-series', label: 'Primetime Emmy Award for Outstanding Drama Series', l: list(`
The Pitt 2025 2025 | Shōgun 2024 2024 | Succession 2018 2023 | The Crown 2016 2021 | Game of Thrones 2011 2019 | The Handmaid's Tale 2017 2017 | Breaking Bad 2008 2014 | Homeland 2011 2012 | Mad Men 2007 2011
The Sopranos 1999 2007 | 24 2001 2006 | Lost 2004 2005 | The West Wing 1999 2003 | The Practice 1997 1999 | Law & Order 1990 1997 | ER 1994 1996 | NYPD Blue 1993 1995 | Picket Fences 1992 1994 | Northern Exposure 1990 1992 | L.A. Law 1986 1991 | Hill Street Blues 1981 1984`) },
  { id: 'emmy-series', label: 'Primetime Emmy Award for Outstanding Comedy Series', l: list(`
The Studio 2025 2025 | Hacks 2021 2024 | The Bear 2022 2023 | Ted Lasso 2020 2022 | Schitt's Creek 2015 2020 | Fleabag 2016 2019 | The Marvelous Mrs. Maisel 2017 2018 | Veep 2012 2017 | Modern Family 2009 2014 | 30 Rock 2006 2009 | The Office 2005 2006
Everybody Loves Raymond 1996 2005 | Arrested Development 2003 2004 | Friends 1994 2002 | Sex and the City 1998 2001 | Will & Grace 1998 2000 | Ally McBeal 1997 1999 | Frasier 1993 1998 | Seinfeld 1989 1993 | Cheers 1982 1991 | The Golden Girls 1985 1987`) },
  { id: 'emmy-series', label: 'Primetime Emmy Award for Outstanding Limited Series', l: list(`
Adolescence 2025 2025 | Baby Reindeer 2024 2024 | BEEF 2023 2023 | The White Lotus 2021 2022 | The Queen's Gambit 2020 2021 | Watchmen 2019 2020 | Chernobyl 2019 2019 | American Crime Story 2016 2018 | Big Little Lies 2017 2017 | Olive Kitteridge 2014 2015 | Fargo 2014 2014
Downton Abbey 2010 2011 | The Pacific 2010 2010 | Little Dorrit 2008 2009 | John Adams 2008 2008 | Angels in America 2003 2004 | Band of Brothers 2001 2002 | From the Earth to the Moon 1998 1998`) },
  { id: 'globe-series', label: 'Golden Globe Award for Best Television Series – Drama', l: list(`
The Pitt 2025 2026 | Shōgun 2024 2025 | Succession 2018 2024 | House of the Dragon 2022 2023 | The Crown 2016 2021 | The Americans 2013 2019 | The Handmaid's Tale 2017 2018 | Mr. Robot 2015 2016 | The Affair 2014 2015 | Breaking Bad 2008 2014 | Homeland 2011 2013
Boardwalk Empire 2010 2011 | Mad Men 2007 2010 | Grey's Anatomy 2005 2007 | Lost 2004 2006 | Nip/Tuck 2003 2005 | 24 2001 2004 | The Shield 2002 2003 | Six Feet Under 2001 2002 | The West Wing 1999 2001 | The Sopranos 1999 2000 | The Practice 1997 1999 | The X-Files 1993 1998 | NYPD Blue 1993 1994`) },
  { id: 'globe-series', label: 'Golden Globe Award for Best Television Series – Musical or Comedy', l: list(`
The Studio 2025 2026 | Hacks 2021 2025 | The Bear 2022 2024 | Abbott Elementary 2021 2023 | Schitt's Creek 2015 2021 | Fleabag 2016 2020 | The Kominsky Method 2018 2019 | The Marvelous Mrs. Maisel 2017 2018 | Atlanta 2016 2017 | Mozart in the Jungle 2014 2016 | Transparent 2014 2015
Brooklyn Nine-Nine 2013 2014 | Girls 2012 2013 | Modern Family 2009 2012 | Glee 2009 2011 | 30 Rock 2006 2009 | Extras 2005 2008 | Ugly Betty 2006 2007 | Desperate Housewives 2004 2006 | The Office 2001 2004 | Curb Your Enthusiasm 2000 2003 | Sex and the City 1998 2002 | Ally McBeal 1997 1999 | Frasier 1993 1995 | Seinfeld 1989 1994`) },
  { id: 'bafta-film', film: true, label: 'BAFTA Award for Best Film', l: list(`
One Battle After Another 2025 2026 | Conclave 2024 2025 | Oppenheimer 2023 2024 | All Quiet on the Western Front 2022 2023 | The Power of the Dog 2021 2022 | Nomadland 2021 2021 | 1917 2019 2020 | Roma 2018 2019 | Three Billboards Outside Ebbing, Missouri 2017 2018 | La La Land 2016 2017 | The Revenant 2015 2016
Boyhood 2014 2015 | 12 Years a Slave 2013 2014 | Argo 2012 2013 | The Artist 2011 2012 | The King's Speech 2010 2011 | The Hurt Locker 2008 2010 | Slumdog Millionaire 2008 2009 | Atonement 2007 2008 | The Queen 2006 2007 | Brokeback Mountain 2005 2006 | The Aviator 2004 2005
The Lord of the Rings: The Return of the King 2003 2004 | The Pianist 2002 2003 | The Lord of the Rings: The Fellowship of the Ring 2001 2002 | Gladiator 2000 2001 | American Beauty 1999 2000 | Shakespeare in Love 1998 1999 | The Full Monty 1997 1998 | The English Patient 1996 1997 | Sense and Sensibility 1995 1996
Four Weddings and a Funeral 1994 1995 | Schindler's List 1993 1994 | Howards End 1992 1993 | The Commitments 1991 1992 | GoodFellas 1990 1991 | Dead Poets Society 1989 1990 | The Last Emperor 1987 1989 | Jean de Florette 1986 1988 | A Room with a View 1985 1987 | The Purple Rose of Cairo 1985 1986 | The Killing Fields 1984 1985
Educating Rita 1983 1984 | Gandhi 1982 1983 | Chariots of Fire 1981 1982 | The Elephant Man 1980 1981 | Manhattan 1979 1980 | Julia 1977 1979 | Annie Hall 1977 1978 | One Flew Over the Cuckoo's Nest 1975 1977 | Alice Doesn't Live Here Anymore 1974 1976 | Lacombe, Lucien 1974 1975 | Day for Night 1973 1974 | Cabaret 1972 1973
Sunday Bloody Sunday 1971 1972 | Butch Cassidy and the Sundance Kid 1969 1971 | Midnight Cowboy 1969 1970 | The Graduate 1967 1969 | A Man for All Seasons 1966 1968 | Who's Afraid of Virginia Woolf? 1966 1967 | My Fair Lady 1964 1966 | Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb 1964 1965 | Tom Jones 1963 1964
Lawrence of Arabia 1962 1963 | The Apartment 1960 1961 | Ben-Hur 1959 1960`) },
];
const plain = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const by = new Map(); for (const w of WINNERS) for (const x of w.l) { const k = `${w.film ? 'm' : 't'}${plain(x.n)}`; by.set(k, [...(by.get(k) || []), { ...x, id: w.id, label: w.label }]); }
// what a title has won. film: a film or a show; year: the year it came out (a film can be a year out, in another country)
export const wonBy = (film, name, year) => (by.get(`${film ? 'm' : 't'}${plain(name)}`) || []).filter((w) => Math.abs(w.from - year) <= (film ? 1 : 0));
