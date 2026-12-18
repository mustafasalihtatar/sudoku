/**
 * Bulmaca üretici.
 *
 * 1. Tohumlu PRNG ile rastgele tam bir çözüm üret.
 * 2. Hücreleri rastgele sırayla boşalt. Her silmeden sonra:
 *    a. (Kolay/Orta/Zor) Bulmaca hâlâ hedef zorluğun teknikleriyle çözülebiliyor mu?
 *       Değilse silmeyi geri al. Böylece bulmaca hedefin üstüne çıkmaz.
 *    b. Backtracking çözücüyle çözüm sayısını say (limit 2). 1 değilse geri al.
 *       → Sunulan her bulmaca TEK çözümlüdür.
 * 3. Sonuçta bulmacayı derecelendir; tam olarak hedef zorluktaysa döndür, değilse
 *    aynı PRNG ile yeni bir deneme yap. Her şey tohumdan türediği için aynı tohum
 *    her zaman aynı bulmacayı verir (günün bulmacası için şart).
 */
import { CELLS, type Grid } from './board';
import { DIFFICULTIES, MAX_LEVEL, levelToDifficulty, solvableWithin, techniqueLevel, type Difficulty } from './grader';
import { hashSeed, mulberry32, shuffle, type Rng } from './rng';
import { countSolutions, randomSolution } from './solver';

export interface Puzzle {
  puzzle: Grid;
  solution: Grid;
  difficulty: Difficulty;
  /** Gereken teknik seviyesi (1–4, 5 = tahmin). */
  level: number;
  seed: number;
}

/** Kolay bulmacalarda fazla ipucu bırakılır; diğerlerinde alt sınır yok. */
const MIN_CLUES: Record<Difficulty, number> = { kolay: 34, orta: 0, zor: 0, usta: 0 };

const MAX_ATTEMPTS = 500;

function attempt(rng: Rng, difficulty: Difficulty): { puzzle: Grid; solution: Grid; level: number } {
  const solution = randomSolution(rng);
  const puzzle = solution.slice();
  const order = shuffle(rng, Array.from({ length: CELLS }, (_, i) => i));
  const cap = MAX_LEVEL[difficulty];
  let clues = CELLS;
  for (const cell of order) {
    if (clues <= MIN_CLUES[difficulty]) break;
    const saved = puzzle[cell];
    puzzle[cell] = 0;
    const ok = (cap >= 5 || solvableWithin(puzzle, cap)) && countSolutions(puzzle, 2) === 1;
    if (ok) clues--;
    else puzzle[cell] = saved;
  }
  return { puzzle, solution, level: techniqueLevel(puzzle) };
}

export function generate(difficulty: Difficulty, seed: number): Puzzle {
  const rng = mulberry32(seed);
  let last: ReturnType<typeof attempt> | null = null;
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    last = attempt(rng, difficulty);
    if (levelToDifficulty(last.level) === difficulty) return { ...last, difficulty, seed };
  }
  // Pratikte buraya gelinmez (testler her zorlukta ilk birkaç denemede bulunduğunu gösterir).
  // Yine de tek çözümlü bir bulmaca döndürülür; zorluk etiketi gerçeğe göre düzeltilir.
  return { ...last!, difficulty: levelToDifficulty(last!.level), seed };
}

/** Yerel takvim gününün anahtarı: "2026-12-18". */
export function localDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Günün bulmacası: haftanın gününe göre zorluk (Pzt–Sal kolay, Çar–Per orta,
 * Cum–Cmt zor, Paz usta) ve tarihten türetilen tohum. Herkese aynı gün aynı bulmaca.
 */
export function dailyConfig(date: Date): { key: string; seed: number; difficulty: Difficulty } {
  const key = localDayKey(date);
  const byWeekday: Difficulty[] = ['usta', 'kolay', 'kolay', 'orta', 'orta', 'zor', 'zor'];
  return { key, seed: hashSeed(`sudoku-daily-${key}`), difficulty: byWeekday[date.getDay()] };
}

export { DIFFICULTIES };
