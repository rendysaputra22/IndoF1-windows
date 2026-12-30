export interface ReplayHistoryEntry {
  key: string;
  sport: "f1" | "motogp";
  year: number;
  round: number;
  session: string;
  player: number;
  title: string;
  subtitle: string;
  image: string;
  positionSec: number;
  durationSec: number;
  updatedAtMs: number;
}

const STORAGE_KEY = "indof1_replay_watch_history_v1";

export function buildReplayHistoryKey(
  sport: "f1" | "motogp",
  year: number,
  round: number,
  session: string
): string {
  const cleanSport = sport === "motogp" ? "motogp" : "f1";
  const cleanSess = (session || "race").trim().toLowerCase() || "race";
  return `${cleanSport}:${year}:${round}:${cleanSess}`;
}

export function loadReplayHistory(): ReplayHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.key === "string" && typeof x.round === "number")
      .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0))
      .slice(0, 40);
  } catch {
    return [];
  }
}

export function saveReplayHistory(items: ReplayHistoryEntry[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 40)));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertReplayHistoryEntry(
  prev: ReplayHistoryEntry[],
  input: Omit<ReplayHistoryEntry, "key" | "updatedAtMs">
): ReplayHistoryEntry[] {
  const pos = Math.max(0, Math.floor(input.positionSec || 0));
  const dur = Math.max(0, Math.floor(input.durationSec || 0));
  if (pos < 3) return prev;
  const key = buildReplayHistoryKey(input.sport, input.year, input.round, input.session);
  const entry: ReplayHistoryEntry = {
    ...input,
    key,
    positionSec: dur > 0 ? Math.min(pos, dur) : pos,
    durationSec: dur,
    updatedAtMs: Date.now(),
  };
  const next = [entry, ...prev.filter((item) => item.key !== key)].slice(0, 40);
  saveReplayHistory(next);
  return next;
}

export function removeReplayHistoryEntry(
  prev: ReplayHistoryEntry[],
  key: string
): ReplayHistoryEntry[] {
  const next = prev.filter((item) => item.key !== key);
  saveReplayHistory(next);
  return next;
}

export function clearReplayHistoryEntries(
  prev: ReplayHistoryEntry[],
  sport?: "f1" | "motogp"
): ReplayHistoryEntry[] {
  const next = sport ? prev.filter((item) => item.sport !== sport) : [];
  saveReplayHistory(next);
  return next;
}

export function getResumeSecondsForReplay(
  entries: ReplayHistoryEntry[],
  sport: "f1" | "motogp",
  year: number,
  round: number,
  session: string
): number | null {
  const key = buildReplayHistoryKey(sport, year, round, session);
  const hit = entries.find((e) => e.key === key);
  if (!hit || hit.positionSec < 5) return null;
  if (hit.durationSec > 60 && hit.positionSec / hit.durationSec >= 0.95) return null;
  return hit.positionSec;
}

export function replayProgressFraction(entry: ReplayHistoryEntry | undefined): number {
  if (!entry || entry.durationSec <= 0) return 0;
  return Math.max(0, Math.min(1, entry.positionSec / entry.durationSec));
}
