# AttendIT

A smart attendance tracker for college students. Upload a picture of your timetable, stamp each class
present, absent or suspended, and see how many classes you can miss before it costs you marks.

## Run it

```sh
npm install
npm run dev
```

This talks to the hosted Supabase project. `VITE_TRYOUT=1` builds a version without accounts that saves on the device only.

| Command | What it does |
| --- | --- |
| `npm test` | Attendance maths and timetable reading tests |
| `npm run build` | Type check and production build into `dist` |
| `npm run test:db` | Checks that each student's data is private, against a local Supabase |

## Switch on Google sign-in

Accounts and attendance live in Supabase. The database is already set up from `supabase/migrations`; Google needs a key of its own.

1. In the [Google Cloud console](https://console.cloud.google.com/auth/clients), create a project if you have none, fill in the
   app name and email it asks for, then create an OAuth client of type **Web application** with:
   - Authorized redirect URI: the site's exact address with the slash at the end, `https://attendit.pages.dev/`

   For a different client, change `googleClientId` in `src/supabaseConfig.ts`. Under **Branding**, the home page is the site's address
   and the privacy policy is `https://attendit.pages.dev/privacy.html`.
2. Under **Audience**, publish the Google app. While it is in testing, only the test users you list can sign in.
3. In Supabase, open [Sign In / Providers](https://supabase.com/dashboard/project/uauhbqlgtpagusupduoc/auth/providers), turn on **Google**
   and paste the client ID and secret. The secret goes only there, never in this repository. Turn off **Email**, which the app does not use.
4. In [URL Configuration](https://supabase.com/dashboard/project/uauhbqlgtpagusupduoc/auth/url-configuration), set the Site URL to
   the site's address, such as `https://attendit.pages.dev/`, and add the same address to the redirect URLs.

## Test the database

With Docker running:

```sh
npx supabase start          # prints a PUBLISHABLE_KEY
VITE_SUPABASE_KEY=<that key> npm run test:db   # also needs psql
```

## Put it online

Some networks do not resolve `supabase.co`, so the live site never sends a browser there. Google returns the student straight to
the site, and everything else goes through the site's own `/api`, which `functions/api` passes on to Supabase. The host therefore has to
run that function. It is set up for [Cloudflare Pages](https://pages.cloudflare.com):
import this repository with production branch `main`, build command `npm run build` and output directory `dist`.
Every change to `main` then updates the site by itself in about two minutes, unless the build or a test fails: then the last
working version stays up. After the first deployment, put its address in Supabase (step 4 above).

Cloudflare's free plan runs the function 100,000 times a day. Supabase limits sign-ins and session renewals per address, and all students
now share one, so raise the token refresh limit under **Authentication > Rate Limits** if many students see "AttendIT is very busy right now".

## The admin page

`/admin` shows totals, students' reports and the health of the site, and changes the announcement, the first page's text and the
example rules. Those texts live in the database, in `public.site`, and win over the ones in `src/lib/site.ts`. It opens for
Google accounts listed in the database only. To add one, run this in the
[SQL editor](https://supabase.com/dashboard/project/uauhbqlgtpagusupduoc/sql/new): `insert into private.admins values ('name@gmail.com');` (small letters).

## The Android app

`android/` is the Play Store app, `com.devmadefun.attendit`. It opens the live site full screen in the phone's own browser (a
[Trusted Web Activity](https://developer.chrome.com/docs/android/trusted-web-activity)), so a change to the site reaches it without a
new upload. Only a new icon, name, colour or Android version needs one: add 1 to `versionCode` in `android/app/build.gradle`, then

```sh
cd android && ATTENDIT_KEY=/path/to/keystore.properties ./gradlew bundleRelease   # app/build/outputs/bundle/release
```

The upload key is private and not in this repository. `public/.well-known/assetlinks.json` lists the keys whose app may hide the
address bar. Google signs the app again with its own key, so that key's SHA-256 (Play Console, **App integrity**) has to be in the list too.

`public/delete-account.html` is the account deletion address that the Play Store asks for.

## How the numbers work

- Percentage = present ÷ (present + absent). Suspended classes never happened, so they are left out.
- Forecasts count every class left until the last day, including past ones not yet stamped, and assume none of them are suspended.
- Moving or removing a class in the timetable keeps the stamps already made for it.

## Sounds

See [`src/sounds`](src/sounds/README.md) to replace the built-in sounds.
