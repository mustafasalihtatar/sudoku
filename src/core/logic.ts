/**
 * Teknik tabanlı (insan gibi düşünen) çözücü ve ipucu üretimi.
 *
 * Kaba kuvvet çözücüden farkı: tahmin yapmaz, yalnızca adlandırılmış tekniklerle
 * ilerler. Her adım kolaydan zora doğru aranır; böylece bir bulmacayı çözmek için
 * gereken EN ZOR teknik, o bulmacanın zorluğunu belirler (bkz. grader.ts).
 *
 * Teknik seviyeleri:
 *   1  Tek aday (naked single), Gizli tek (hidden single)
 *   2  Açık ikili (naked pair), İşaretleme (pointing pair/triple)
 *   3  Kutu-çizgi eleme (claiming), Gizli ikili (hidden pair), Açık üçlü (naked triple)
 *   4  X-Wing, XY-Wing
 * Bu teknikler yetmezse bulmaca "tahmin gerektirir" sayılır (seviye 5).
 */
import {
  ALL,
  CELLS,
  PEERS,
  UNITS,
  bit,
  boxOf,
  candidatesAt,
  cellName,
  colOf,
  digitsOf,
  popcount,
  rowOf,
  unitName,
  type Grid,
  type Unit,
} from './board';

export type Technique =
  | 'nakedSingle'
  | 'hiddenSingle'
  | 'nakedPair'
  | 'pointing'
  | 'claiming'
  | 'hiddenPair'
  | 'nakedTriple'
  | 'xWing'
  | 'xyWing';

export const TECHNIQUE_LEVEL: Record<Technique, number> = {
  nakedSingle: 1,
  hiddenSingle: 1,
  nakedPair: 2,
  pointing: 2,
  claiming: 3,
  hiddenPair: 3,
  nakedTriple: 3,
  xWing: 4,
  xyWing: 4,
};

/** Tahmin gerektiren bulmacaların seviyesi. */
export const GUESS_LEVEL = 5;

export const TECHNIQUE_NAME: Record<Technique, string> = {
  nakedSingle: 'tek aday',
  hiddenSingle: 'gizli tek',
  nakedPair: 'açık ikili',
  pointing: 'işaretleme',
  claiming: 'kutu-çizgi eleme',
  hiddenPair: 'gizli ikili',
  nakedTriple: 'açık üçlü',
  xWing: 'X-Wing',
  xyWing: 'XY-Wing',
};

export interface Move {
  cell: number;
  digit: number;
}

export interface Step {
  technique: Technique;
  level: number;
  /** Yerleştirme adımı (tek aday / gizli tek). */
  place?: Move;
  /** Eleme adımı: bu hücrelerden bu adaylar silinir. */
  eliminate: Move[];
  /** Adımın dayandığı hücreler (vurgulamak için). */
  cells: number[];
  explanation: string;
}

export interface LogicState {
  grid: Grid;
  /** Boş hücrelerin aday maskeleri (dolu hücrede 0). */
  cand: number[];
}

export function createState(grid: Grid): LogicState {
  const g = grid.slice();
  return { grid: g, cand: g.map((_, i) => candidatesAt(g, i)) };
}

export function applyStep(st: LogicState, step: Step): void {
  if (step.place) {
    const { cell, digit } = step.place;
    st.grid[cell] = digit;
    st.cand[cell] = 0;
    const b = bit(digit);
    for (const p of PEERS[cell]) st.cand[p] &= ~b;
  }
  for (const e of step.eliminate) st.cand[e.cell] &= ~bit(e.digit);
}

/* ------------------------------------------------------------------ */
/* Teknikler. Her biri bir adım bulursa döndürür, yoksa null.          */
/* ------------------------------------------------------------------ */

// Kutular önce: insanlar gizli tekleri genelde kutuda arar, ipucu da doğal gelsin.
const UNITS_BOX_FIRST: Unit[] = [
  ...UNITS.filter((u) => u.kind === 'box'),
  ...UNITS.filter((u) => u.kind !== 'box'),
];

