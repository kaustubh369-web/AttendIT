# AttendIT

A smart attendance tracker for college students. Upload a picture of your timetable, stamp each class
present, absent or suspended, and see how many classes you can miss before it costs you marks.

## Run it

```sh
npm install
npm run dev
```

With no Firebase project connected, the app runs in try-out mode and saves on the device.

| Command | What it does |
| --- | --- |
| `npm test` | Attendance maths and timetable reading tests |
| `npm run build` | Type check and production build into `dist` |
| `npm run test:rules` | Database rule tests in the Firestore emulator (needs Java 25) |

## Connect Firebase (free Spark plan)

1. Create a project at [console.firebase.google.com](https://console.firebase.google.com) and add a **Web app** to it.
   Copy the config it shows into `src/firebaseConfig.ts`. These values are public by design.
2. **Authentication**: turn on **Google** sign-in, then add the site's address
   (for GitHub Pages, `<username>.github.io`) under Settings > Authorized domains.
3. **Firestore Database**: create the default database, then publish the contents of `firestore.rules` in the Rules tab.
   Do this before sharing the app: the rules are what keep each student's data private.
4. Optional, for the AI timetable reader: open **AI Logic** and choose the Gemini Developer API, then register the
   web app under **App Check** with a reCAPTCHA Enterprise key and put its site key in `appCheckSiteKey`.
   Without this step, pictures are read on the student's own device.

## Put it online

`.github/workflows/deploy.yml` publishes `main` to GitHub Pages once **Settings > Pages > Source** is set to **GitHub Actions**.

## How the numbers work

- Percentage = present ÷ (present + absent). Suspended classes never happened, so they are left out.
- Forecasts count every class left until the last day, including past ones not yet stamped, and assume none of them are suspended.
- Moving or removing a class in the timetable keeps the stamps already made for it.

## Sounds

See [`src/sounds`](src/sounds/README.md) to replace the built-in sounds.
