---
name: "travel-itinerary-sheet"
description: "Plan a self-guided trip in the spreadsheet of the travel app 旅遊錢錢助手: itinerary, places to visit, restaurant and activity lists, hotel comparison, travel-time table. Use when the user wants to plan or change a trip that was opened in that app, find or compare hotels, restaurants, activities or attractions for it, or look up travel times between its places."
---

# Trip planning for 旅遊錢錢助手

The app (https://kingdom84521.github.io/trip-money-helper/) shows the itinerary on the phone and guides the group through each day. This skill fills the spreadsheet of a trip that already exists in the app: the itinerary tab that the app reads, plus tabs that help the group decide, such as 「想去的地方」 and several alternative itineraries (「行程 A」「行程 B」「行程 C」...).

**The app creates the spreadsheet. Never create one, copy one or use another file**, even when asked: the app would not read it. Everything goes into tabs of that one file.

The sheet content stays in Traditional Chinese (tab names, headers, notes).

The variant tabs follow the layout and the level of detail of this example. Only read it: https://docs.google.com/spreadsheets/d/1OhHo53G-2PlA6uwJTDtXS8q2k8Wdt3Kps6VzhpKbfPo/edit

Three parts can run on their own, at any point: "Hotel search", "Restaurant and activity lists" and "Travel-time table".

Whenever you open a spreadsheet that already has a 「移動時間表」 tab, do the version check described in "Travel-time table" first.

For shared expenses (who paid, who owes whom), use the `expense-split-sheet` skill. Never add expense tabs of your own.

**One change updates everything linked to it, in the same turn, without asking.** Adding, renaming or removing a place, hotel or itinerary tab also means updating the travel-time table, the version string, the itinerary tabs and every list that shows it. Before deleting a tab or a column, find the formulas that read it and replace them first, then check that no #REF! or 「還沒查」 is left.

The work has four phases. **Confirm each phase with the user before moving to the next.** Never produce the whole itinerary in one go.

1. Interview: collect everything needed for planning
2. Recommend attractions based on the travel strategy; the user picks
3. Build the 「想去的地方」 (places to visit) tab
4. Propose several itinerary variants, confirm their skeletons, then build one 「行程 X」 tab per variant

---

## Which spreadsheet

This skill is the same for every trip. The user says which trip it is by pasting the prompt from the app (「設定」 > 「用 AI 幫忙」 > 「這一團的提示詞」), which holds the link.

- No link in the conversation: ask for that prompt. Only the person who set up the trip can see it.
- No trip yet: ask the user to open one in the app first, then to paste the prompt. Questions about the trip can be discussed meanwhile, but write nothing to any other file.
- The user already has an itinerary somewhere else: use it as the answers to Phase 1, look up what the app needs and it lacks (stations, changes, times), and write the complete days into the app's spreadsheet. Do not copy incomplete rows.

Ask at the same time for everything the whole job needs, so that nobody has to come back for a second permission:

- 「編輯者」 access to that spreadsheet for the Google account you are connected to
- a browser for official timetables, Google Maps times and booking sites, and which browser may be used
- whether existing rows may be changed, or only empty ones filled

Then open the link and read the tab names and the header rows before writing. If it cannot be opened or edited, say which permission is missing. If you have no way to write to Google Sheets at all, give the rows as tab-separated text in the column order of that tab, ready to paste. If neither 「行程」 nor 「分帳行程」 has the columns below or day blocks, it is the wrong file: say so and ask for the prompt again.

### The itinerary tab that the app reads

Exception: if the 「行程」 tab is already laid out in day blocks (「第N天 (MM/DD)」 with a three-level header), that spreadsheet is older than the app, which still reads it. Keep the day blocks and write the days in the format of the variant tabs. Otherwise:

Write settled days here, in this format. Do not add day blocks, merged headers or extra columns to this tab. "How to lay out a day" in Phase 4 says which points to write: every station, change and taxi stop is its own row.

- The tab is 「行程」. A shared trip that did not start as a trip of one person has 「分帳行程」 instead; use whichever exists. One row is one point, in order, with these columns: 日期, 時間, 地點, 待幾小時, 怎麼去下一站, 要幾分鐘, 備註, 雨天備案, 地圖, 查班次. 「行程」 also has 座標.
- 日期: on every row, as `2027/2/22`. 時間: as `9:06`, empty when not decided. Rows without 日期 or 地點 are ignored by the app.
- 地點: stations and stops end with a space and the type in brackets, e.g. 「本町 M18 (地鐵站)」, 「大滝上駐車場 (停車場)」. Put 「休息」 in the name of a stop that is only a rest.
- 待幾小時: a number such as 1.5, empty for stations. 要幾分鐘: minutes to the next row.
- 怎麼去下一站: 步行, 地鐵/捷運, 電車, 公車/巴士, 計程車, 轉車, 開車, 逗留後回原地 or 還沒決定.
- 地圖 and 查班次: full addresses, not text with a link behind it.
- 座標: leave it empty. The app looks every point up on Google Maps from 地圖, or from the name when 地圖 is empty, so make every 地圖 address point at the exact place, with the city in the search text.
- A shared trip also has a hidden tab 「時刻表」. Fill it as described in 「Whole-day timetables」. A trip of one person has no such tab, and the app does not read one.
- Add the other tabs of this skill, such as 「想去的地方」 and 「移動時間表」, to the same spreadsheet. The app only reads 「想去的餐廳」 and 「想去的活動」 of them, and ignores the rest.
- Never delete, rename or rearrange the app's own tabs, and never touch the hidden columns 「網站代號」 and 「網站備份」.
- In a shared trip, hidden tabs whose names start with 「資料_」 hold the records of the app, and 「分帳消費」, 「分帳付款」, 「分帳還錢」, 「分帳結果」 and the members in 「分帳設定」 only show them through formulas. Leave all of them alone, and keep the hidden tabs hidden. To add expenses, follow the `expense-split-sheet` skill, which the user can copy from the same page of the app.

When done, tell the user to open the trip in the app: it reads the spreadsheet about every minute. Days are locked one by one in the app once they are settled; if a day that is already locked was changed, the app asks the organiser whether to switch to the new version.

## Rules for asking questions

- Put the full context into every question so the user never has to scroll back.
- No English abbreviations or acronyms in questions (write "international driving permit" in full, not IDP).
- Whenever possible, offer 2-4 candidate options for the user to pick or edit instead of open-ended questions. If you have a tool for tappable choices, use it.
- Ask one round at a time (max 4 questions). Don't trickle questions one by one.
- If data can't be obtained (page won't load, opening hours not found), don't guess. List what is missing and ask the user for help, gathering everything needed in a single request.