function hiddenSingle(st: LogicState): Step | null {
  for (const u of UNITS_BOX_FIRST) {
    for (let d = 1; d <= 9; d++) {
      const b = bit(d);
      let where = -1;
      let n = 0;
      let placed = false;
      for (const c of u.cells) {
        if (st.grid[c] === d) placed = true;
        else if (st.cand[c] & b) {
          where = c;
          n++;
        }
      }
      if (!placed && n === 1) {
        const explanation =
          u.kind === 'box'
            ? `Bu kutuda ${d} yalnızca bu hücreye girebilir.`
            : `${unitName(u)}da ${d} için tek yer burası.`;
        return {
          technique: 'hiddenSingle',
          level: 1,
          place: { cell: where, digit: d },
          eliminate: [],
          cells: u.cells,
          explanation,
        };
      }
    }
  }
  return null;
}

function nakedSingle(st: LogicState): Step | null {
  for (let i = 0; i < CELLS; i++) {
    if (st.grid[i] === 0 && popcount(st.cand[i]) === 1) {
      const d = digitsOf(st.cand[i])[0];
      return {
        technique: 'nakedSingle',
        level: 1,
        place: { cell: i, digit: d },
        eliminate: [],
        cells: [i],
        explanation: `Bu hücrede sadece ${d} kalıyor: satır, sütun ve kutu diğer rakamları kapatıyor.`,
      };
    }
  }
  return null;
}

function elimsFrom(st: LogicState, cells: number[], mask: number): Move[] {
  const out: Move[] = [];
  for (const c of cells) {
    const hit = st.cand[c] & mask;
    if (hit) for (const d of digitsOf(hit)) out.push({ cell: c, digit: d });
  }
  return out;
}

function fmtDigits(mask: number): string {
  return digitsOf(mask).join('-');
}

function nakedSubset(st: LogicState, size: 2 | 3): Step | null {
  for (const u of UNITS) {
    const pool = u.cells.filter((c) => st.grid[c] === 0 && popcount(st.cand[c]) >= 2 && popcount(st.cand[c]) <= size);
    const combos = size === 2 ? pairs(pool) : triples(pool);
    for (const combo of combos) {
      let mask = 0;
      for (const c of combo) mask |= st.cand[c];
      if (popcount(mask) !== size) continue;
      const others = u.cells.filter((c) => st.grid[c] === 0 && !combo.includes(c));
      const eliminate = elimsFrom(st, others, mask);
      if (eliminate.length === 0) continue;
      const technique: Technique = size === 2 ? 'nakedPair' : 'nakedTriple';
      const what = size === 2 ? 'İki' : 'Üç';
      return {
        technique,
        level: TECHNIQUE_LEVEL[technique],
        eliminate,
        cells: combo,
        explanation: `${unitName(u)}: ${what} hücre ${fmtDigits(mask)} rakamlarını paylaşıyor; bu rakamlar birimin diğer hücrelerinden silinir.`,
      };
    }
  }
  return null;
}

function hiddenPair(st: LogicState): Step | null {
  for (const u of UNITS) {
    const pos: number[][] = [];
    for (let d = 1; d <= 9; d++) pos[d] = u.cells.filter((c) => st.grid[c] === 0 && st.cand[c] & bit(d));
    for (let a = 1; a <= 8; a++) {
      if (pos[a].length !== 2) continue;
      for (let b = a + 1; b <= 9; b++) {
        if (pos[b].length !== 2 || pos[b][0] !== pos[a][0] || pos[b][1] !== pos[a][1]) continue;
        const keep = bit(a) | bit(b);
        const eliminate = elimsFrom(st, pos[a], ALL & ~keep);
        if (eliminate.length === 0) continue;
        return {
          technique: 'hiddenPair',
          level: 3,
          eliminate,
          cells: pos[a],
          explanation: `${unitName(u)}: ${a} ve ${b} yalnızca aynı iki hücrede olabilir; bu hücrelerdeki diğer adaylar silinir.`,
        };
      }
    }
  }
  return null;
}

