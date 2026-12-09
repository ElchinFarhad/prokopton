# Prokopton

*Prokopton* (προκόπτων) is the Stoic word for **one who is making progress**: not yet a sage, but on the way.

A mobile-first web app built on Stoic philosophy. It gives you a morning ritual, an evening review, a notebook for ideas, and daily practice. It works offline, installs on your home screen, and saves your journal to a private GitHub repository of your own.

## What's inside

**Today**
- A Roman-numeral date, a greeting that changes with the time of day, and three progress rings (morning, disciplines, evening). Tap a ring to jump to that section.
- A passage of the day from Marcus Aurelius, Seneca, Epictetus and others (67 sourced passages). You can keep it ♥, share it as an image card, or show another.
- **Morning ritual (Mane):** choose the day's virtue (Wisdom, Courage, Justice or Temperance) and answer its question, write your intention ("…if nothing prevents me"), and do a *premeditatio malorum*.
- **Evening review (Vespera):** Seneca's and Epictetus's questions (what did I do well, where did I go wrong, what did I leave undone), the question for the day, the virtues you practised, and a 1–V tranquility (*ataraxia*) score. In the evening this card moves to the top.
- **Memento mori** strip: how many weeks may remain.
- **Daily disciplines** with streaks. You can edit the list.
- The question for the day is part of the evening review. The weekly challenge is in Practice.

**Notebook (Hypomnemata)**
- Capture from anywhere with the **＋** button: Thought, Idea, Note or Quote, with dictation on supported phones.
- `#tags` are detected automatically and become filters. Search, pin, edit and delete. Export everything as Markdown.

**Practice (Askesis)**
- **Pause:** a five-step reset for a strong emotion: guided breathing, name the emotion, separate the fact from the story, decide whether it is up to you (with a matching Stoic reframe), then choose a response.
- **Dichotomy of control:** sort the parts of a worry into *up to me* and *not up to me*, then decide what you will do.
- **View from above:** a guided zoom-out to cosmic scale and back.
- **Memento mori:** your whole life on one screen, one dot per week.
- **Weekly challenge:** voluntary discomfort that rotates each week (cold water, no complaining, a one-day fast…) with a 7-day tracker.
- **Principles:** 13 Stoic pillars, each with an explanation and a practice.
- **Library:** every passage, filterable by author, with your kept favourites.

**Path (Iter)**
- Your standing: *Tiro → Discipulus → Prokopton → Exercitatus → Constans → Philosophus*, based on days practised. The Sage is an ideal you never reach.
- Journal streak, an 18-week practice heatmap, virtue counts and a tranquility chart for the last 30 days, and your recent journal entries (*Commentarii*).
- **Settings:** your name, birth date, language (English or Azərbaycanca), theme (auto, light or dark), the opening *memento mori*, calendar reminders, disciplines, cloud save, backups.

**Languages:** English and Azerbaijani (Azərbaycanca). Switch in Path → Settings → Language. The whole app is translated, including the quotes, principles, exercises, calendar reminders and Markdown export. The first time you open the app it uses Azerbaijani if your phone is set to Azerbaijani. The choice is saved with your journal, so it follows you to other devices. Favourite quotes are kept whichever language you use.

**Reminders:** a web app can't wake your phone by itself. Settings → *Add to my calendar* downloads a file with two daily repeating calendar events (morning and evening), each with a Stoic line and a link back into the app.

## Where your data is stored

1. **On the device** in `localStorage`. This is automatic and works offline.
2. **In your own private GitHub repo (recommended).** Path → Settings → Cloud save:
   - Create a **private** repo named `prokopton-data`.
   - Create a fine-grained token with access to **only that repo**, under Permissions → Contents → **Read and write**.
   - Paste the token and tap **Connect & save**.

   Every change is committed to `prokopton.json` in that repo, so you also get a full version history of your journal. Changes from several devices are merged entry by entry. The token stays in your browser and is never written to the data file.
3. **Backup file:** download a backup (`.json`) or restore one at any time.

## Run locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. There's no build step; the app is plain HTML, CSS and JavaScript.

Interface text lives in `js/i18n.js`, keyed by the English string. The Azerbaijani versions of the quotes, principles and exercises are in `js/wisdom-az.js`, in the same order as `js/wisdom.js`. When you change a file, bump `CACHE` in `sw.js` so installed copies pick up the update.

## Deploy on GitHub Pages

Open the repo's **Settings → Pages**, set Source to *Deploy from a branch*, and choose `main` with `/ (root)`. On your phone, open the site and use **Share → Add to Home Screen**.

## Credits

The typeface is Cormorant Garamond (SIL Open Font License, see `fonts/OFL.txt`). The quotations use public-domain translations (George Long, Richard Gummere, Elizabeth Carter and others) or widely cited renderings, each with its source.
