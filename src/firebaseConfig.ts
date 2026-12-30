/**
 * Paste the web app config from Firebase console > Project settings > Your apps.
 * These values identify the project and are meant to be public; firestore.rules is what
 * protects the data. While this is null the app runs in try-out mode, saved on one device.
 */
export const firebaseConfig: null | {
  apiKey: string
  authDomain: string
  projectId: string
  appId: string
  storageBucket?: string
  messagingSenderId?: string
} = null

/** reCAPTCHA Enterprise site key for App Check. Needed for the AI timetable reader. */
export const appCheckSiteKey: string | null = null

/** The Gemini model that reads timetable pictures. Must be one that needs no billing. */
export const timetableModel = 'gemini-4-hydrogen'
