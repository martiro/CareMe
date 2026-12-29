# CareMe

A small web app that keeps track of your medication schedule: what to take, how much, when, and how far along you are. It is built for the awkward cases, such as a dose that steps down every few days.

CareMe is an installable PWA with no back end. Everything you enter stays in your browser, on your device. The interface is available in English, Italian and Spanish.

<p>
  <img src="docs/screenshots/today.png" width="240" alt="Today view: the day's doses by time, with a counter showing the position in the current phase">
  <img src="docs/screenshots/therapies.png" width="240" alt="Therapies view: a tapering medicine in three phases, with a blister-style progress display">
  <img src="docs/screenshots/calendar.png" width="240" alt="Calendar view: a month with coloured dots for each medicine">
</p>

*All screenshots use made-up data.*

## Features

### Today

Shows the day's doses in time order. Tap the circle to record a dose, or skip it. Each dose shows its position in the current phase ("dose 3 of 5, 2 taken"), and the app tells you when the amount changes the next day. Unrecorded doses from the past 14 days are flagged.

### Photos of each medicine

<img src="docs/screenshots/photo.png" width="240" align="right" alt="Enlarged view: name, amount and photos of the box and the tablet">

Add up to three photos per medicine, for example the box and the tablet, so that nobody picks up the wrong one. The first photo appears next to every dose. Tap it for a large view with the name, the amount and all the photos.

You can take a photo or choose an existing one. Photos are resized and re-encoded, which removes metadata such as location, and they are stored only on the device.

<br clear="right">

### Tapering and flexible schedules

<img src="docs/screenshots/editor.png" width="240" align="right" alt="Medicine editor: amount, days, frequency and times for each phase">

Each medicine is a sequence of phases. A phase has its own amount (fractions such as `1/2` and `1/4` work), length and times, and repeats:

- every day
- every few days
- on chosen weekdays

The last phase can be open-ended. Appointments and tests can go in the same plan.

<br clear="right">

### As-needed medicines

<img src="docs/screenshots/as-needed.png" width="240" align="right" alt="As-needed medicine with its daily maximum and a custom warning">

Record a medicine only when you take it. You can set a daily maximum and write your own warning, which appears before each entry. Going past the maximum asks for confirmation.

<br clear="right">

### Languages

CareMe follows the browser's language and falls back to English. You can change it in **More**. Names, notes and warnings stay as you typed them.

### Reminders and data

<img src="docs/screenshots/reminders-and-data.png" width="240" align="right" alt="More view: calendar file, notifications, language and data">

- **Calendar file:** exports an `.ics` file with every scheduled dose from today onwards. Your calendar app can then remind you even when CareMe is closed.
- **In-app notifications:** repeat every 15 minutes, for up to two hours, until you record the dose. They only arrive while the app is open, because there is no server to send them.
- **Backup:** save and restore all your data, or share a single therapy, as a JSON file. Photos are included.

<br clear="right">

## Getting started

1. Open the published site on your phone and add it to the Home screen.
2. Create a therapy, or import a therapy file. Add photos when you edit a medicine.
3. In **More**, create the calendar file and import it into your calendar. Check that the events have an alert at the right time.

If you change a therapy later, delete the old calendar events and import a new file.

## Privacy

There is no account, tracking or server-side storage. Data lives in `localStorage` and photos in IndexedDB, so everything is tied to one browser and one web address, and clearing the browser's data deletes it. Save a backup now and then.

Exported files contain health data and photos. `.gitignore` excludes them by name, but check before you commit.

## Development

Plain HTML, CSS and JavaScript, with no dependencies and no build step.

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

| File | Purpose |
| --- | --- |
| `index.html`, `style.css` | Page shell and styles |
| `app.js` | Views, forms, storage and notifications |
| `core.js` | Dates, phases, dose calculation and `.ics` export |
| `i18n.js` | Interface text in each language |
| `photos.js` | Photo resizing and storage |
| `sw.js` | Offline cache and notification actions |
| `manifest.webmanifest`, `icons/` | Installation metadata and icons |
| `docs/screenshots/` | Images used in this README |

When the list of app files changes, update `FILES` and the version in `CACHE` in `sw.js`.

To add a language, copy a block in `i18n.js`, translate it and add it to `LANGS`.

### Deployment

Serve the repository root over HTTPS from any static host. On Cloudflare Pages, choose no framework, leave the build command empty and set the output directory to `/`. GitHub Pages also works, from the `main` branch and the root folder.

## Disclaimer

CareMe repeats back what you enter. It does not check doses or interactions, and it does not replace advice from a doctor or pharmacist.
