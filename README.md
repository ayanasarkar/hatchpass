# HatchPass

Live: https://hatchpass.web.app

Campus event registration and check-in on Firebase. Your pass holds an egg, and it hatches
into your own creature when an organizer checks you in.

## What it does

- Google Sign-In
- One registration per Google account, and one per roll number
- Digital pass with live status (Registered / Checked In), downloadable as a PNG
- Organizer desk: live counts, search by name or roll number, Mark Checked In, undo, CSV export
- Ctrl+K (⌘K on Mac) quick check-in
- Lobby: everyone who has arrived walks around the desktop, good for a projector

Uses only Authentication, Cloud Firestore and Hosting, all on the free Spark plan.

## Setup (about 15 minutes)

1. At https://console.firebase.google.com create a project. Stay on **Spark**; never add billing.
2. **Authentication > Sign-in method**: enable **Google** and pick a support email.
3. **Firestore Database > Create database**: Standard edition, location `asia-south1` (Mumbai),
   production mode.
4. **Project settings > Your apps > Web (`</>`)**: register an app and copy the config values into
   `public/js/config.js`. Edit the event name, date and venue there too.
5. **Firestore > Start collection** `organizers`. The document ID is the organizer's email in
   lowercase. Add any field, for example `role: "organizer"`. One document per organizer.
6. Deploy (needs Node 22 or newer). Don't run `firebase init`; it can overwrite these files.
   In PowerShell, from this folder:

       npm install -g firebase-tools
       firebase.cmd login
       firebase.cmd use --add
       firebase.cmd deploy

   Your site is at `https://YOUR-PROJECT-ID.web.app`. On macOS or Linux type `firebase`
   instead of `firebase.cmd`.

## Data

| Collection | Holds | Who can read |
| --- | --- | --- |
| `registrations/{uid}` | name, roll, branch, email, status | that student, organizers |
| `rolls/{roll}` | which account claimed a roll number | nobody |
| `wall/{uid}` | first name of an arrived attendee | any signed-in user |
| `organizers/{email}` | the allow-list | only that person |

The rules in `firestore.rules` enforce all of this on the server, so hiding buttons in the UI is
not the only protection.

## Limits

- Roll numbers are not checked against a college list.
- Free daily quota is 50,000 reads and 20,000 writes, plenty for a few hundred attendees.