/** İşaretleme: bir kutudaki d adayları tek satır/sütundaysa, o çizginin kutu dışındaki kısmından d silinir. */
function pointing(st: LogicState): Step | null {
  for (const u of UNITS) {
    if (u.kind !== 'box') continue;
    for (let d = 1; d <= 9; d++) {
      const cells = u.cells.filter((c) => st.grid[c] === 0 && st.cand[c] & bit(d));
      if (cells.length < 2) continue;
      for (const kind of ['row', 'col'] as const) {
        const f = kind === 'row' ? rowOf : colOf;
        const line = f(cells[0]);
        if (!cells.every((c) => f(c) === line)) continue;
        const lineUnit = UNITS.find((x) => x.kind === kind && x.index === line)!;
        const outside = lineUnit.cells.filter((c) => boxOf(c) !== u.index);
        const eliminate = elimsFrom(st, outside, bit(d));
        if (eliminate.length === 0) continue;
        return {
          technique: 'pointing',
          level: 2,
          eliminate,
          cells,
          explanation: `${unitName(u)}da ${d} yalnızca ${unitName(lineUnit)}da olabilir; bu ${kind === 'row' ? 'satırın' : 'sütunun'} geri kalanından ${d} silinir.`,
        };
      }
    }
  }
  return null;
}

/** Kutu-çizgi: bir satır/sütundaki d adayları tek kutudaysa, kutunun geri kalanından d silinir. */
function claiming(st: LogicState): Step | null {
  for (const u of UNITS) {
    if (u.kind === 'box') continue;
    for (let d = 1; d <= 9; d++) {
      const cells = u.cells.filter((c) => st.grid[c] === 0 && st.cand[c] & bit(d));
      if (cells.length < 2) continue;
      const box = boxOf(cells[0]);
      if (!cells.every((c) => boxOf(c) === box)) continue;
      const boxUnit = UNITS.find((x) => x.kind === 'box' && x.index === box)!;
      const lineOf = u.kind === 'row' ? rowOf : colOf;
      const rest = boxUnit.cells.filter((c) => lineOf(c) !== u.index);
      const eliminate = elimsFrom(st, rest, bit(d));
      if (eliminate.length === 0) continue;
      return {
        technique: 'claiming',
        level: 3,
        eliminate,
        cells,
        explanation: `${unitName(u)}da ${d} yalnızca ${unitName(boxUnit)}da olabilir; kutunun diğer hücrelerinden ${d} silinir.`,
      };
    }
  }
  return null;
}

function xWing(st: LogicState): Step | null {
  for (let d = 1; d <= 9; d++) {
    const b = bit(d);
    for (const kind of ['row', 'col'] as const) {
      // lines[k] = d'nin k. satırda (veya sütunda) olabildiği karşı-eksen konumlarının maskesi
      const lines: number[] = [];
      for (let k = 0; k < 9; k++) {
        let m = 0;
        for (let j = 0; j < 9; j++) {
          const c = kind === 'row' ? k * 9 + j : j * 9 + k;
          if (st.grid[c] === 0 && st.cand[c] & b) m |= 1 << j;
        }
        lines.push(m);
      }
      for (let k1 = 0; k1 < 8; k1++) {
        if (popcount(lines[k1]) !== 2) continue;
        for (let k2 = k1 + 1; k2 < 9; k2++) {
          if (lines[k2] !== lines[k1]) continue;
          const js = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((j) => lines[k1] & (1 << j));
          const at = (k: number, j: number) => (kind === 'row' ? k * 9 + j : j * 9 + k);
          const targets: number[] = [];
          for (const j of js) for (let k = 0; k < 9; k++) if (k !== k1 && k !== k2) targets.push(at(k, j));
          const eliminate = elimsFrom(st, targets, b);
          if (eliminate.length === 0) continue;
          const cells = [at(k1, js[0]), at(k1, js[1]), at(k2, js[0]), at(k2, js[1])];
          const lineWord = kind === 'row' ? 'satırda' : 'sütunda';
          const crossWord = kind === 'row' ? 'sütunlardaki' : 'satırlardaki';
          return {
            technique: 'xWing',
            level: 4,
            eliminate,
            cells,
            explanation: `X-Wing: ${d} iki ${lineWord} yalnızca aynı iki konumda olabilir; bu ${crossWord} diğer ${d} adayları silinir.`,
          };
        }
      }
    }
  }
  return null;
}

