// Watch Order: the big series in the order their stories happen. Written and checked by hand, one line a title: TMDB's number, its name
// there, the day it first came out, its poster and its UK rating. Its release order works itself out. Anything newer than ASOF that joins
// one of the collections named in `of` (data/collections.json, made daily) is added at the end by itself, until it's given its place here
window.tnOrders = { asof: '2026-12-31', list: [
  { id: 'star-wars-in-order', name: "Star Wars in Order", of: ['s10'], b: 'zqkmTXzjkAgXmEWLRsY4UpTWCeo', f: 'zqkmTXzjkAgXmEWLRsY4UpTWCeo', eras: [
    ["The Fall of the Republic", "Where it all starts", [
      "t114479|The Acolyte|20240604|mztdt3y6GBsJR69zHtszFezTCLT|12",
      "m1893|Episode I: The Phantom Menace|19990519|6wkfovpn7Eq8dYNKaG5PY3q2oq6|U",
      "m1894|Episode II: Attack of the Clones|20020515|oZNPzxqM2s5DyVWab09NTQScDQt|PG",
      "m12180|The Clone Wars|20080805|iJQfixW818LUdSXlCDL3JZm0S0g|PG",
      "t4194|The Clone Wars|20081003|e1nWfnnCVqxS2LeTO3dwGyAsG2V|PG",
      "t203085|Tales of the Jedi|20221026|k3nWQb0E8mLSR8acSkJP78VRVMv|PG",
      "m1895|Episode III: Revenge of the Sith|20050517|xfSAoBEm9MNBjmlNcDYLvLSMlnq|12A"]],
    ["The Reign of the Empire", "Before the first film", [
      "t251091|Tales of the Empire|20240504|qA28nLteurVboSSzltuyYt1lvlC|",
      "t288055|Tales of the Underworld|20250504|qv1hagzp08cDJF6C04LyJVhcI1x|12",
      "t105971|The Bad Batch|20210504|5mHus672nuinyaE0FtqvD0AddcY|PG",
      "t289219|Maul: Shadow Lord|20260406|fTfLd3s9yBNOzbFHD2aXvwEs93H|12",
      "m348350|Solo: A Star Wars Story|20180515|4oD6VEccFkorEBTEDXtpLAaz0Rl|12A",
      "t92830|Obi-Wan Kenobi|20220526|qJRB789ceLryrLvOKrZqLKr2CGf|12",
      "t83867|Andor|20220921|khZqmwHQicTYoS7Flreb9EddFZC|12",
      "t60554|Star Wars Rebels|20141013|eLrScs6Bs26JMcS8hiZhf7YRROr|PG",
      "m330459|Rogue One: A Star Wars Story|20161214|1zoZ0e2q34FUnT7xuEnGazBFrbL|12A"]],
    ["The Rebellion", "The ones everybody knows", [
      "m11|Star Wars|19770525|fai0rspsNeJCS69wHNjOdWxcI7P|U",
      "m1891|The Empire Strikes Back|19800520|nNAeTmF4CtdSgMDplXTDPOpYzsX|U",
      "m1892|Return of the Jedi|19830525|jQYlydvHm3kUix1f8prMucrplhm|U"]],
    ["The New Republic", "After the Empire", [
      "t82856|The Mandalorian|20191112|sWgBv7LV2PRoQgkxwlibdGXKz1S|PG",
      "t115036|The Book of Boba Fett|20211229|gNbdjDi1HamTCrfvM9JeA94bNi2|12",
      "t114461|Ahsoka|20230822|eiJeWeCAEZAmRppnXHiTWDcCd3Q|12",
      "t202879|Skeleton Crew|20241202|srQbJhLRKoAwRrNN5ga7webPHbC|12",
      "m1228710|The Mandalorian and Grogu|20260520|uwMKWjcNID0D9jjplsjkQS2OrB4|12A"]],
    ["The First Order", "How it ends", [
      "t79093|Star Wars Resistance|20181007|xul6SG8rar3wkHPY8YusUtxcdlZ|PG",
      "m140607|The Force Awakens|20151215|wqnLdwVXoBjKibFRR5U3y0aDUhs|12A",
      "m181808|The Last Jedi|20171213|kOVEVeg59E0wsnXmF9nrh6OmWII|12A",
      "m181812|The Rise of Skywalker|20191218|db32LaOibwEliAmSL2jjDF6oDdj|12A"]]] },
  { id: 'marvel-in-order', name: "Marvel in Order", of: ['marvel'], b: 'mDfJG3LC3Dqb67AZ52x3Z0jU0uB', f: 'o2wYH40zW0JIYiYUTu6L4gsNy7E', eras: [
    ["Before the Avengers", "Wakanda, the war and a billionaire in a cave", [
      "t241388|Eyes of Wakanda|20250801|yuOfb1MgnaGPa4guzV0n1IFYVGN|12",
      "m1771|Captain America: The First Avenger|20110722|vSNxAJTlD0r02V9sPYpOjqDZXUK|12A",
      "m299537|Captain Marvel|20190306|AtsgWhDnHTq68L0lLsUrCnM7TjG|12A",
      "m1726|Iron Man|20080430|78lPtwv72eTNqFW9COBYI0dWDJa|12A",
      "m10138|Iron Man 2|20100428|6WBeq4fCfn7AN0o21W9qNcRF2l9|12A",
      "m1724|The Incredible Hulk|20080612|gKzYx79y0AQTL4UAk1cBQJ3nvrm|12A",
      "m10195|Thor|20110427|prSfAi1xGrhLQNxVSUFh61xQ4Qy|12A",
      "m24428|The Avengers|20120425|RYMX2wcKCBAr24UyPD7xwmjaTn|12A"]],
    ["Heroes Everywhere", "What happened after New York", [
      "m76338|Thor: The Dark World|20131030|wp6OxE4poJ4G7c0U2ZIXasTSMR7|12A",
      "m68721|Iron Man 3|20130418|qhPtAc1TKbMPqNvcdXSOn9Bn7hZ|12A",
      "m100402|Captain America: The Winter Soldier|20140320|tVFRpFw3xTedgPGqxW0AOI8Qhh0|12A",
      "m118340|Guardians of the Galaxy|20140730|r7vmZjiyZw9rpJMQJdXpjgiCOk9|12A",
      "m283995|Guardians of the Galaxy Vol. 2|20170425|y4MBh0EjBlMuOzv9axM4qJlmhzz|12A",
      "t232125|I Am Groot|20220810|3QfQYECgu6DX5UUWCBvv1Fl0BAJ|U",
      "t61889|Daredevil|20150410|QWbPaDxiB6LW2LjASknzYBvjMj|18",
      "t38472|Jessica Jones|20151120|oxnWofiE9fHOgUfs9NJa6nG6NTR|15",
      "m99861|Avengers: Age of Ultron|20150422|4ssDuvEDkSArWEdyBl2X5EHvYKU|12A",
      "m102899|Ant-Man|20150714|rQRnQfUl3kfp78nCWq8Ks04vnq1|12A",
      "t62126|Luke Cage|20160930|yzM1hMB3PUJqbISX0f421b3xOjB|15",
      "t62127|Iron Fist|20170317|4l6KD9HhtD6nCDEfg10Lp6C6zah|18",
      "t62285|The Defenders|20170818|49XzINhH4LFsgz7cx6TOPcHUJUL|15"]],
    ["Falling Out", "The road to Thanos", [
      "m271110|Captain America: Civil War|20160427|rAGiXaUfPzY7CDEyNKUofk3Kw2e|12A",
      "m497698|Black Widow|20210707|ytnhzdwtj0YfC5NVWrrPRGSGZb7|12A",
      "m284054|Black Panther|20180213|uxzzxijgPIY7slzFvMotPv8wjKA|12A",
      "m315635|Spider-Man: Homecoming|20170705|c24sv2weTHPsmDa7jEMN0m2P3RT|12A",
      "t67178|The Punisher|20171117|tM6xqRKXoloH9UchaJEyyRE9O1w|18",
      "m284052|Doctor Strange|20161025|xf8PbyQcR5ucXErmZNzdKR0s8ya|12A",
      "m284053|Thor: Ragnarok|20171024|rzRwTcFvttcN1ZpX2xv4j3tSdJu|12A",
      "m363088|Ant-Man and the Wasp|20180704|cFQEO687n1K6umXbInzocxcnAQz|12A",
      "m299536|Avengers: Infinity War|20180425|7WsyChQLEftFiDOVTGkv3hFpyyt|12A",
      "m299534|Avengers: Endgame|20190424|jtDv3lCnST0fZRvdYFwR5CVwK2x|12"]],
    ["After the Snap", "Time travel, and picking up the pieces", [
      "t84958|Loki|20210609|oJdVHUYrjdS2IqiNztVIP4GPB1p|12",
      "t91363|What If...?|20210811|k9W9SXHjQCUkn9FEsCstrEPkBuM|12",
      "t85271|WandaVision|20210115|glKDfE6btIRcVB5zrjspRIs4r52|12",
      "t88396|The Falcon and the Winter Soldier|20210319|6kbAMLteGO8yyewYau6bJ683sw7|12",
      "m429617|Spider-Man: Far From Home|20190628|4q2NNj4S5dG2RLF9CpXsej7yXl|12A",
      "m566525|Shang-Chi and the Legend of the Ten Rings|20210901|9f2Q0U3IOsLgrI2HkvldwSABZy5|12A",
      "m524434|Eternals|20211103|lFByFSLV5WDJEv3KabbdAF959F2|12A",
      "m634649|Spider-Man: No Way Home|20211215|1g0dhYtq4irTY1GPXvft6k4YLjm|12A",
      "m453395|Doctor Strange in the Multiverse of Madness|20220504|dS7WNjAy8kD3Ad096IlpmKFxzN5|12A",
      "t88329|Hawkeye|20211124|ct5pNE5dDHryHLDnxyZPYcqO1sz|12",
      "t92749|Moon Knight|20220330|x6FsYvt33846IQnDSFxla9j0RX8|12"]],
    ["New Faces", "The next lot", [
      "m505642|Black Panther: Wakanda Forever|20221109|sv1xJUazXeYqALzczSZ3O6nkH75|12A",
      "t122226|Echo|20240109|vFyJH630cF68LohVYjQW49074Sy|15",
      "t92783|She-Hulk: Attorney at Law|20220818|5xz2orV8f0usyrfGNshcoXHmiaV|12",
      "t92782|Ms. Marvel|20220608|3HWWh92kZbD7odwJX7nKmXNZsYo|12",
      "m616037|Thor: Love and Thunder|20220706|pIkRyD18kl4FhoCNQuWxWu5cBLM|12A",
      "t114471|Ironheart|20250624|dOh6MJpdlQhYpLBhzhNQeYGKTZ5|12",
      "m894205|Werewolf by Night|20220925|mvIvNKRIJPPS7WSFarFhOAGIVnU|15",
      "m774752|The Guardians of the Galaxy Holiday Special|20221118|8dqXyslZ2hv49Oiob9UjlGSHSTR|12",
      "m640146|Ant-Man and the Wasp: Quantumania|20230215|14SLpyaZRyld83ERrxbjvD73D6Q|12A",
      "m447365|Guardians of the Galaxy Vol. 3|20230503|r2J02Z2OpNTctfOSN1Ydgii51I3|12A",
      "t114472|Secret Invasion|20230621|3rINdUPSy9AklJg74jWHOyUXuZd|15",
      "m609681|The Marvels|20231108|9GBhzXMFjgcZ3FdR9w3bUMMTps5|12A",
      "m533535|Deadpool & Wolverine|20240724|8cdWjvZQUExUUTzyp4t6EDMubfO|15",
      "t138501|Agatha All Along|20240918|mGsxKwXUjojitRv2E9qMTbxbBRd|12"]],
    ["The Latest", "As far as it goes", [
      "t202555|Daredevil: Born Again|20250304|xDUoAsU8lQHOOoRkFiBuarmACDN|18",
      "m822119|Captain America: Brave New World|20250212|pzIddUEMWhWzfvLI3TwxUG2wGoi|12A",
      "m986056|Thunderbolts*|20250430|hqcexYHbiTBfDIdDWxrxPtVndBX|12A",
      "m617126|The Fantastic 4: First Steps|20250723|nf5qaSEvyYSNeFH0YhSs5EsBLX9|12A",
      "t138505|Marvel Zombies|20250924|mwKj9ERGFXsWot0nXgQ5yMQf9I7|15",
      "t198178|Wonder Man|20260127|2XSHwBHIvIDPpbcH4ntQIItlThG|12",
      "m1439930|The Punisher: One Last Kill|20260512|qQclTgLMDvGBuUBFGHRipxkEwWR|18",
      "m969681|Spider-Man: Brand New Day|20260731|bjiS5ipwxb9JFy3XRRN4OAilSeX|12A",
      "t213375|VisionQuest|20261013|WGyAyBPncfuu8MZhLY9RtfZPM0|12",
      "m1003596|Avengers: Doomsday|20261218|hMotqODyfCeyKCgZSrjAskZ10zt|12A"]]] },
  { id: 'wizarding-world-in-order', name: "Harry Potter in Order", of: ['s1241', 's435259'], b: 'hziiv14OpD73u9gAak4XDDfBKa2', f: 'hziiv14OpD73u9gAak4XDDfBKa2', eras: [
    ["Before Harry", "Newt Scamander, decades earlier", [
      "m259316|Fantastic Beasts and Where to Find Them|20161116|h6NYfVUyM6CDURtZSnBpz647Ldd|12A",
      "m338952|Fantastic Beasts: The Crimes of Grindelwald|20181114|fMMrl8fD9gRCFJvsx0SuFwkEOop|12A",
      "m338953|Fantastic Beasts: The Secrets of Dumbledore|20220406|3c5GNLB4yRSLBby0trHoA1DSQxQ|12A"]],
    ["The Hogwarts Years", "All eight films", [
      "m671|Harry Potter and the Philosopher’s Stone|20011116|wuMc08IPKEatf9rnMNXvIDxqP4W|PG",
      "m672|Harry Potter and the Chamber of Secrets|20021113|sdEOH0992YZ0QSxgXNIGLq1ToUi|PG",
      "m673|Harry Potter and the Prisoner of Azkaban|20040531|aWxwnYoe8p2d2fcxOqtvAtJ72Rw|PG",
      "m674|Harry Potter and the Goblet of Fire|20051116|fECBtHlr0RB3foNHDiCBXeg9Bv9|12A",
      "m675|Harry Potter and the Order of the Phoenix|20070708|5aOyriWkPec0zUDxmHFP9qMmBaj|12A",
      "m767|Harry Potter and the Half-Blood Prince|20090715|z7uo9zmQdQwU5ZJHFpv2Upl30i1|12A",
      "m12444|Harry Potter and the Deathly Hallows: Part 1|20101117|iGoXIpQb7Pot00EEdwpwPajheZ5|12A",
      "m12445|Harry Potter and the Deathly Hallows: Part 2|20110712|c54HpQmuwXjHq2C9wmoACjxoom3|12A"]],
    ["The New Series", "The books again, from the start", [
      "t224377|Harry Potter|20261225|zqhAvZvEQ51ocWegraztkwAEucN|12"]]] },
  { id: 'middle-earth-in-order', name: "Middle-earth in Order", of: ['s119', 's121938'], b: 'ctiw6FZK4N36LmkjSklWEbuvlq9', f: 'z51Wzj94hvAIsWfknifKTqKJRwp', eras: [
    ["Long, Long Before", "The rings are made, and Rohan’s at war", [
      "t84773|The Lord of the Rings: The Rings of Power|20220901|bMXWXKM9ydUmMTNvDnYo9QtCBRt|15",
      "m839033|The Lord of the Rings: The War of the Rohirrim|20241205|23WCoDo6wzBfzbX7BGTNwVUqZfi|12A"]],
    ["The Hobbit", "Bilbo’s adventure", [
      "m49051|The Hobbit: An Unexpected Journey|20121212|yHA9Fc37VmpUA5UncTxxo3rTGVA|12A",
      "m57158|The Hobbit: The Desolation of Smaug|20131211|xQYiXsheRCDBA39DOrmaw1aSpbk|12A",
      "m122917|The Hobbit: The Battle of the Five Armies|20141210|xT98tLqatZPQApyRmlPL12LtiWp|12A"]],
    ["The Lord of the Rings", "Frodo’s turn", [
      "m120|The Lord of the Rings: The Fellowship of the Ring|20011218|6oom5QYQ2yQTMJIbnvbkBL9cHo6|PG",
      "m121|The Lord of the Rings: The Two Towers|20021218|5VTN0pR8gcqV3EPUHHfMGnJYN9L|12A",
      "m122|The Lord of the Rings: The Return of the King|20031217|rCzpDGLbOoPwLjy3OAm5NUPOTrC|12A"]]] },
  { id: 'x-men-in-order', name: "X-Men in Order", of: ['s748'], b: '3czpqXzFy5UcNuD1AubecRLWkwD', f: '', eras: [
    ["The Early Years", "From the sixties to the nineties", [
      "m49538|X-Men: First Class|20110601|hNEokmUke0dazoBhttFN0o3L7Xv|12A",
      "m127585|X-Men: Days of Future Past|20140515|tYfijzolzgoMOtegh1Y7j2Enorg|12A",
      "m2080|X-Men Origins: Wolverine|20090428|yj8LbTju1p7CUJg7US2unSBk33s|12A",
      "m246655|X-Men: Apocalypse|20160518|ikA8UhYdTGpqbatFa93nIf6noSr|12A",
      "m320288|Dark Phoenix|20190605|cCTJPelKGLhALq3r51A9uMonxKj|12A"]],
    ["The Originals", "The first three, and after", [
      "m36657|X-Men|20000713|bRDAc4GogyS9ci3ow7UnInOcriN|12",
      "m36658|X2|20030427|bst4alFUXCxISwdRUKSMhhkrX1M|12A",
      "m36668|X-Men: The Last Stand|20060524|a2xicU8DpKtRizOHjQLC1JyCSRS|12A",
      "m76170|The Wolverine|20130724|t2wVAcoRlKvEIVSbiYDb8d0QqqS|12A"]],
    ["The Odd Ones Out", "Mutants on their own terms", [
      "m340102|The New Mutants|20200826|xiDGcXJTvu1lazFRYip6g1eLt9c|15",
      "m293660|Deadpool|20160209|3E53WEZJqP6aM84D8CckXx4pIHw|15",
      "m383498|Deadpool 2|20180515|gyfPKfFYcVW54MoqhYlwwDDIfJR|15"]],
    ["Logan", "Bring tissues. Then a laugh", [
      "m263115|Logan|20170228|fnbjcRDYn6YviCcePDnGdyAkYsB|15",
      "m533535|Deadpool & Wolverine|20240724|8cdWjvZQUExUUTzyp4t6EDMubfO|15"]]] },
  { id: 'alien-and-predator-in-order', name: "Alien and Predator in Order", of: ['s8091', 's399', 's115762'], b: 'gZbcm1ADEXuxs1TsBVOBdk4heGI', f: '', eras: [
    ["Hunting on Earth", "Vikings to the present day", [
      "m1376434|Predator: Killer of Killers|20250605|2XDQa6EmFHSA37j1t0w88vpWqj9|18",
      "m766507|Prey|20220805|2FKjLRt7oK1bRRIrxgWmthbBdFh|15",
      "m106|Predator|19870612|k3mW4qfJo6SKqe6laRyNGnbB9n5|18",
      "m169|Predator 2|19901121|83X4VwY9sdSJykskmsplIVG0a4h|18",
      "m395|AVP: Alien vs. Predator|20040812|2DKoPom57PVtJWcJlq7bS7JpahU|15",
      "m440|Aliens vs Predator: Requiem|20071225|5iTwPDNtvK6ZZF607BHBbU3HO0B|15",
      "m34851|Predators|20100707|wdniP8NDaJIydi1hMxhpbJMUfr6|15",
      "m346910|The Predator|20180905|a3eWGF6YPF7No5Rbtjc8QpDvz7l|15"]],
    ["Before Ripley", "What the company was up to", [
      "m70981|Prometheus|20120530|twTmUKjBBOs9y9ifsKpWbcGOQIz|15",
      "m126889|Alien: Covenant|20170509|zecMELPbU5YMQpC81Z8ImaaXuf9|15",
      "t157239|Alien: Earth|20250812|yueXS3q8BtoWekcHOATFHicLl3e|15"]],
    ["Ripley’s Time", "In space, no one can hear you", [
      "m348|Alien|19790525|vfrQk5IPloGg1v9Rzbh2Eg3VGyM|15",
      "m945961|Alien: Romulus|20240813|2uSWRTtCG336nuBiG8jOTEUKSy8|15",
      "m679|Aliens|19860718|r1x5JGpyqZU8PYhbs4UcrO1Xb6x|15",
      "m8077|Alien³|19920522|xh5wI0UoW7DfS1IyLy3d2CgrCEP|18"]],
    ["The Far Future", "Centuries later", [
      "m8078|Alien Resurrection|19971112|9aRDMlU5Zwpysilm0WCWzU2PCFv|18",
      "m1242898|Predator: Badlands|20251105|pHpq9yNUIo6aDoCXEBzjSolywgz|12A"]]] },
  { id: 'planet-of-the-apes-in-order', name: "Planet of the Apes in Order", of: ['s173710', 's1709'], b: '6cCF0KMUO2QmrVsQFujkQduREXX', f: '', eras: [
    ["Caesar’s Story", "And what came after", [
      "m61791|Rise of the Planet of the Apes|20110803|oqA45qMyyo1TtrnVEBKxqmTPhbN|12A",
      "m119450|Dawn of the Planet of the Apes|20140708|mSmAc9G25fhOHH45SLEeagR0qi7|12A",
      "m281338|War for the Planet of the Apes|20170711|3vYhLLxrTtZLysXtIWktmd57Snv|12A",
      "m653346|Kingdom of the Planet of the Apes|20240508|gKkl37BQuKTanygYQG1pyYgLVgf|12A"]],
    ["The Originals", "A story of their own, in the order it happens", [
      "m1687|Escape from the Planet of the Apes|19710520|vqD7qjBRizY7sPVIHbFRUZwgEXL|PG",
      "m1688|Conquest of the Planet of the Apes|19720629|tzKZRY2opw5MruSkevffgT5ocun|15",
      "m1705|Battle for the Planet of the Apes|19730615|dP5dYjLp5p2CG103cJMio4Nj29d|12",
      "m871|Planet of the Apes|19680207|2r9iKnlSYEk4daQadsXfcjHfIjQ|PG",
      "m1685|Beneath the Planet of the Apes|19700423|szHCeYwi4ubewuYnlnz0YGqWnQC|15"]],
    ["On Its Own", "Tim Burton’s go at it", [
      "m869|Planet of the Apes|20010726|3ZWsuP5rExMSji7erxnb1P5SK6F|12"]]] },
  { id: 'fast-and-furious-in-order', name: "Fast & Furious in Order", of: ['s9485'], b: 'ehzI1mVcnHqB58NqPyQwpMqcVoz', f: '', eras: [
    ["Street Racing", "When it was about cars", [
      "m9799|The Fast and the Furious|20010622|gqY0ITBgT7A82poL9jv851qdnIb|12A",
      "m584|2 Fast 2 Furious|20030605|6nDZExrDKIXvSAghsFKVFRVJuSf|12A",
      "m13804|Fast & Furious|20090402|lUtVoRukW7WNtUySwd8hWlByBds|12A"]],
    ["One Last Job", "The first of many", [
      "m51497|Fast Five|20110420|gEfQjjQwY7fh5bI4GlG0RrBu7Pz|12A",
      "m82992|Fast & Furious 6|20130521|thSmnRdrzPBBospIOJjLZBReqzo|12A",
      "m9615|The Fast and the Furious: Tokyo Drift|20060603|46xqGOwHbh2TH2avWSw3SMXph4E|12A",
      "m168259|Furious 7|20150401|wurKlC3VKUgcfsn0K51MJYEleS2|12A"]],
    ["Saving the World", "Physics need not apply", [
      "m337339|The Fate of the Furious|20170412|dImWM7GJqryWJO9LHa3XQ8DD5NH|12A",
      "m384018|Fast & Furious Presents: Hobbs & Shaw|20190731|qRyy2UmjC5ur9bDi3kpNNRCc5nc|12A",
      "m385128|F9|20210519|deEmLILTPejEb6OGsXRJ5MCvyDW|12A",
      "m385687|Fast X|20230517|fiVW06jE7z9YnO4trhaMEdclSiC|12A"]]] },
  { id: 'jurassic-park-in-order', name: "Jurassic Park in Order", of: ['s328'], b: 'dF6FjTZzRTENfB4R17HDN20jLT2', f: 'A4rYaPdzgocCjQ0n9LUSYUxyvpS', eras: [
    ["Jurassic Park", "Life finds a way", [
      "m329|Jurassic Park|19930611|oU7Oq2kFAAlGqbU4VoAE36g4hoI|12A",
      "m330|The Lost World: Jurassic Park|19970523|s4RkAQWI9hgzctXgNFos8sJUnXJ|PG",
      "m331|Jurassic Park III|20010718|oQXj4NUfS3r3gHXtDOzcJgj1lLc|PG"]],
    ["Jurassic World", "They opened it anyway", [
      "m135397|Jurassic World|20150606|bkXjL03yWPmiuFqxWEp4zSYVZBY|12A",
      "t93741|Jurassic World Camp Cretaceous|20200918|pwte1p4ZySI1qAVSVdSTRKjuIAa|PG",
      "m351286|Jurassic World: Fallen Kingdom|20180606|x2Us3jR6ToMJjbcPbLimYoxf6xr|12A",
      "t237512|Jurassic World: Chaos Theory|20240524|c2Od0cY2IeayDj5osUxZSAD1QK|PG",
      "m507086|Jurassic World Dominion|20220601|jbAvCACjLf1ZG0unB2tdmx5HAf1|12A",
      "m1234821|Jurassic World Rebirth|20250623|1RICxzeoNCAO5NpcRMIgg1XT6fm|12A"]]] },
  { id: 'the-conjuring-in-order', name: "The Conjuring in Order", of: ['s313086'], b: 'ecKQlAEG95k62SMGhvX83oEqANK', f: '', eras: [
    ["The Fifties", "A nun and a doll", [
      "m439079|The Nun|20180905|sFC1ElvoKGdHJIWRpNB3xWJ9lJA|15",
      "m396422|Annabelle: Creation|20170803|tb86j8jVCVsdZnzf8I6cIi65IeM|15",
      "m968051|The Nun II|20230906|5gzzkR7y3hnY8AD1wXjCnVlHba5|15"]],
    ["The Warrens’ Busy Years", "1967 to 1977", [
      "m250546|Annabelle|20141001|uXygZAPNsnCkzpZAa0UpRjgK5Mg|15",
      "m138843|The Conjuring|20130718|wVYREutTvI2tmxr6ujrHT704wGF|15",
      "m521029|Annabelle Comes Home|20190626|qFjtLOeVl4jpzPUhp4cl4ieANHY|15",
      "m480414|The Curse of La Llorona|20190417|hETrPpoKs6BwoilK64YJ7Z5GcRT|15",
      "m259693|The Conjuring 2|20160608|zEqyD0SBt6HL7W9JQoWwtd5Do1T|15"]],
    ["The Eighties", "The last cases", [
      "m423108|The Conjuring: The Devil Made Me Do It|20210525|xbSuFiJbbBWCkyCCKIMfuDCA4yV|15",
      "m1038392|The Conjuring: Last Rites|20250903|byWgphT74ClOVa8EOGzYDkl8DVL|15"]]] }
] };
