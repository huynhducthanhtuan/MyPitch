# MyPitch — Player Journal

MyPitch is a personal football journal that helps players keep their season in one place. Record upcoming fixtures, add results after a match, and follow your goals, assists, and playing time as the season unfolds.

The website brings match history and performance statistics together in a clear dashboard, with a month-by-month view for looking back at progress throughout the year.

## Firestore setup

Add the Firebase Web app configuration to `.env` using the `VITE_FIREBASE_*` variables from `.env.example`. The app reads and writes documents in the `matches` collection; document fields should keep the existing match field names (`competition`, `date`, `time`, `venue`, `status`, `teamScore`, `opponentScore`, `goals`, `assists`, and `minutes`).

Google sign-in is available from the topbar. Enable the Google provider in Firebase Authentication and add each local/production hostname to Firebase Authentication's authorized domains (for example `localhost`). Signed-in account details remain visible in the topbar; users can sign out from the sidebar profile.

Set `VITE_ADMIN_EMAIL` in `.env` to the Google email allowed to add, edit, and delete matches. The app hides these controls for other signed-in users and signed-out visitors. Firebase Security Rules should independently enforce the same email restriction for production data.

Configure Firestore security rules for the access model you intend to use. Do not put the service account private key or `service_account.json` in a browser/Vite environment.

This repository includes `firestore.rules` for the current unauthenticated app. Deploy it with Firebase CLI (`firebase deploy --only firestore:rules`) before using the app. The included rules allow public read/write access to `matches`; use stricter authenticated or per-user rules before deploying sensitive or public production data.

## Website Preview

### Season Dashboard

The dashboard highlights matches played, goals, assists, minutes, and the team's win-draw-loss record. Its chart makes it easy to compare goal totals across the season.

<img width="1912" height="826" alt="image" src="https://github.com/user-attachments/assets/654944e9-14c8-49dc-bf55-f79a82cf20de" />

### Match Journal

The match journal keeps fixtures and results in one searchable list. Each match includes its date, venue, competition, score, personal stats, and status.

<img width="1905" height="832" alt="image" src="https://github.com/user-attachments/assets/20a95b9b-cdff-4c1d-96f0-bf440b8c5005" />

## What You Can Track

- Upcoming and completed matches, including time, venue, and competition.
- A matchday banner when one or more matches are recorded for today.
- Match scores and outcomes from your team's perspective.
- Goals, assists, and minutes played for each completed match.
- Yearly summaries and monthly goal trends.
- Searchable match history, with a details view for each fixture.
