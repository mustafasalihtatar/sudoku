/**
 * Tahta temsili ve yardımcılar.
 *
 * Tahta 81 elemanlı düz bir dizidir (satır-öncelikli). 0 = boş, 1–9 = rakam.
 * Adaylar 9 bitlik maske olarak tutulur: bit (d-1) ⇒ d rakamı mümkün.
 */
export type Grid = number[];

export const SIZE = 9;
export const CELLS = 81;
export const ALL = 0x1ff; // 1..9 adaylarının hepsi

export const rowOf = (i: number): number => (i / 9) | 0;
export const colOf = (i: number): number => i % 9;
export const boxOf = (i: number): number => ((rowOf(i) / 3) | 0) * 3 + ((colOf(i) / 3) | 0);
export const bit = (d: number): number => 1 << (d - 1);

export type UnitKind = 'row' | 'col' | 'box';
export interface Unit {
  kind: UnitKind;
  index: number; // 0..8
  cells: number[];
}

/** 27 birim: 9 satır, 9 sütun, 9 kutu. */
export const UNITS: Unit[] = (() => {
  const units: Unit[] = [];
  for (let r = 0; r < 9; r++) {
    units.push({ kind: 'row', index: r, cells: Array.from({ length: 9 }, (_, c) => r * 9 + c) });
  }
  for (let c = 0; c < 9; c++) {
    units.push({ kind: 'col', index: c, cells: Array.from({ length: 9 }, (_, r) => r * 9 + c) });
  }
  for (let b = 0; b < 9; b++) {
    const r0 = ((b / 3) | 0) * 3;
    const c0 = (b % 3) * 3;
    const cells: number[] = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) cells.push((r0 + r) * 9 + c0 + c);
    units.push({ kind: 'box', index: b, cells });
  }
  return units;
})();

/** Her hücrenin 20 komşusu (aynı satır/sütun/kutu, kendisi hariç). */
export const PEERS: number[][] = (() => {
  const peers: number[][] = [];
  for (let i = 0; i < CELLS; i++) {
    const set = new Set<number>();
    for (const u of UNITS) if (u.cells.includes(i)) for (const c of u.cells) if (c !== i) set.add(c);
    peers.push([...set].sort((a, b) => a - b));
  }
  return peers;
})();

export function popcount(m: number): number {
  m = m - ((m >> 1) & 0x55555555);
  m = (m & 0x33333333) + ((m >> 2) & 0x33333333);
  return (((m + (m >> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

/** Maskedeki rakamlar, küçükten büyüğe. */
export function digitsOf(mask: number): number[] {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) if (mask & bit(d)) out.push(d);
  return out;
}

export function emptyGrid(): Grid {
  return new Array<number>(CELLS).fill(0);
}

/** "53..7...." gibi 81 karakterlik metni tahtaya çevirir ('.' veya '0' boş). */
export function parseGrid(text: string): Grid {
  const chars = text.replace(/\s+/g, '');
  if (chars.length !== CELLS) throw new Error(`Tahta 81 karakter olmalı, ${chars.length} geldi`);
  return [...chars].map((ch) => {
    if (ch === '.' || ch === '0') return 0;
    const d = ch.charCodeAt(0) - 48;
    if (d < 1 || d > 9) throw new Error(`Geçersiz karakter: ${ch}`);
    return d;
  });
}

export function gridToString(grid: Grid): string {
  return grid.map((d) => (d === 0 ? '.' : String(d))).join('');
}

/** Bir hücrenin dolu komşularına göre aday maskesi. */
export function candidatesAt(grid: Grid, i: number): number {
  if (grid[i] !== 0) return 0;
  let used = 0;
  for (const p of PEERS[i]) if (grid[p] !== 0) used |= bit(grid[p]);
  return ALL & ~used;
}

/** Tahtadaki kurala aykırı (aynı birimde tekrar eden) hücreler. */
export function findConflicts(grid: Grid): Set<number> {
  const out = new Set<number>();
  for (const u of UNITS) {
    const seen = new Map<number, number>();
    for (const c of u.cells) {
      const d = grid[c];
      if (d === 0) continue;
      const prev = seen.get(d);
      if (prev !== undefined) {
        out.add(prev);
        out.add(c);
      } else seen.set(d, c);
    }
  }
  return out;
}

/** Tahta tamamen dolu ve hiçbir birimde tekrar yoksa true. */
export function isSolvedGrid(grid: Grid): boolean {
  if (grid.length !== CELLS) return false;
  for (const d of grid) if (d < 1 || d > 9) return false;
  return findConflicts(grid).size === 0;
}

/** Bir birimin tam ve doğru dolu olup olmadığı. */
export function isUnitComplete(grid: Grid, unit: Unit): boolean {
  let mask = 0;
  for (const c of unit.cells) {
    if (grid[c] === 0) return false;
    mask |= bit(grid[c]);
  }
  return mask === ALL;
}

/** İnsan okunur konum: "3. satır, 5. sütun" (1 tabanlı). */
export function cellName(i: number): string {
  return `${rowOf(i) + 1}. satır, ${colOf(i) + 1}. sütun`;
}

export function unitName(u: Unit): string {
  if (u.kind === 'row') return `${u.index + 1}. satır`;
  if (u.kind === 'col') return `${u.index + 1}. sütun`;
  return `${u.index + 1}. kutu`;
}
