# CureMe

**English** | [Italiano](README.it.md)

A small web app that keeps track of your medication schedule: what to take, how much, when, and how far along you are. It is built for the awkward cases, such as a dose that steps down every few days.

CureMe is an installable PWA with no back end. Everything you enter stays in your browser, on your device. The interface is available in English, Italian and Spanish.

<p>
  <img src="docs/screenshots/today.png" width="240" alt="Today view: the day's doses by time, with a counter showing the position in the current phase">
  <img src="docs/screenshots/therapies.png" width="240" alt="Therapies view: a tapering medicine in three phases, each in its own box with its doses and status">
  <img src="docs/screenshots/calendar.png" width="240" alt="Calendar view: a month with coloured dots for each medicine">
</p>

*All screenshots use made-up data.*

## Features

### Today

Shows the day's doses in time order. Tap the circle to record a dose, or skip it. Each dose shows its position in the current phase ("dose 3 of 5, 2 taken"), and the app tells you when the amount changes the next day. Unrecorded doses from the past 14 days are flagged.

Swipe sideways to move to the next or previous day. Swipe the row of days to move by a week.

### Photos of each medicine

<img src="docs/screenshots/photo.png" width="240" align="right" alt="Enlarged view: name, amount and photos of the box and the tablet">

Add up to three photos per medicine, for example the box and the tablet, so that nobody picks up the wrong one. The first photo appears next to every dose. Tap it for a large view with the name, the amount and all the photos.

You can take a photo or choose an existing one. Photos are resized and re-encoded, which removes metadata such as location, and they are stored only on the device.

<br clear="right">

### Guided tour

<img src="docs/screenshots/guide.png" width="240" align="right" alt="Guided tour, step 2: how to enter a dose that changes over time">

The first time you open the app, a short tour shows how to build a therapy, record a dose and get reminders. You can skip it, and see it again from **More**.

<br clear="right">

### Building a therapy, one question at a time

<img src="docs/screenshots/editor-when.png" width="240" align="right" alt="When step: moments of the day, frequency and a preview of the plan">
<img src="docs/screenshots/editor.png" width="240" align="right" alt="How much step: a dose that changes over time, with amount and days for each step">

You add each medicine in short steps:

1. **What:** the type, name and strength.
2. **How much:** always the same dose, or one that changes over time. For a tapering dose, add one step for each amount, with its number of days. Fractions such as `1/2` and `1/4` work.
3. **When:** breakfast, lunch, dinner, bedtime or any other time; every day, every few days or on chosen weekdays.
4. **Check and save:** the plan with its real dates and the total amount, to compare with the prescription. Notes, photos and supply are optional.

Amounts and days start empty, so you never confirm a value you did not enter. To edit a medicine, open it and change only the step you need.

In **Therapies**, each phase has its own box with the amount, dates, status and doses. Taken doses show a tick, today's dose is circled, and skipped or unrecorded ones have their own marks. Phases longer than 14 doses show a progress bar instead.

The last phase can be open-ended. Appointments and tests can go in the same plan.

<br clear="right">

### As-needed medicines

<img src="docs/screenshots/as-needed.png" width="240" align="right" alt="As-needed medicine with its daily maximum and a custom warning">

Record a medicine only when you take it. You can set a daily maximum and write your own warning, which appears before each entry. Going past the maximum asks for confirmation.

<br clear="right">

### Supply and refills

<img src="docs/screenshots/refill.png" width="240" align="right" alt="Today view with a refill warning: tablets left, the first dose that would be missed and how many are needed to finish">

Optionally, enter how many tablets, capsules or drops come in a box and how many you have left. CureMe subtracts the exact amount each time you record a dose, including halves and quarters.

It looks ahead through the schedule, phase changes included, and warns you before the supply runs out. You choose how many days in advance; the default is five. If what you have is enough to finish the therapy, there is no warning. As-needed medicines have no schedule, so they warn when only a few doses are left.

Tap **I bought more** to add a box. The calendar file also gets a refill event, based on the supply at the time you create it.

<br clear="right">

### Language and theme

CureMe follows the browser's language and falls back to English. You can change it in **More**. Names, notes and warnings stay as you typed them.

The theme follows the phone, light or dark. To keep one regardless of the phone, choose it in **More**.

### Notifications

<img src="docs/screenshots/notifications.png" width="240" align="right" alt="Notifications view: reminders grouped by day, showing which doses were taken and which are not recorded">
<img src="docs/screenshots/alert.png" width="240" align="right" alt="On-screen alert when a dose is due, with a button to record it and one to be reminded in 15 minutes">

When a dose is due and the app is open, an alert appears on screen with the photo, the amount and a button to record it. If you allow notifications, the phone also shows a system notification. Both repeat every 15 minutes, for up to two hours, until you record the dose.

**Notifications** lists the reminders that have gone off in the past 30 days and lets you record the ones you missed. The number on the tab and on the app icon counts new ones.

While the app is closed, nothing can alert you, because there is no server to send notifications. Up to seven days of missed reminders appear in the list when you reopen it. For alerts with the app closed, use the calendar file below.

<br clear="right">

### Install and updates

<img src="docs/screenshots/version-and-updates.png" width="240" align="right" alt="Bottom of the More view: version number, update check and the release history, opened">

**More** has a button that installs the app. Where the browser does not offer one, such as on iPhone, it shows the steps instead.

The version number is at the bottom of **More**, next to a button that checks for updates. CureMe also checks on its own when it starts and when you return to it after six hours. The notice sums up what changes, covering every version you skipped. A new version is applied only when you tap **Update**, and your data stays in place.

Below the version number, **What's new in each version** opens the full release history.

<br clear="right">

### Reminders and data

<img src="docs/screenshots/reminders-and-data.png" width="240" align="right" alt="More view: guide, install button, calendar file and notifications">

- **Calendar file:** exports an `.ics` file with every scheduled dose from today onwards. Your calendar app can then remind you even when CureMe is closed.
- **Backup:** save and restore all your data, or share a single therapy, as a JSON file. Photos are included.

<br clear="right">

## Getting started

1. Open the published site on your phone and install it from **More**. On iPhone, do this before you enter data, because the installed app may not see what you entered in Safari.
2. Create a therapy and follow the steps to add each medicine, or import a therapy file.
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
| `version.js` | Version number, shared by the app and the service worker |
| `changelog.json` | What changed in each version, in every language |
| `sw.js` | Offline cache, updates and notification actions |
| `manifest.webmanifest`, `icons/` | Installation metadata and icons |
| `README.md`, `README.it.md` | This guide, in English and Italian |
| `docs/screenshots/` | Images used in the guides |

### Releasing a version

Increase `APP_VERSION` in `version.js` with **every** release. Installed apps serve files from their cache, so without a new number they keep running the old version. Then add an entry with the same number at the top of `changelog.json`: it feeds both the update notice and the release history. When you add or remove an app file, also update `FILES` in `sw.js`.

For the same reason, turn on **Update on reload** in the browser's service worker tools while you develop.

When a feature changes, update both guides.

The app used to be called CareMe. Storage, cache and file-type names in the code still say `careme` on purpose: changing them would cut installed apps off from their data.

### Adding a language

Copy a block in `i18n.js`, translate it and add it to `LANGS`. Do the same for the entries in `changelog.json`; any that are missing appear in English.

### Deployment

Serve the repository root over HTTPS from any static host. On Cloudflare Pages, choose no framework, leave the build command empty and set the output directory to `/`. GitHub Pages also works, from the `main` branch and the root folder.

## Disclaimer

CureMe repeats back what you enter. It does not check doses or interactions, and it does not replace advice from a doctor or pharmacist.