---

## Phase 1: Interview

Three rounds. Anything already known from the conversation or memory should not be asked again; state it and ask the user to confirm.

### Round 1: Trip basics

- Destination (city or region); any inter-city moves (e.g. Osaka + Kyoto)
- Dates and number of days; outbound/return flight arrival/departure times and airports
- Number of travelers and composition (elderly, children, people with limited mobility)
- Accommodation: booked or not? If booked, which hotel and how many nights; whether hotels change between cities. If not booked, offer the "Hotel search" part

### Round 2: Travel strategy (most important; drives everything after)

**Transport mode** - ask the user's preference first, then explain the trade-offs:

| Option | Good for | Must verify |
|---|---|---|
| Self-drive | Suburbs, scattered attractions, sparse public transit | Whether anyone can drive; whether the license is valid at the destination (e.g. a Taiwanese license needs a Japanese translation in Japan); parking costs and city traffic |
| Train/subway-centric | Dense city attractions | Whether to buy a rail pass; how to move luggage |
| Mixed (transit in the city, rent a car for one day) | Only a few remote attractions | Car pickup/return locations for the rental day |
| Chartered car / taxi to fill gaps | Spots served by an hourly bus | Budget |

**Priority when moving between places** (have the user rank them or pick a primary one):

- Fastest arrival
- Fewest transfers
- Cheapest
- Least walking
- Scenic route

**Other strategy questions**:

- What time to leave each morning and be back at the hotel each night
- Pace: roughly how many main attractions per day (offer options like "2-3, take it slow / 4-5 / as many as possible")
- Budget level (ask the level only; never proactively suggest cutting travel spending)
- Rain backups: tell the user the itinerary tab has a 「雨天備案」 column and the rules below (see Phase 4 「雨天備案」 column); ask only whether they want it this trip

### Round 3: Interests

- Preferred categories (food, markets, temples/shrines, nature, shopping, anime/arcades, night views... offer as multi-select)
- Places already decided (must-go list)
- Categories to avoid
- Food: must-eat items, restaurants needing reservations, dietary restrictions
- Which sources the group trusts. For a Taiwanese group, default to well-known Taiwanese YouTubers and blogs, because people choose faster when they recognise the source

After the interview, send back the consolidated "trip conditions and strategy" as a paragraph of complete sentences for the user to confirm.

---

## Phase 2: Recommend attractions

1. Use web search to find candidates based on destination, strategy and interests. **Actually verify every attraction**:
   - Opening hours and closed days, checked against the travel dates (New Year holidays, temporary closures, seasonal closures). Google Maps shows the hours of the current week only: around holidays its closed days are not the regular ones. Take regular closed days from the official site or, in Japan, Tabelog
   - Whether reservations are needed; admission price
   - Rough travel time from the accommodation using the chosen transport mode
2. For each candidate give: a photo (show via image search), a one-sentence intro, suggested visit duration, why it's recommended for this user (tie it to their interests or strategy), and 1-2 links to popular videos or articles from the sources the group trusts.
3. If an attraction conflicts with the strategy (e.g. train chosen, but the spot is only reachable by car), say so explicitly and offer an alternative.
4. Apply the same verification to must-go places and raise any problems.
5. When the group hasn't settled on places, all verified candidates may go into 「想去的地點」 and each variant later draws its own subset. Otherwise, let the user select which attractions go into 「想去的地方」.

