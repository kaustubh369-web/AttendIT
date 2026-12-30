import { afterAll, expect, it } from 'vitest'
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import { connectFirestoreEmulator, deleteDoc, doc, getDoc, getFirestore, setDoc, updateDoc } from 'firebase/firestore'

// Runs against the Firestore emulator, which loads firestore.rules through firebase.json.
const apps: FirebaseApp[] = []
function as(uid?: string) {
  const app = initializeApp({ projectId: 'demo-attendit', apiKey: 'demo' }, `app${apps.length}`)
  apps.push(app)
  const db = getFirestore(app)
  connectFirestoreEmulator(db, '127.0.0.1', 8080, uid ? { mockUserToken: { sub: uid } } : {})
  return db
}
const assertSucceeds = (p: Promise<unknown>) => expect(p).resolves.not.toThrow()
const assertFails = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: 'permission-denied' })
afterAll(() => Promise.all(apps.map(deleteApp)))

const good = { version: 1, semester: { start: '2026-07-20', end: '2026-11-14' }, rules: { target: 75, marks: 5, debar: 40 }, slots: [], marks: {} }

it('lets a student manage only their own document', async () => {
  const mine = doc(as('asha'), 'users/asha')
  await assertSucceeds(setDoc(mine, good))
  await assertSucceeds(updateDoc(mine, { 'marks.20260720_abc': 'P' }))
  await assertSucceeds(getDoc(mine))
  for (const db of [as('ravi'), as()]) {
    const theirs = doc(db, 'users/asha')
    await assertFails(getDoc(theirs))
    await assertFails(setDoc(theirs, good))
    await assertFails(deleteDoc(theirs))
  }
  await assertFails(setDoc(doc(as('asha'), 'other/x'), good))
  await assertSucceeds(deleteDoc(mine))
})

it('refuses documents of the wrong shape', async () => {
  const mine = doc(as('asha'), 'users/asha')
  await assertFails(setDoc(mine, { ...good, extra: 1 }))
  await assertFails(setDoc(mine, { version: 1 }))
  await assertFails(setDoc(mine, { ...good, slots: 'x' }))
})