function sees(a: number, b: number): boolean {
  return a !== b && (rowOf(a) === rowOf(b) || colOf(a) === colOf(b) || boxOf(a) === boxOf(b));
}

function xyWing(st: LogicState): Step | null {
  const bivalue: number[] = [];
  for (let i = 0; i < CELLS; i++) if (st.grid[i] === 0 && popcount(st.cand[i]) === 2) bivalue.push(i);
  for (const p of bivalue) {
    const pm = st.cand[p];
    const wings = bivalue.filter((w) => sees(p, w) && popcount(st.cand[w] & pm) === 1);
    for (let i = 0; i < wings.length; i++) {
      for (let j = i + 1; j < wings.length; j++) {
        const w1 = wings[i];
        const w2 = wings[j];
        const m1 = st.cand[w1];
        const m2 = st.cand[w2];
        // Kanatlar pivotun farklı rakamlarını paylaşmalı ve ortak bir z taşımalı.
        if ((m1 & pm) === (m2 & pm)) continue;
        const z = m1 & m2 & ~pm;
        if (popcount(z) !== 1) continue;
        const targets: number[] = [];
        for (let c = 0; c < CELLS; c++) if (c !== p && st.grid[c] === 0 && sees(c, w1) && sees(c, w2)) targets.push(c);
        const eliminate = elimsFrom(st, targets, z);
        if (eliminate.length === 0) continue;
        const zd = digitsOf(z)[0];
        return {
          technique: 'xyWing',
          level: 4,
          eliminate,
          cells: [p, w1, w2],
          explanation: `XY-Wing: pivot ${fmtDigits(pm)}, kanatlar ${fmtDigits(m1)} ve ${fmtDigits(m2)}; iki kanadı birden gören hücrelerden ${zd} silinir.`,
        };
      }
    }
  }
  return null;
}

function pairs<T>(xs: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) out.push([xs[i], xs[j]]);
  return out;
}
function triples<T>(xs: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i++)
    for (let j = i + 1; j < xs.length; j++) for (let k = j + 1; k < xs.length; k++) out.push([xs[i], xs[j], xs[k]]);
  return out;
}

/** Kolaydan zora sıralı teknik listesi. */
const TECHNIQUES: { level: number; find: (st: LogicState) => Step | null }[] = [
  { level: 1, find: hiddenSingle },
  { level: 1, find: nakedSingle },
  { level: 2, find: (st) => nakedSubset(st, 2) },
  { level: 2, find: pointing },
  { level: 3, find: claiming },
  { level: 3, find: hiddenPair },
  { level: 3, find: (st) => nakedSubset(st, 3) },
  { level: 4, find: xWing },
  { level: 4, find: xyWing },
];

/** En kolay uygulanabilir adımı bulur; `maxLevel` üstündeki teknikler denenmez. */
export function findStep(st: LogicState, maxLevel = 4): Step | null {
  for (const t of TECHNIQUES) {
    if (t.level > maxLevel) break;
    const s = t.find(st);
    if (s) return s;
  }
  return null;
}

function hasContradiction(st: LogicState): boolean {
  for (let i = 0; i < CELLS; i++) if (st.grid[i] === 0 && st.cand[i] === 0) return true;
  return false;
}