---

## Phase 3: 「想去的地方」 tab

Before writing to Google Sheets, read the instructions of your own Google Sheets tool or skill, if you have one.

Add the tab to the app's spreadsheet and build the headers and formatting yourself.

### Columns (header text in Chinese as shown)

| Header | Content |
|---|---|
| 想去的景點 | Name (Chinese + local original name) |
| 照片 | `=IMAGE("image URL")` |
| 區域 | Area or nearest station |
| 類型 | Food / temple / shopping ... |
| 簡介 | One or two complete sentences in Chinese |
| 建議停留時間 | Hours |
| 營業時間與公休 | Include the date the info was checked |
| 部落格介紹 | 1-2 links (separate multiple links with line breaks) |
| 地圖連結 | Google Maps link |
| 排入第幾天 | Filled in after Phase 4, per variant (e.g. 「方案A 第2天／方案B 第3天」) |

### Photo feasibility and fallback

- `=IMAGE()` needs a URL pointing directly to an image file; a web page URL won't render.
- Prefer image URLs from Wikimedia Commons or the attraction's official site (less likely to break or block hotlinking).
- After writing, check that each photo actually renders. For any that are hotlink-blocked or fail, put the text 「照片連結」 with a hyperlink in the photo cell instead. Never leave it blank or show a wrong image.
- Adjust the row height of the photo column so images are clearly visible.

### Map links

Use `https://www.google.com/maps/search/?api=1&query={name}&query_place_id={place_id}`. Get place_id from a map search tool if you have one; otherwise use query only.

Ask the user to review the tab before starting Phase 4.

---

## Phase 4: Itinerary variants, one 「行程 X」 tab each

### Propose variants first

- Build 2-4 variants, each a complete day-by-day plan, that differ in a meaningful direction (e.g. "all the classics at off-peak times" / "seasonal and local, fewest tourists" / "built around a special event"). Variants that differ only in order are not worth a tab.
- Present one comparison table (rows = dates, columns = variants), mark the days all variants share, and state in one sentence what each variant prioritizes and what it gives up.
- Every variant must satisfy the Phase 1 strategy and the verified constraints (closed days, event-day crowds, public holidays).
- Confirm the set of variants with the user before building any tab.
- Then build all variant tabs and deliver them together, so the group decides from the finished plans rather than confirming day by day.

### Staged detail

- Stage 1 (before the group picks): fill each variant with places, time slots, stay times, 特色介紹 and 雨天備案. Write 「待選定方案後排」 in the transport columns.
- Stage 2 (as soon as any day is settled, whether by picking a variant or by deciding days in conversation): write that day in full, with every point on the way as its own row, per "How to lay out a day". Before writing, open the example spreadsheet and read its 「行程」 tab again, and match its level of detail. A settled day is never written as attractions only.
- Settled days go into the tab that the app reads, in the app's format (see "The itinerary tab that the app reads"): no 「方案特色」, no 「特色介紹」. Days that are not settled hold only the hotel and flights there.

### 「方案特色」 and 「特色介紹」 are required on variant tabs

Whenever the itinerary is delivered as several variants for a group to choose from (not one fixed plan), every variant tab must include:

- A 「方案特色」 area above the first day block: a catchy headline, then 2-4 sentences selling the variant in an enthusiastic travel-agency tone (旅行社推銷口氣), who it suits, and honestly what it gives up compared with the other variants.
- A 「特色介紹」 column placed before 備註: 1-2 sentences per place in the same sales tone. Transfer and accommodation rows may stay blank.
- The tone may sell, but every fact in it (hours, prices, numbers of trees, events, crowd timing) must come from the Phase 2 verification. Never invent a fact to make the pitch stronger.

### Format of a variant tab (follow the example)

Each day is one block:

