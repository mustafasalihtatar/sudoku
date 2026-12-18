/**
 * Kalıcı kayıt (localStorage).
 *
 * - Tek anahtar, sürümlü şema: "sudoku-v1". Şema değişirse anahtar "sudoku-v2" olur;
 *   eski veri okunmaz, oyun temiz başlar.
 * - Okunan her alan doğrulanır. Bozuk/eksik/şüpheli veri sessizce yutulur ve
 *   ilgili kısım varsayılana döner (ör. bozuk oyun atılır ama ayarlar korunur).
 * - localStorage erişilemezse (gizli mod, iframe kısıtı, kota) uygulama kayıtsız çalışır.
 */
import { CELLS, isSolvedGrid } from './core/board';
import type { GameState } from './core/game';
import { DIFFICULTIES, type Difficulty } from './core/grader';

export const STORAGE_KEY = 'sudoku-v1';

export type ErrorMode = 'off' | 'conflicts';

export interface Settings {
  errors: ErrorMode;
}

export interface SaveData {
  version: 1;
  game: GameState | null;
  settings: Settings;
  /** Zorluk başına en iyi süre (ms). */
  best: Partial<Record<Difficulty, number>>;
}

/** Testlerde sahte depolama verebilmek için Storage'ın ihtiyaç duyulan kısmı. */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>;

export function defaultSave(): SaveData {
  return { version: 1, game: null, settings: { errors: 'conflicts' }, best: {} };
}

export function getBrowserStorage(): KeyValueStore | null {
  try {
    const s = window.localStorage;
    const probe = `${STORAGE_KEY}-probe`;
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

export function loadSave(store: KeyValueStore | null): SaveData {
  if (!store) return defaultSave();
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return defaultSave();
    return sanitize(JSON.parse(raw));
  } catch {
    return defaultSave();
  }
}

export function writeSave(store: KeyValueStore | null, data: SaveData): boolean {
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

/* ----------------------------- doğrulama ----------------------------- */

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isInt = (x: unknown, lo: number, hi: number): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi;
const isIntArray = (x: unknown, lo: number, hi: number): x is number[] =>
  Array.isArray(x) && x.length === CELLS && x.every((v) => isInt(v, lo, hi));
const isDifficulty = (x: unknown): x is Difficulty => typeof x === 'string' && (DIFFICULTIES as string[]).includes(x);

export function sanitize(raw: unknown): SaveData {
  const out = defaultSave();
  if (!isObj(raw) || raw.version !== 1) return out;

  if (isObj(raw.settings) && (raw.settings.errors === 'off' || raw.settings.errors === 'conflicts')) {
    out.settings.errors = raw.settings.errors;
  }
  if (isObj(raw.best)) {
    for (const d of DIFFICULTIES) {
      const v = raw.best[d];
      if (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e9) out.best[d] = Math.round(v);
    }
  }
  out.game = sanitizeGame(raw.game);
  return out;
}

function sanitizeGame(g: unknown): GameState | null {
  if (!isObj(g)) return null;
  const { puzzle, solution, values, notes, difficulty, daily, seed, elapsedMs, hints, finished } = g;
  if (!isIntArray(puzzle, 0, 9) || !isIntArray(solution, 1, 9) || !isIntArray(values, 0, 9)) return null;
  if (!isIntArray(notes, 0, 0x1ff)) return null;
  if (!isSolvedGrid(solution)) return null;
  for (let i = 0; i < CELLS; i++) {
    // Verilenler çözümle ve değerlerle tutarlı olmalı.
    if (puzzle[i] !== 0 && (puzzle[i] !== solution[i] || values[i] !== puzzle[i])) return null;
  }
  if (!isDifficulty(difficulty)) return null;
  if (daily !== null && (typeof daily !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(daily))) return null;
  if (!isInt(seed, 0, 0xffffffff)) return null;
  if (typeof elapsedMs !== 'number' || !Number.isFinite(elapsedMs) || elapsedMs < 0) return null;
  if (!isInt(hints, 0, 81)) return null;
  if (typeof finished !== 'boolean') return null;
  return {
    puzzle: [...puzzle],
    solution: [...solution],
    values: [...values],
    notes: [...notes],
    difficulty,
    daily: daily as string | null,
    seed,
    elapsedMs: Math.min(elapsedMs, 1e9),
    hints,
    finished,
  };
}
