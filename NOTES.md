
## Leads for the remaining work (not shipped yet)

### أذكار أيام الأسبوع (7 days, with isnad + book + page)
- مصباح المتهجد page-by-page on 313library: https://www.313library.com/books/257_مصباح-المتهجد_42/الصفحة (page numbers in the URL path)
- Full text mirrors: https://alfeker.net/b/1969/ , https://thaqalaynlibrary.com/book/3346 , https://alfeker.net/b/3670/ (المصباح الصغير)
- Rule: copy the isnad exactly as printed; if a day has no printed isnad, ship text only + explicit note. Never compose an isnad.

### الوضوء والصلاة خطوة خطوة + أوقات استجابة الدعاء
- Must be grounded in sistani.org / الرسالة العملية (or another official hawza source) with the exact ruling text and a link.
- No astrology / astronomical-omen content unless it is an explicit fatwa with source + link; otherwise omit.

### صوت / background playback
- Blocked by YouTube developer policy (no downloading, extracting, or background playback of YouTube content). Video embeds only.
- If audio-only is ever added: only publisher-published audio files that permit that use, and verify playback on a real phone first.

### Data build notes
- data/radood.json: 6 official channels x 15 newest (feeds via https://www.youtube.com/feeds/videos.xml?channel_id=...).
  Channels: UChA06_EmzEWjCtvZi-NYOmg (سيد سلام), UC1tc7PapZl85wvxStwhJoDQ (الخاقاني), UCLlMiPx_v5jFahvImDu_EFQ (باسم الكربلائي),
  UCquD-taRQ9sTP1SsZyBVU_A (مجتبى الكعبي), UCXWCSst5G1uc9o0dRzPxk7g (حسين طاهري), UCNq8TdORlIKrJkNIQvJBgzg (أمير برومند).
- data/albums.json: سيد سلام playlists from https://www.youtube.com/@saydsalam/playlists (titles via oEmbed).
- Bump `?v=` on styles.css/app.js in index.html and the CACHE name in sw.js on every release; data fetches use `?v=` too.
