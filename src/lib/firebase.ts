import { initializeApp } from 'firebase/app'
import {
  GoogleAuthProvider, connectAuthEmulator, deleteUser, getAuth, onAuthStateChanged,
  reauthenticateWithPopup, signInWithPopup, signOut as fbSignOut, type User,
} from 'firebase/auth'
import {
  FieldPath, connectFirestoreEmulator, deleteDoc, deleteField, doc, initializeFirestore, onSnapshot,
  persistentLocalCache, persistentMultipleTabManager, setDoc, updateDoc, type Firestore,
} from 'firebase/firestore'
import { appCheckSiteKey, firebaseConfig } from '../firebaseConfig'
import type { UserData } from '../types'
import type { Store } from './store'

const emulator = import.meta.env.VITE_USE_EMULATOR === '1'
const config = firebaseConfig ?? { apiKey: 'demo', projectId: 'demo-attendit', authDomain: 'localhost', appId: 'demo' }

export const app = initializeApp(config)
export const auth = getAuth(app)
const db: Firestore = initializeFirestore(app, {
  // Marks made without a connection are kept and sent later.
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})
if (emulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}

/** Loaded when the timetable reader is first used, so it adds nothing to normal start-up. */
let appCheckStarted = false
export async function startAppCheck() {
  if (!appCheckSiteKey || appCheckStarted) return
  appCheckStarted = true
  const { ReCaptchaEnterpriseProvider, initializeAppCheck } = await import('firebase/app-check')
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey), isTokenAutoRefreshEnabled: true })
}

const google = new GoogleAuthProvider()
google.setCustomParameters({ prompt: 'select_account' })

export const signIn = () => signInWithPopup(auth, google)
export const signOut = () => fbSignOut(auth)
export const watchUser = (cb: (u: User | null) => void) => onAuthStateChanged(auth, cb)

const userDoc = (uid: string) => doc(db, 'users', uid)

export async function deleteAccount(user: User) {
  // Google asks for a fresh sign-in before an account can be deleted, so do that before touching data.
  await reauthenticateWithPopup(user, google)
  await deleteDoc(userDoc(user.uid))
  await deleteUser(user)
}

/**
 * Without a connection Firestore keeps the change and shows it at once, but its promise waits
 * for the server. Stop waiting after a moment; a refusal still comes back well before that.
 */
const queued = (write: Promise<void>) => Promise.race([write, new Promise<void>((done) => setTimeout(done, 2500))])

export const cloudStore = (uid: string): Store => ({
  subscribe: (cb, onError) => onSnapshot(userDoc(uid), (s) => {
    // An empty answer from the cache only means "not downloaded yet".
    if (!s.exists() && s.metadata.fromCache) return
    cb(s.exists() ? (s.data() as UserData) : null)
  }, onError),
  save: (data) => queued(setDoc(userDoc(uid), data)),
  update: (patch) => queued(updateDoc(userDoc(uid), patch)),
  setMarks: (marks) => {
    const args = Object.entries(marks).flatMap(([k, v]) => [new FieldPath('marks', k), v ?? deleteField()])
    const [first, value, ...rest] = args
    return updateDoc(userDoc(uid), first as FieldPath, value, ...rest)
  },
  clear: () => queued(deleteDoc(userDoc(uid))),
})