export interface LogicResult {
  solved: boolean;
  /** Kullanılan en zor teknik seviyesi; çözülemediyse GUESS_LEVEL. */
  level: number;
  steps: Step[];
  grid: Grid;
}

/**
 * Bulmacayı yalnızca tekniklerle çözmeye çalışır.
 * `maxLevel` verilirse daha zor teknik gerekiyorsa erken durur (üretici için hız).
 */
export function solveLogically(grid: Grid, maxLevel = 4): LogicResult {
  const st = createState(grid);
  const steps: Step[] = [];
  let level = 0;
  for (;;) {
    if (!st.grid.includes(0)) return { solved: true, level: Math.max(level, 1), steps, grid: st.grid };
    if (hasContradiction(st)) break;
    const step = findStep(st, maxLevel);
    if (!step) break;
    level = Math.max(level, step.level);
    steps.push(step);
    applyStep(st, step);
  }
  return { solved: false, level: GUESS_LEVEL, steps, grid: st.grid };
}

/* ------------------------------------------------------------------ */
/* İpucu                                                               */
/* ------------------------------------------------------------------ */

export type HintKind = 'logic' | 'wrong' | 'guess';

export interface Hint {
  kind: HintKind;
  cell: number;
  /** Yerleştirilecek rakam ('wrong' türünde 0). */
  digit: number;
  technique: Technique | null;
  /** Yerleştirmeden önce gereken eleme teknikleri (sırasıyla, tekrarsız). */
  via: Technique[];
  explanation: string;
  /** Vurgulanacak hücreler. */
  cells: number[];
}

/**
 * Oyuncunun mevcut tahtası için bir sonraki mantıklı yerleştirmeyi bulur.
 * 1) Çözümle çelişen bir rakam varsa önce onu söyler (doğru değeri vermeden).
 * 2) Tekniklerle bir sonraki yerleştirmeyi arar; gerekirse önce eleme adımları
 *    uygulanır ve açıklamada adı geçer.
 * 3) Hiçbir teknik ilerlemiyorsa (tahmin gerekir) en az adaylı hücreyi açar.
 */
export function getHint(grid: Grid, solution: Grid): Hint | null {
  for (let i = 0; i < CELLS; i++) {
    if (grid[i] !== 0 && grid[i] !== solution[i]) {
      return {
        kind: 'wrong',
        cell: i,
        digit: 0,
        technique: null,
        via: [],
        explanation: `${cellName(i)}: bu rakam çözümle uyuşmuyor. Önce onu düzelt.`,
        cells: [i],
      };
    }
  }
  if (!grid.includes(0)) return null;

  const st = createState(grid);
  const via: Technique[] = [];
  for (;;) {
    const step = findStep(st);
    if (!step) break;
    if (step.place) {
      const prefix = via.length ? `Önce ${via.map((t) => TECHNIQUE_NAME[t]).join(', ')} ile adaylar elenince: ` : '';
      return {
        kind: 'logic',
        cell: step.place.cell,
        digit: step.place.digit,
        technique: step.technique,
        via,
        explanation: prefix + step.explanation,
        cells: step.cells,
      };
    }
    if (!via.includes(step.technique)) via.push(step.technique);
    applyStep(st, step);
  }

  // Tahmin gerekiyor: en az adaylı boş hücrenin çözümünü aç.
  let best = -1;
  for (let i = 0; i < CELLS; i++) {
    if (st.grid[i] !== 0) continue;
    if (best === -1 || popcount(st.cand[i]) < popcount(st.cand[best])) best = i;
  }
  return {
    kind: 'guess',
    cell: best,
    digit: solution[best],
    technique: null,
    via,
    explanation: 'Bilinen tekniklerle ilerlenemiyor, burada tahmin gerekir. Bu hücrenin değeri açıldı.',
    cells: [best],
  };
}
