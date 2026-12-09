# Quran

A simple web app to read the full Holy Quran in Arabic.

- Read by **surah** (114), by **juz** (30), or **page by page** like the Madani mushaf (604 pages)
- **Save ayahs** (tap an ayah → ★ Save) and **Continue reading** from where you stopped
- Text size and light / dark theme
- Works on phone and computer

## Data
- Uthmani Quran text: The Noble Qur'an Encyclopedia (quranenc.com), via the `quran-json` package (CC-BY-4.0)
- Juz and page boundaries (Hafs, Madani 604-page mushaf): `quran-meta` package (MIT)

## Run locally
Open `public/index.html` with any static server, for example: `npx serve public`

## Deploy (Cloudflare Workers)
Deploy command: `npx wrangler deploy`
