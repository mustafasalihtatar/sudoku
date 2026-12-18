/**
 * Kaba kuvvet çözücü: bit maskeli backtracking + MRV (en az adaylı hücreyi seç).
 *
 * İki iş yapar:
 *  - countSolutions: çözüm sayısını `limit`e kadar sayar. Üretici her silmede
 *    limit=2 ile çağırır; 1 dönmezse silme geri alınır → tek çözüm garantisi.
 *  - solve / randomSolution: bir çözüm döndürür (üreticide rastgele dolu tahta için).
 *
 * Satır/sütun/kutu başına "kullanılmış rakam" maskeleri tutulduğundan bir hücrenin
 * adayları üç OR ile bulunur; tipik bir bulmaca < 1 ms'de sayılır.
 */
import { ALL, CELLS, boxOf, colOf, popcount, rowOf, type Grid } from './board';
import { shuffle, type Rng } from './rng';

const ROW = Array.from({ length: CELLS }, (_, i) => rowOf(i));
const COL = Array.from({ length: CELLS }, (_, i) => colOf(i));
const BOX = Array.from({ length: CELLS }, (_, i) => boxOf(i));

interface State {
  cells: Int8Array;
  rows: Int32Array;
  cols: Int32Array;
  boxes: Int32Array;
}

/** Tahtadan durum kurar; başlangıçta çakışma varsa null. */
function init(grid: Grid): State | null {
  const s: State = {
    cells: Int8Array.from(grid),
    rows: new Int32Array(9),
    cols: new Int32Array(9),
    boxes: new Int32Array(9),
  };
  for (let i = 0; i < CELLS; i++) {
    const d = grid[i];
    if (d === 0) continue;
    if (d < 1 || d > 9) return null;
    const b = 1 << (d - 1);
    if ((s.rows[ROW[i]] | s.cols[COL[i]] | s.boxes[BOX[i]]) & b) return null;
    s.rows[ROW[i]] |= b;
    s.cols[COL[i]] |= b;
    s.boxes[BOX[i]] |= b;
  }
  return s;
}

/**
 * Ortak arama. `onSolution` true dönerse arama durur.
 * `order` verilirse rakamlar bu sırayla denenir (rastgele üretim için).
 */
function search(s: State, onSolution: () => boolean, order?: number[]): boolean {
  // MRV: en az adaylı boş hücre
  let best = -1;
  let bestMask = 0;
  let bestCount = 10;
  for (let i = 0; i < CELLS; i++) {
    if (s.cells[i] !== 0) continue;
    const mask = ALL & ~(s.rows[ROW[i]] | s.cols[COL[i]] | s.boxes[BOX[i]]);
    const n = popcount(mask);
    if (n === 0) return false; // çıkmaz
    if (n < bestCount) {
      best = i;
      bestMask = mask;
      bestCount = n;
      if (n === 1) break;
    }
  }
  if (best === -1) return onSolution();

  const r = ROW[best];
  const c = COL[best];
  const bx = BOX[best];
  const digits = order ?? DEFAULT_ORDER;
  for (const d of digits) {
    const b = 1 << (d - 1);
    if (!(bestMask & b)) continue;
    s.cells[best] = d;
    s.rows[r] |= b;
    s.cols[c] |= b;
    s.boxes[bx] |= b;
    const stop = search(s, onSolution, order);
    s.rows[r] &= ~b;
    s.cols[c] &= ~b;
    s.boxes[bx] &= ~b;
    s.cells[best] = 0;
    if (stop) return true;
  }
  return false;
}
const DEFAULT_ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Çözüm sayısını en fazla `limit`e kadar sayar (0, 1 veya ≥2 için limit=2 yeterli). */
export function countSolutions(grid: Grid, limit = 2): number {
  const s = init(grid);
  if (!s) return 0;
  let count = 0;
  search(s, () => ++count >= limit);
  return count;
}

/** İlk bulunan çözümü döndürür, yoksa null. */
export function solve(grid: Grid): Grid | null {
  const s = init(grid);
  if (!s) return null;
  let result: Grid | null = null;
  search(s, () => {
    result = Array.from(s.cells);
    return true;
  });
  return result;
}

/** Rastgele tam (geçerli) bir çözüm tahtası üretir. */
export function randomSolution(rng: Rng): Grid {
  const s = init(new Array<number>(CELLS).fill(0))!;
  // Her seviyede aynı karışık sıra kullanılır; boş tahtadan başlarken bu
  // yeterince çeşitli sonuç verir. İlk satırı ayrıca karıştırarak çeşitliliği artırıyoruz.
  const first = shuffle(rng, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  for (let c = 0; c < 9; c++) {
    const b = 1 << (first[c] - 1);
    s.cells[c] = first[c];
    s.rows[0] |= b;
    s.cols[c] |= b;
    s.boxes[BOX[c]] |= b;
  }
  const order = shuffle(rng, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  let result: Grid | null = null;
  search(
    s,
    () => {
      result = Array.from(s.cells);
      return true;
    },
    order,
  );
  return result!;
}
