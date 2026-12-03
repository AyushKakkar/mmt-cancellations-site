# Why are some travel bookings getting cancelled?

Interactive website version of our MakeMyTrip hotel cancellations deck: the 9 slides, the live Tableau Public dashboard, and the cleaned Excel workbook.

- **Live site (Vercel):** https://mmt-cancellations-site.vercel.app
- **Live site (GitHub Pages):** https://ayushkakkar.github.io/mmt-cancellations-site/
- **Tableau Public dashboard:** https://public.tableau.com/app/profile/shreshth.behal/viz/MMT_Cancellations_Dashboard/BookingCancellations

Team: Aadhar Gupta · Shreshth Behal · Ayush Kakkar · Kashvi Gupta · Avni

## How changes go live

Push to `main` and both sites update on their own:

- GitHub Pages rebuilds in about a minute.
- Vercel redeploys if the Vercel project is connected to this repo.

There is no build step. It's plain HTML, CSS and JavaScript.

## Files

| File | What it is |
| --- | --- |
| `index.html` | All slide text and layout. One `<section>` per slide (`#s1` … `#s9`) plus the Excel appendix (`#xl`). |
| `styles.css` | Colours, fonts and layout. Brand colours are the variables at the top. |
| `app.js` | Animations, hover tooltips, keyboard navigation, and the Tableau controls on slide 4 (Hotel / Year / Channel dropdowns, Reset, Fullscreen). |
| `excel.js` | The Excel viewer in the appendix: sheet tabs, search, sort, live summary. |
| `data/` | `MMT_Cancellations_Clean.xlsx` (download) and one CSV per sheet, which the viewer reads. Dates are written as YYYY-MM-DD. |
| `assets/dashboard-snapshot.png` | Shown faded behind slide 4 while the live dashboard loads. |
| `Start Presentation.command` | macOS: double-click to run the site locally at http://localhost:8791. |

## Editing rules

- **Slide text must match the submitted deck word for word.** Change the deck first, then mirror it here.
- Chart numbers on slides 5 and 6 are in `app.js` (`lead` and `segs` arrays). Everything else is in `index.html`.
- If you change the workbook, re-export its sheets to `data/*.csv` (same file names) so the viewer matches the download.

## Run it locally

```bash
python3 -m http.server 8791
```

Then open http://localhost:8791. The Tableau embed needs internet access.

## Presenting

- Use the ← / → keys to move between slides.
- On slide 4, click the dashboard directly, or use the dropdowns above it.
- Open the page a minute early: Tableau Public can take up to about 30 seconds to load.