- Row 1: 「第N天 (MM/DD)」, merged across A:J (the template's A:I plus the extra 「雨天備案」 column)
- Rows 2-4: three-level header - 預估抵達時間點 | 地點 | 最短逗留時間 | 前往下一個地點 (方法 / 預估時間 (小時 / 分鐘)) | 相關資料 | 地點連結 | 備註 | 雨天備案; merges identical to the template, with 雨天備案 added as the last column (merged vertically across the three header rows)
- Then one row per place; the last row is the accommodation with stay time 「逗留至該天結束」
- No blank row between days (same as template)

### 「雨天備案」 column

The template has no rain-backup column; always add 「雨天備案」 as the last column of the itinerary tab (after 備註). Rules:

- Only places that are mainly outdoors get a backup (parks, bamboo groves, mountain trails, outdoor markets, plum or cherry gardens). Indoor places and transfer rows stay blank.
- Prefer an interesting backup, not just "a café nearby": something the user would actually enjoy, matching their interests.
- The backup must let the group rejoin the original plan seamlessly when the rain stops. Write all three parts in the cell:
  1. Backup place and what to do there
  2. How to get there from the original row's location (method and time)
  3. Rejoin point: which row of the original plan to go back to, and the latest time to leave the backup so the following rows' times still hold
- If no backup can rejoin the original plan without breaking the rest of the day, leave the cell blank. Never write a backup that can't rejoin.
- Verify the backup like any other place: open on that date and at that time, reservation needs, travel time.

### How to lay out a day

- **Every point the group passes gets its own row, in order.** Never merge a journey into one row such as 「電車 42 分鐘」. Between two attractions that means:
  1. The attraction or hotel: method 「步行」 and the walking minutes to the first station
  2. Each boarding station: name, station number and type, e.g. 「本町 M18 (地鐵站)」「大阪梅田 HK01 (電車站)」「箕面萱野 (公車站)」, stay 「不逗留」
  3. Each station where they get off
  4. Each change: the arrival station with method 「轉車」 (same station) or 「步行」 (a different station, such as 梅田 to 大阪梅田), then the next boarding station as another row
  5. Taxi: the place to get in, e.g. 「箕面站前 (計程車站)」, and the place it stops, e.g. 「大滝上駐車場 (停車場)」, as two rows
  6. The walk from the last stop to the destination
- The method names are the template's: 步行, 地鐵/捷運, 電車, 公車/巴士, 計程車, 轉車, 逗留後回原地.
- In 備註 of each boarding row write line (and train type), platform, direction, operator and fare, e.g. 「御堂筋線, 2號月台, 箕面萱野方面, OsakaMetro, 190円」. In 備註 of a taxi row write what to tell the driver, the number of cars and the fare.
- Get these from the real timetable for the travel date and time: the detail view of a Google Maps public transport route gives stations, station numbers, platforms, directions and times; check them against the operator's own route search. The time in a boarding row is the real departure time. For several routes, use the small-window method in "Looking up many pairs", with `det()`.
- Station, stop and taxi rows are not places to visit. Keep them out of the place list of 「移動時間表」 by the type in brackets at the end of the name.
- For a place visited and then left by the same route, set the transport method to 「逗留後回原地」 with time 0.
- Choose transport per the Phase 1 strategy and priority order. If a leg sacrifices a lot of time for the strategy, explain in 備註 and offer the other way.
- **相關資料** holds transit lookup links: prefer the operator's official route search or timetable; otherwise a Google Maps directions link `https://www.google.com/maps/dir/?api=1&origin=...&destination=...&travelmode=transit` (use driving for self-drive).
- **Compute 預估抵達時間點 with per-row formulas**: next row = previous arrival + stay time + travel time. Do not use ARRAYFORMULA.
  - Store stay time as a number of hours, displayed with custom format `[=0]"不逗留";General" 小時"` so formulas can calculate.
  - Format times as `AM/PM hh:mm`; with a Chinese locale this renders as 「上午 07:30」. If it doesn't render correctly, fill in text instead and mention it in the report.
  - Rows with a fixed time (restaurant reservation, opening time, a specific departure) get a hard-coded time instead of a formula, with the reason in 備註 (e.g. 「預約 18:00」). If the preceding leg would arrive late, flag it in the report.

### Whole-day timetables: hidden tab 「時刻表」

Whenever a settled day uses public transport, also look up the complete timetable of that date for every ride in it (each boarding station to the station where the group gets off), without being asked. The travel website and anyone replanning on the day use it to find the next departure when the plan runs late.

- Store it in one tab named 「時刻表」 and hide the tab. Columns, in this order: 日期, 起站, 終站, 路線, 車種, 搭幾分鐘, 出發時間, 資料來源, 查證日期.
- One row per date, ride and train type. If two train types make the same ride with different minutes (急行 and 普通), write two rows. Write the way back as its own row.
- 日期 is text such as 「2027-02-21」. 起站 and 終站 are the same name and number as in the 「行程」 rows, without the type in brackets, e.g. 「本町 M18」; if they differ, the ride cannot be matched.
- 出發時間 is one text cell: hours joined with "|", minutes with spaces, e.g. 「9:03 07 11|10:00 05」. Departures after midnight continue as hour 24, 25. Write the cell as text so that Sheets does not turn it into a time.
- Choose the weekday or the Saturday and holiday table by the travel date, and check that date for national holidays and special event timetables.
- Use only the operator's own official timetable page or file. Do not copy from sites whose terms forbid it, such as Yahoo! 路線情報. Keep only the trains that stop at the 終站.
- If the operator has not published the timetable for that date yet, store the current one, write that in 資料來源, and tell the user it must be checked again before the trip.
- After writing, read the tab back: the number of departures and the sum of all minutes must equal the source, times must be in ascending order, and every boarding row of 「行程」 must find its departure in the matching row. If one does not, correct the 「行程」 row.
- When a settled day changes, update its rows in 「時刻表」 in the same round.
- In 「行程」, put 「休息」 in the brackets of a hotel or café row that is only a rest, e.g. 「飯店名（休息）」. Those rows are shortened first when the group is late.

### Feasibility check after each day

Check each item; for any problem, include a fix and a fallback path:

- Walk through the day row by row: for each row, the next row is where the group physically is after that one method. If a station, a change, a taxi stop or a walk is missing in between, add it
- Each place is open at the arrival time and not on its closed day
- Infrequent buses and last trains: write the alternative if missed (next departure time, approximate taxi cost)
- Meals fall in reasonable time slots; popular places may need queuing or reservations
- Total walking and transit time fits the user's pace
- Return-to-hotel time doesn't exceed the user's limit
- 「雨天備案」 cells follow the rules above: only outdoor places, each backup verified, and each one can rejoin the original plan in time (otherwise blank)

For a single fixed plan, report each day's plan and check results and write it after confirmation. For variants, deliver all tabs together (stage 1), and run the full check on the chosen variant in stage 2.

After all variants are done, fill in 「排入第幾天」 in 「想去的地方」, for every variant, and list attractions that didn't make it into any variant so the user knows.

---

## Hotel search

Use this when the group needs hotels chosen or compared. A hotel suggested by a travel agency or a companion goes through exactly the same checks as one you found.

### 1. Collect the needs

- Read what the user already pasted before asking anything. Collect: check-in and check-out dates per city, number of people and how they split into rooms, budget (does it include flights? is it a hard limit?), star rating, bath or hot spring, style, room size, age of the hotel, station distance, review expectations.
- Mark each need as 必要 (a miss excludes the hotel) or 希望 (used to compare). Ask only when this is unclear.
- Separate a lasting need from a one-off search instruction. "Don't repeat the agency's hotels" means "find others this time"; those hotels still belong in the comparison.
- Turn every need into something measurable (score, square metres, year, walking minutes, price per person per night) or into tags. Say which thresholds are your own provisional choice.

### 2. Search

- Use a browser on the booking site the user prefers (ask once if unknown), with the real dates, number of people and number of rooms. A price for one room or for other dates is not usable.
- Search each city separately and widely: filter by star and facility, by area, and by hotel name. Aim for a real choice in every city, and a mix of star levels if the group wants one.
- Skip areas that only make sense for an attraction the group is not visiting.
- Note for each hotel: total price for the whole party and all nights in that city, the room type that price is for, room size, whether twin beds or one shared bed, refundable or not and until when. The cheapest price is often one small double bed; note the proper twin price too.
- Get the site's official short share link by using its share button.

### 3. Verify

- Check ratings outside the booking site (Google at least) and read recent low reviews for concrete complaints.
- Do not trust facility tags or blogs for a 必要 need. Find the primary source. For natural hot springs in Japan, the city's published list of facilities licensed to use hot-spring water settles it (Osaka City and Kyoto City publish one). A large bath, an artificial carbonated bath, or a hot spring in another building does not count. For hotels opened after the list was published or outside the city, use the hotel's own facility page.
- Every hotel must end with a definite answer for every need. Never write 「未能證實」 or 「未確認」 in the result: keep looking, or ask the user for help. If a rating truly does not exist, write 「無評分」.
- If no hotel meets a combination of needs, say so plainly and give the realistic trade-offs. Do not fill the list with hotels that miss a 必要 need.

### 4. Write the hotel tabs

**「住宿需求」** is the only place where conditions are edited:
- Trip conditions (people, budget, flight cost, nights) as editable numbers.
- One row per need: importance, green condition, yellow condition, how it is judged. Every condition cell holds a real value, never a description such as 「只有其中幾個」.
- At the bottom: one dropdown per city for the hotel used in the itinerary calculation, and the extra minutes to add in the early morning.

**「飯店評估」**: one row per hotel, one column per need, including excluded, agency and companion hotels.
- Put the actual value in each cell and show whether it meets the need with the background colour: green = meets, yellow = partly, red = does not. Do not add separate columns that say 符合 or 不符.
- Above the header row, put three frozen rows: importance, green condition, yellow condition. The last two are formulas that read 「住宿需求」. Conditional formatting reads these rows.
- Text needs with several values, such as style, use comma-separated tags on both sides (need 「傳統，日式」, hotel 「現代，日式」). SPLIT both and check that every wanted tag is in the hotel's tags. Never compare with LEFT or partial text. Keep only tags that relate to the need; other traits go to the remarks.
- Also include: city, hotel, source (自己找的 / 旅行社 / 同行的人), 可以選 or the exclusion reason, price per person per night, price per person for that city's whole stay, number of green cells, link.
- Use per-row formulas. Within each city, list selectable hotels first, sorted by green count.

**「飯店詳細資料」**: everything that is not a need: priced room type, total price, bath details, location details, remarks.

### 5. Recalculate the itineraries for the hotel

- A hotel changes every day's first and last leg. Add the selectable hotels to the travel-time table, then make the itinerary tabs read hotel name, map link, morning departure and any later time that must move back from the hotel dropdowns, with per-row formulas. Use the later of the planned time and the calculated time, so the plan only moves when it must.
- If the group has not chosen yet, set a provisional pair, label it as provisional, and test at least one distant hotel in the dropdown to confirm that the times move.
- Mention it if this step makes an earlier recommendation worse, for example a hotel that forces a very early start.

### 6. Share as text or images, if asked

- For a chat app, split the list by city and keep each message under its length limit (2,000 characters for Discord). For each hotel give: star rating, Google score, booking-site score, lowest price per person for all nights in that city, style, bath, short link. State which nights the price covers.
- For people who cannot open the chat app, make portrait images with large text, one topic per image.

---

## After the hotels and flights are booked

- Replace the comparison with one tab 「住宿地點」: hotel per city, map link, order details (price, nights, rooms, cancellation deadlines), and the early-morning buffer. Point every formula that read the hotel dropdowns or hotel tabs to it, then delete 「住宿需求」, 「飯店評估」 and 「飯店詳細資料」.
- Only clean up when the user says the choice is final. The deleted tabs can still be recovered from the version history.
- Put flights in a 「機票」 tab: times, terminals, price from the order, and what the times mean for the plan (for example, a late arrival means nothing can be planned that evening).
- Replace estimated prices with the amounts on the orders, everywhere they are used.
- Before pasting an order screenshot into a link-shared spreadsheet, cover booking codes, ticket numbers, membership numbers and passport details.

---

## Restaurant and activity lists

Use this when the group has trouble deciding or asks for restaurants and activities. Do not hand them an empty table to fill in: fill the lists so that they only have to choose.

### 1. Start from sources the group knows

- Search the video site and blogs of the group's own country first, then check the shops. A list built from map ratings alone gives nobody a reason to care.
- For YouTube, run many searches (city + food, city + activity, dish + city, known creators + city), sort by view count, and read the video descriptions: many list every shop with a timestamp. Link to the timestamp when there is one.
- Check the channel's country on its page. Say so when a creator is not from the group's country.
- Aim for at least 200,000 views for food and big sights. Accept less for small places and always show the number. Blogs rarely show views: leave the number empty and say so.
- A title or description proves that the shop was visited, not that it was liked. Write down ratings the creator gives, including bad ones, and note when the visited branch is a different one.
- Tell the user if the list comes from descriptions and the videos were not watched.

### 2. Check each entry

- Regular closed days and hours, budget, reservations, right branch by address. Compare with the exact dates in that city, including public holidays and the day after, and write the closed trip days in the remarks.
- Check against the flights and the itinerary: no evening activity on a night when the group arrives late, no shop that is closed on the only day in that city.
- Leave a price or time empty, or write 「沒有查到」, when it was not found. Never estimate.
- Skip what is already in 「想去的地方」. Mark things that take a whole day.
- If a website shows signs of being hacked or full of unrelated content, link to the map instead.

### 3. The two tabs

- 「想去的餐廳」: 餐廳, 城市, 區域, 想吃什麼, 台灣誰推薦過 (link), 觀看數（萬）, 每人預算, 營業時間與公休, 訂位, 地圖連結, 備註
- 「想去的活動」: 活動, 城市, 區域, 活動內容, 台灣誰推薦過 (link), 觀看數（萬）, 每人費用, 日期與時間, 預約, 活動連結 (official site), 地圖連結 (every row), 備註
- Dropdowns for 城市 and 訂位／預約. Other creators who recommend the same place go into 備註 with their view counts.
- Aim for a mix of price levels and areas near the itinerary. Things without a known source stay only when they are special to these dates, and are marked as such.
- Before listing, compare with everything the user has already ruled out in the conversation. Never list a place they said they do not want.
- These lists are candidates for the itinerary, but they join the travel-time table in the same turn they are added. Do not wait for the group to choose. When the group has chosen, add the choices to the itinerary.

---

## Travel-time table

One tab, 「移動時間表」: calculator on top, version block, then the table of known times. Never create a separate tab that lists the places: that is a second copy someone has to maintain.

### Place list: built from the existing lists

- One spilling formula in hidden helper columns of 「移動時間表」 builds the list of places (name, map search text) from: 「想去的地方」, the 地點 column of every 「行程 X」 tab, 「想去的餐廳」, 「想去的活動」, and the hotels marked 可以選 in 「飯店評估」 (their map links are in the 「Google 地圖」 column of 「飯店詳細資料」). When a new itinerary tab is added, add it to this formula. Once the hotels are booked, the hotels come from 「住宿地點」 instead.
- Restaurant and activity map links are HYPERLINK formulas, so read the address with FORMULATEXT inside MAP and encode the search text with ENCODEURL.
- The place name is the text before 「（」. Rows without a map link, free time (自由活動) and unspecified meals are not places.
- The map link decides identity: rows with the same map search text are one place, and the first name found is used. So give the same place the same map link in every tab, and make each link specific enough to land on the right spot (「八坂神社 京都」, not 「八坂神社」).
- When changing map links through the API, check the clickable link too, not only the displayed text; the old link can stay behind the new text.
- Start the spilled list on the calculator's header row and refer to it from that row, so inserting a row directly under the header does not cut off the first place.

### Version check: do this every time before changing anything

「移動時間表」 has a 「點位版本」 block:
- 「已經查過的版本」: a fixed text. It is the base64 (UTF-8) of all place names in the place list, sorted, joined with "|", as of the last time the table was filled.
- 「目前點位的版本」: the same string calculated live by formula.
- 「狀態」: compares the two and lists places that have no row in the table yet.

Steps:
1. Read both strings. If they are equal, nothing was added; reuse the table.
2. If they differ, decode both and compare the names. Tell the user what was added, renamed or removed.
3. Every pair of places must end up with a row: restaurants, activities, hotels and places in other cities included. Never leave some out to save time.
   - Count the missing pairs first. Look up each new place to the hotels, the main stations and its nearest places on Google Maps, one at a time. Google showed its human check during a run of about 1,000 lookups, so stay far below that and never plan thousands.
   - Estimate the remaining pairs from the times already looked up (through shared stations and nearby places). Test the method on known pairs first and tell the user how far off it is. Write 「估算」 in 備註, colour those rows, and show the same colour in the calculator, so an estimate is never mistaken for a looked-up time.
   - When an itinerary is chosen, replace the estimates on its legs with looked-up times.
   - Check every result before keeping it: both addresses are the right places, and the time is possible for the distance. A blocked page can keep showing the previous result.
   Do not look up pairs that already have a looked-up row. For a rename, change the name in the existing rows. For a removal the user asked for, delete its rows in the same turn; ask only when a place disappeared and nobody mentioned it.
4. After the new rows are written and checked, paste the current string as a plain value into 「已經查過的版本」. Never update it before the lookups are finished.

If a place's map link changed while its name stayed the same, the version string does not change; look up its rows again.

Test once by adding a temporary row to 「想去的地方」: 「狀態」 must name it. Then remove the row.

### Known times

- One row per pair, used in both directions: 起點, 終點, 開車, 大眾運輸, 走路, 單車, 機車, 飛機, 備註. Include every method Google Maps shows, even impractical ones such as a three-hour walk. Minutes only, shortest time only.
- Write 「沒有」 where Google Maps offers no such method. Leave a cell empty only when it has not been looked up.
- Use one fixed weekday and hour for public transport and state it above the table.
- Sheets has no built-in formula for Google Maps times, and Google's route API does not cover Japanese public transport, so read the times from the Google Maps directions page, which shows all methods at once.
- Look up one pair at a time with a pause between them. Many parallel requests trigger Google's "are you a robot" page. If it appears, stop at once and tell the user; never work around it.
- Before looking up a new place, confirm that its search name lands on the right spot. Shops can have several branches, and a search without a city can land in another city, so read the address that Google Maps found for every new place. If the location conflicts with the itinerary, tell the user.
- After writing, compare the row count and the sum of all minutes with the source.

### Looking up many pairs: small windows inside one Google Maps tab

Use this for more than about ten pairs. One Google Maps tab stays open; a script opens each route in a small window (an iframe) inside that page, reads it, closes it and goes on to the next. It works because the small window is on the same site (www.google.com) as the page. It avoids one tool call per page.

1. Open any `https://www.google.com/maps/dir/...` page in one tab of the user's Chrome, and tell the user to leave that tab open.
2. Define the script with the JavaScript tool. `N` is the list of map search texts of the existing places, in the order of the place list. `T` is the departure time: take the local date and time at the destination as if it were UTC and convert it to epoch seconds.

```js
window.N = 'search text 1|search text 2'.split('|');
window.T = 1803290400;            // example: 2027-02-22 10:00 local time
window.R = {}; window.D = {}; window.STOP = false; window.DONE = false;
window.wait = ms => new Promise(r => setTimeout(r, ms));
window.openWin = url => { const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;left:0;top:0;width:1300px;height:900px;z-index:99999';
  f.src = url; document.body.appendChild(f); return f; };
window.dirUrl = (a, b, t, arrive) => '/maps/dir/' + encodeURIComponent(a) + '/' + encodeURIComponent(b)
  + '/data=!4m6!4m5!2m3!6e' + (arrive ? 1 : 0) + '!7e2!8j' + t + '!3e3';

// All methods of one pair. Result: 'mode:text;mode:text ## page title'
window.one = async (a, b, key) => { const f = openWin(dirUrl(a, b, T)); let out = null, last = '', same = 0;
  for (let i = 0; i < 45; i++) { await wait(500); let d;
    try { d = f.contentDocument; if (!d) continue;
      if (/sorry/.test(f.contentWindow.location.pathname)) { STOP = true; out = 'SORRY'; break; } }
    catch (e) { STOP = true; out = 'ERR ' + e.message; break; }
    const m = [...d.querySelectorAll('[data-travel_mode]')].map(x => x.getAttribute('data-travel_mode') + ':' + x.innerText.trim());
    const s = m.join(';');
    if (m.length > 5 && m.filter(x => /\d.*(分|小時|天)/.test(x.slice(2))).length >= 2 && s === last) {
      if (++same >= 3) { out = s + ' ## ' + d.title; break; } } else same = 0;
    last = s; }
  R[key] = out || 'FAIL ' + last; f.remove(); };

// Stations, platforms and times of one route, for the itinerary tab
window.det = async (key, a, b, t, arrive) => { const f = openWin(dirUrl(a, b, t, arrive));
  for (let i = 0; i < 50; i++) { await wait(500); const d = f.contentDocument; if (!d || i < 9) continue;
    if (/sorry/.test(f.contentWindow.location.pathname)) { STOP = true; D[key] = 'SORRY'; break; }
    const btn = [...d.querySelectorAll('button,[role=button]')].find(x => x.innerText.trim() === '詳細資料');
    if (btn) { btn.click(); await wait(3500);
      D[key] = [...d.querySelectorAll('[role=main]')].map(x => x.innerText).join('\n'); break; } }
  if (!D[key]) D[key] = 'FAIL'; f.remove(); };
```

3. Test one pair, and take a screenshot to compare. Then start the loop without waiting for it (do not `await` it, or the call times out):

```js
(async () => { for (let i = 0; i < N.length && !STOP; i++) {
  const k = i + 'a'; if (R[k] && !/^FAIL/.test(R[k])) continue;
  await one('new place', N[i], k); await wait(1200 + Math.random() * 800); }
  window.DONE = true; })(); 'started'
```

- Modes: 0 開車, 3 大眾運輸, 2 走路, 1 單車, 9 機車, 4 飛機, 6 最佳 (ignore). A mode with no digits means 「沒有」; it can hold an invisible icon character, so test for digits, not for an empty string.
- The page must be in Traditional Chinese for the text tests above (分, 小時, 詳細資料). In another language, change them.
- One pair at a time, always. Never open several small windows at once. The path `/sorry` is the "are you a robot" page: `STOP` ends the loop, and then tell the user.
- Speed: about 8 to 11 seconds a pair while the tab is being used, but Chrome slows a tab that is left alone to about one pair in three minutes. Keep it awake: send batches of `wait` (10 seconds at most each) with a small screenshot, and read `Object.keys(R).length`, `STOP` and `DONE` at the end of each batch. Do not leave it to a later scheduled check. Tell the user the time based on this speed.
- The results are only in that tab. If it closes or reloads, they are lost, so for a long run read them out part by part. A result string is cut at 1,000 characters: return an array of pieces.
- Before writing, check every page title: it holds the start and end that Google Maps found.
- Writing: put the names in with `copyPaste` (values only) from the place list, and the minutes with `pasteData`. Compute per column the count, the sum and the sum of row number × minutes in the browser, read the sheet back, and compare all three. Also check that no pair is missing or double.
- Close the tab at the end.

### Calculator

- Input columns: 起點, 終點, 移動方式 (each method plus 最快), 指定出發時間, 停留. Output columns: 移動時間, 出發, 抵達, 離開, all methods side by side, Google Maps link. Ten input rows by default, dropdowns from the place list.
- It is used to lay out a day, so an empty 起點 takes the previous row's 終點, and an empty 出發時間 takes the previous row's 離開.
- Inserted rows must work without copying formulas. Put the formulas in the header row and let them spill (MAP, SCAN, LET). Their ranges start at the header row and end at a grey marker row 「要多幾列就在這一列上面插入新的列」. This is the one place where array formulas are right, because the input is only a few rows. Keep them as separate formulas (minutes; times; comparison and link); one combined formula returned #N/A.
- A missing pair shows 「還沒查」 in red. An estimated pair shows its number in orange, with a line above the calculator that explains the colour.
- Test by inserting a row in the middle and one just above the marker row, then remove them.

---

## Minimum deliverable

Even if some data can't be found or photos won't render, at minimum deliver:

- In the app's spreadsheet, a 「想去的地方」 tab with the headers above and every 「行程 X」 variant tab with headers formatted like the example; every variant tab has its 「方案特色」 area and 「特色介紹」 column
- Every place-to-visit has a name, a map link and at least one intro link
- Each day's itinerary has the order of places, transport method and estimated times
- A list of items that couldn't be verified / need the user's confirmation (hotel needs are the exception: each one needs a definite answer)
- When hotels were searched: the needs, and the table with every hotel checked and its value for every need
- When a travel-time table exists: its stored version string matches the places that were really looked up
- When a settled day uses public transport: the hidden 「時刻表」 tab holds the whole day's departures for every ride of that day
- When restaurants or activities were listed: each one has its source, view count if public, closed trip days and a link
- When the spreadsheet has an Apps Script: read the existing code before adding to it, and keep it