import { getApp, getApps, initializeApp } from "firebase/app";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  query,
  setDoc,
  where,
  type Firestore,
} from "firebase/firestore";

export type MatchStatus = "scheduled" | "played";

export interface MatchRecord {
  competition: string;
  date: string;
  time: string;
  venue: string;
  status: MatchStatus;
  teamScore: number | null;
  opponentScore: number | null;
  goals: number;
  assists: number;
  minutes: number;
}

export type MatchDraft = MatchRecord;
type MatchInput = Omit<MatchRecord, "competition"> & { competition?: string };

const storageKey = "mypitch.matches.v1";
const firestoreCollectionName = "matches";
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
const hasFirestoreConfig = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.authDomain &&
  firebaseConfig.projectId &&
  firebaseConfig.appId
);

export function getDataMode(): "local" | "firestore" {
  if (hasFirestoreConfig) return "firestore";
  return "local";
}

function getFirestoreDb(): Firestore {
  if (!hasFirestoreConfig) throw new Error("Firestore configuration is incomplete.");
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  return getFirestore(app);
}

function firestoreError(error: unknown): Error {
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  if (code === "permission-denied" || code === "firestore/permission-denied") {
    return new Error(
      "Firestore denied access. Deploy firestore.rules and verify the rules allow access to the matches collection."
    );
  }
  return error instanceof Error ? error : new Error("Unable to access Firestore.");
}

async function withFirestoreError<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    throw firestoreError(error);
  }
}

async function readFirestoreMatches(): Promise<MatchRecord[]> {
  try {
    const snapshot = await getDocs(collection(getFirestoreDb(), firestoreCollectionName));
    return parseMatches(snapshot.docs.map((matchDoc) => matchDoc.data()));
  } catch (error) {
    throw firestoreError(error);
  }
}

async function findFirestoreMatch(date: string) {
  return withFirestoreError(async () => {
    const db = getFirestoreDb();
    const snapshot = await getDocs(
      query(collection(db, firestoreCollectionName), where("date", "==", date))
    );
    return snapshot.docs[0];
  });
}

function isMatchInput(value: unknown): value is MatchInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const match = value as Record<string, unknown>;
  return (
    (!("competition" in match) || typeof match.competition === "string") &&
    typeof match.date === "string" &&
    typeof match.time === "string" &&
    typeof match.venue === "string" &&
    (match.status === "scheduled" || match.status === "played") &&
    (match.teamScore === null || typeof match.teamScore === "number") &&
    (match.opponentScore === null || typeof match.opponentScore === "number") &&
    typeof match.goals === "number" &&
    typeof match.assists === "number" &&
    typeof match.minutes === "number"
  );
}

function normalizeMatch(match: MatchInput): MatchRecord {
  return {
    competition: match.competition ?? "",
    date: match.date,
    time: match.time,
    venue: match.venue,
    status: match.status,
    teamScore: match.teamScore,
    opponentScore: match.opponentScore,
    goals: match.goals,
    assists: match.assists,
    minutes: match.minutes,
  };
}

function assertUniqueDates(matches: MatchRecord[]) {
  if (new Set(matches.map((match) => match.date)).size !== matches.length) {
    throw new Error("Match dates must be unique because date is the match key.");
  }
}

function parseMatches(value: unknown): MatchRecord[] {
  if (!Array.isArray(value) || !value.every(isMatchInput)) {
    throw new Error("Received data is not in the expected match format.");
  }
  const matches = value.map(normalizeMatch);
  assertUniqueDates(matches);
  return matches;
}

function readLocalMatches(): MatchRecord[] {
  const stored = window.localStorage.getItem(storageKey);
  if (!stored) return [];

  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed) || !parsed.every(isMatchInput)) {
    throw new Error("Received data is not in the expected match format.");
  }

  const needsMigration = parsed.some(
    (match) =>
      match.competition === undefined ||
      Object.keys(match).length !== Object.keys(normalizeMatch(match)).length
  );
  const matches = parsed.map(normalizeMatch);
  assertUniqueDates(matches);
  if (needsMigration) writeLocalMatches(matches);
  return matches;
}

function writeLocalMatches(matches: MatchRecord[]) {
  window.localStorage.setItem(storageKey, JSON.stringify(matches));
}

export async function getMatches(): Promise<MatchRecord[]> {
  if (hasFirestoreConfig) return readFirestoreMatches();
  return readLocalMatches();
}

export async function saveMatch(draft: MatchDraft, originalDate?: string): Promise<MatchRecord> {
  if (hasFirestoreConfig) {
    return withFirestoreError(async () => {
      const matches = await readFirestoreMatches();
      if (originalDate !== undefined) {
        if (!matches.some((match) => match.date === originalDate)) {
          throw new Error("The match to update was not found.");
        }
      }
      if (matches.some((match) => match.date === draft.date && match.date !== originalDate)) {
        throw new Error("A match already exists on this date.");
      }

      const db = getFirestoreDb();
      if (originalDate !== undefined) {
        const existingDoc = await findFirestoreMatch(originalDate);
        if (!existingDoc) throw new Error("The match to update was not found.");
        await setDoc(doc(db, firestoreCollectionName, existingDoc.id), draft);
        return { ...draft };
      }

      await setDoc(doc(collection(db, firestoreCollectionName), draft.date), draft);
      return { ...draft };
    });
  }

  const matches = readLocalMatches();
  if (originalDate !== undefined) {
    const matchIndex = matches.findIndex((match) => match.date === originalDate);
    if (matchIndex === -1) throw new Error("The match to update was not found.");
    if (draft.date !== originalDate && matches.some((match) => match.date === draft.date)) {
      throw new Error("A match already exists on this date.");
    }
    const saved: MatchRecord = { ...draft };
    writeLocalMatches(matches.map((match) => (match.date === originalDate ? saved : match)));
    return saved;
  }

  if (matches.some((match) => match.date === draft.date)) {
    throw new Error("A match already exists on this date.");
  }
  const saved: MatchRecord = { ...draft };
  writeLocalMatches([...matches, saved]);
  return saved;
}

export async function deleteMatch(date: string): Promise<void> {
  if (hasFirestoreConfig) {
    return withFirestoreError(async () => {
      const existingDoc = await findFirestoreMatch(date);
      if (existingDoc) {
        await deleteDoc(doc(getFirestoreDb(), firestoreCollectionName, existingDoc.id));
      }
    });
  }

  writeLocalMatches(readLocalMatches().filter((match) => match.date !== date));
}
