# AttendIT

A smart attendance tracker for college students. Upload a picture of your timetable, stamp each class
present, absent or suspended, and see how many classes you can miss before it costs you marks.

## Run it

```sh
npm install
npm run dev
```

This talks to the hosted Supabase project. Until Google sign-in is switched on there, the app offers a try-out mode
that saves on the device. `VITE_TRYOUT=1` builds a version with only that mode.

| Command | What it does |
| --- | --- |
| `npm test` | Attendance maths and timetable reading tests |
| `npm run build` | Type check and production build into `dist` |
| `npm run test:db` | Checks that each student's data is private, against a local Supabase |

## Switch on Google sign-in

Accounts and attendance live in Supabase. The database is already set up from `supabase/migrations`; Google needs a key of its own.

1. In the [Google Cloud console](https://console.cloud.google.com/auth/clients), create a project if you have none, fill in the
   app name and email it asks for, then create an OAuth client of type **Web application** with:
   - Authorized redirect URI: `https://uauhbqlgtpagusupduoc.supabase.co/auth/v1/callback`
2. Under **Audience**, publish the Google app. While it is in testing, only the test users you list can sign in.
3. In Supabase, open [Sign In / Providers](https://supabase.com/dashboard/project/uauhbqlgtpagusupduoc/auth/providers), turn on **Google**
   and paste the client ID and secret. The secret goes only there, never in this repository. Turn off **Email**, which the app does not use.
4. In [URL Configuration](https://supabase.com/dashboard/project/uauhbqlgtpagusupduoc/auth/url-configuration), set the Site URL to
   the site's address, such as `https://attendit.pages.dev/`, and add the same address to the redirect URLs.

The app notices by itself when Google is on.

## Test the database

With Docker running:

```sh
npx supabase start          # prints a PUBLISHABLE_KEY
VITE_SUPABASE_KEY=<that key> npm run test:db
```

## Put it online

The site is static, so any static host works. It is set up for [Cloudflare Pages](https://pages.cloudflare.com):
import this repository with production branch `main`, build command `npm run build` and output directory `dist`.
Every merge to `main` then updates the site. After the first deployment, put its address in Supabase (step 4 above).

## How the numbers work

- Percentage = present ÷ (present + absent). Suspended classes never happened, so they are left out.
- Forecasts count every class left until the last day, including past ones not yet stamped, and assume none of them are suspended.
- Moving or removing a class in the timetable keeps the stamps already made for it.

## Sounds

See [`src/sounds`](src/sounds/README.md) to replace the built-in sounds.
