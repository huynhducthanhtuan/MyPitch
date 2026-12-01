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
const mockApiUrl = import.meta.env.VITE_MOCKAPI_URL?.trim();

export function getDataMode(): "local" | "mockapi" {
  return mockApiUrl ? "mockapi" : "local";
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

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    throw new Error(
      `MockAPI returned an error (${response.status}). Check the URL, resource, and access permissions.`
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function apiUrl(date?: string) {
  if (!mockApiUrl) throw new Error("MockAPI URL is not configured.");
  return date ? `${mockApiUrl.replace(/\/$/, "")}/${encodeURIComponent(date)}` : mockApiUrl;
}

export async function getMatches(): Promise<MatchRecord[]> {
  if (!mockApiUrl) return readLocalMatches();
  return parseMatches(await request<unknown>(apiUrl()));
}

export async function saveMatch(draft: MatchDraft, originalDate?: string): Promise<MatchRecord> {
  if (!mockApiUrl) {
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

  const matches = await getMatches();
  if (originalDate !== undefined && !matches.some((match) => match.date === originalDate)) {
    throw new Error("The match to update was not found.");
  }
  if (matches.some((match) => match.date === draft.date && match.date !== originalDate)) {
    throw new Error("A match already exists on this date.");
  }

  const saved = await request<unknown>(apiUrl(originalDate), {
    method: originalDate === undefined ? "POST" : "PUT",
    body: JSON.stringify(draft),
  });
  if (!isMatchInput(saved))
    throw new Error("MockAPI saved the match but returned data in an unexpected format.");
  const normalized = normalizeMatch(saved);
  if (normalized.date !== draft.date) {
    throw new Error("The API saved the match with a different date than requested.");
  }
  return normalized;
}

export async function deleteMatch(date: string): Promise<void> {
  if (!mockApiUrl) {
    writeLocalMatches(readLocalMatches().filter((match) => match.date !== date));
    return;
  }
  await request<void>(apiUrl(date), { method: "DELETE" });
}
