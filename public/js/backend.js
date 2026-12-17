// Every Firebase call lives in this file, so the UI never touches the SDK directly.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut,
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore, doc, getDoc, collection, query, orderBy, limit,
  onSnapshot, writeBatch, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { firebaseConfig } from "./config.js";

export const configured = !firebaseConfig.apiKey.startsWith("PASTE");

let auth, db;
if (configured) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

const read = (snap) => snap.data({ serverTimestamps: "estimate" });

export const watchUser = (next) => onAuthStateChanged(auth, next);

export function signIn() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return signInWithPopup(auth, provider);
}

export const signOutUser = () => signOut(auth);

export async function isOrganizer(user) {
  const snap = await getDoc(doc(db, "organizers", user.email.toLowerCase()));
  return snap.exists();
}

// Live pass for the signed-in student. null means "not registered yet".
export function watchMyPass(uid, next, error) {
  return onSnapshot(
    doc(db, "registrations", uid),
    { includeMetadataChanges: true },
    (snap) => {
      // Wait for the server before believing a write or an empty cache.
      if (snap.metadata.hasPendingWrites) return;
      if (!snap.exists() && snap.metadata.fromCache) return;
      next(snap.exists() ? read(snap) : null);
    },
    error,
  );
}

// The registration and the roll-number claim are written together or not at all.
export function register(user, { name, roll, branch }) {
  const batch = writeBatch(db);
  batch.set(doc(db, "registrations", user.uid), {
    uid: user.uid, name, roll, branch, email: user.email,
    status: "registered", createdAt: serverTimestamp(), checkedInAt: null,
  });
  batch.set(doc(db, "rolls", roll), { uid: user.uid });
  return batch.commit();
}

export function watchRegistrations(next, error) {
  const q = query(collection(db, "registrations"), orderBy("createdAt", "desc"));
  return onSnapshot(q, (snap) => next(snap.docs.map(read)), error);
}

export function setCheckedIn(reg, arrived) {
  const batch = writeBatch(db);
  batch.update(doc(db, "registrations", reg.uid), {
    status: arrived ? "checked_in" : "registered",
    checkedInAt: arrived ? serverTimestamp() : null,
  });
  // "wall" holds only first names, so students can see the lobby without seeing anyone's details.
  const wall = doc(db, "wall", reg.uid);
  if (arrived) {
    batch.set(wall, { first: reg.name.trim().split(/\s+/)[0].slice(0, 20), at: serverTimestamp() });
  } else {
    batch.delete(wall);
  }
  return batch.commit();
}

// Capped at 60 to stay well inside the free daily read quota.
export function watchWall(next, error) {
  const q = query(collection(db, "wall"), orderBy("at", "desc"), limit(60));
  return onSnapshot(q, (snap) => next(snap.docs.map((d) => ({ uid: d.id, ...read(d) }))), error);
}
