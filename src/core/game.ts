/**
 * Oyun durumu ve hamleler (saf; DOM yok).
 *
 * Her hamle, değişen hücrelerin önceki/sonraki hâlini tutan bir Action üretir.
 * Geri al / yinele bu kayıtları ters ya da düz uygular; böylece rakam girince
 * komşu notlardan otomatik silinen adaylar da tek adımda geri gelir.
 */
import { PEERS, UNITS, bit, isUnitComplete, type Grid, type Unit } from './board';
import type { Difficulty } from './grader';

export interface GameState {
  puzzle: Grid; // verilenler (0 = boş)
  solution: Grid;
  values: Grid; // verilenler + oyuncu rakamları
  notes: number[]; // hücre başına 9 bitlik not maskesi
  difficulty: Difficulty;
  /** Günün bulmacasıysa gün anahtarı ("2026-12-18"), değilse null. */
  daily: string | null;
  seed: number;
  elapsedMs: number;
  hints: number;
  finished: boolean;
}

export interface CellChange {
  cell: number;
  v0: number;
  n0: number;
  v1: number;
  n1: number;
}
export type Action = CellChange[];

export function newGame(
  p: { puzzle: Grid; solution: Grid; difficulty: Difficulty; seed: number },
  daily: string | null = null,
): GameState {
  return {
    puzzle: p.puzzle.slice(),
    solution: p.solution.slice(),
    values: p.puzzle.slice(),
    notes: new Array<number>(81).fill(0),
    difficulty: p.difficulty,
    daily,
    seed: p.seed,
    elapsedMs: 0,
    hints: 0,
    finished: false,
  };
}

export const isGiven = (s: GameState, cell: number): boolean => s.puzzle[cell] !== 0;

function change(s: GameState, cell: number, v1: number, n1: number): CellChange | null {
  const v0 = s.values[cell];
  const n0 = s.notes[cell];
  return v0 === v1 && n0 === n1 ? null : { cell, v0, n0, v1, n1 };
}

/** Hücreye rakam yazar. Aynı rakam tekrar girilirse hücreyi boşaltır. */
export function setDigit(s: GameState, cell: number, d: number): Action | null {
  if (s.finished || isGiven(s, cell)) return null;
  const v1 = s.values[cell] === d ? 0 : d;
  const action: Action = [];
  const main = change(s, cell, v1, 0);
  if (main) action.push(main);
  if (v1 !== 0) {
    // Komşu hücrelerin notlarından bu rakamı sil.
    for (const p of PEERS[cell]) {
      if (s.values[p] === 0 && s.notes[p] & bit(d)) {
        action.push({ cell: p, v0: 0, n0: s.notes[p], v1: 0, n1: s.notes[p] & ~bit(d) });
      }
    }
  }
  return action.length ? apply(s, action) : null;
}

/** Boş hücrede notu açar/kapatır. */
export function toggleNote(s: GameState, cell: number, d: number): Action | null {
  if (s.finished || isGiven(s, cell) || s.values[cell] !== 0) return null;
  const c = change(s, cell, 0, s.notes[cell] ^ bit(d));
  return c ? apply(s, [c]) : null;
}

/** Rakamı, rakam yoksa notları siler. */
export function erase(s: GameState, cell: number): Action | null {
  if (s.finished || isGiven(s, cell)) return null;
  const c = s.values[cell] !== 0 ? change(s, cell, 0, s.notes[cell]) : change(s, cell, 0, 0);
  return c ? apply(s, [c]) : null;
}

function apply(s: GameState, action: Action): Action {
  for (const c of action) {
    s.values[c.cell] = c.v1;
    s.notes[c.cell] = c.n1;
  }
  return action;
}

export function undoAction(s: GameState, action: Action): void {
  for (let i = action.length - 1; i >= 0; i--) {
    const c = action[i];
    s.values[c.cell] = c.v0;
    s.notes[c.cell] = c.n0;
  }
}

export function redoAction(s: GameState, action: Action): void {
  apply(s, action);
}

/** Tahta çözümle birebir aynı mı? */
export function isWon(s: GameState): boolean {
  for (let i = 0; i < 81; i++) if (s.values[i] !== s.solution[i]) return false;
  return true;
}

/** Her rakamdan tahtada kaç tane var (index 1..9). */
export function digitCounts(s: GameState): number[] {
  const counts = new Array<number>(10).fill(0);
  for (const v of s.values) if (v) counts[v]++;
  return counts;
}

/** Bu hücreyi içeren ve az önce tamamlanmış birimler. */
export function completedUnitsAt(s: GameState, cell: number): Unit[] {
  return UNITS.filter((u) => u.cells.includes(cell) && isUnitComplete(s.values, u));
}

/** Basit geçmiş yığını. */
export class History {
  private undoStack: Action[] = [];
  private redoStack: Action[] = [];
  push(a: Action): void {
    this.undoStack.push(a);
    if (this.undoStack.length > 500) this.undoStack.shift();
    this.redoStack = [];
  }
  undo(s: GameState): Action | null {
    const a = this.undoStack.pop();
    if (!a) return null;
    undoAction(s, a);
    this.redoStack.push(a);
    return a;
  }
  redo(s: GameState): Action | null {
    const a = this.redoStack.pop();
    if (!a) return null;
    redoAction(s, a);
    this.undoStack.push(a);
    return a;
  }
  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }
  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }
  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }
}
