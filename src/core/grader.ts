/**
 * Zorluk derecelendirmesi.
 *
 * İpucu sayısına bakmıyoruz; bulmacayı mantıksal çözücüyle (logic.ts) çözüp
 * gereken EN ZOR tekniğe bakıyoruz. Çözücü her adımda önce en kolay tekniği
 * denediği için bu, "bu bulmaca en az şu tekniği bilmeyi gerektirir" demektir.
 *
 *   Kolay  → yalnızca tek aday / gizli tek                     (seviye 1)
 *   Orta   → + açık ikili, işaretleme                          (seviye 2)
 *   Zor    → + kutu-çizgi eleme, gizli ikili, açık üçlü        (seviye 3)
 *   Usta   → X-Wing / XY-Wing ya da tekniklerle çözülemeyen,
 *            tahmin gerektiren (ama yine TEK çözümlü) bulmaca   (seviye 4–5)
 */
import type { Grid } from './board';
import { solveLogically } from './logic';

export type Difficulty = 'kolay' | 'orta' | 'zor' | 'usta';

export const DIFFICULTIES: Difficulty[] = ['kolay', 'orta', 'zor', 'usta'];

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  kolay: 'Kolay',
  orta: 'Orta',
  zor: 'Zor',
  usta: 'Usta',
};

export function levelToDifficulty(level: number): Difficulty {
  if (level <= 1) return 'kolay';
  if (level === 2) return 'orta';
  if (level === 3) return 'zor';
  return 'usta';
}

/** Bir zorluğun izin verdiği en yüksek teknik seviyesi (usta: sınırsız). */
export const MAX_LEVEL: Record<Difficulty, number> = { kolay: 1, orta: 2, zor: 3, usta: 5 };

/** Bulmacanın gerektirdiği teknik seviyesi (1–4; 5 = tahmin). */
export function techniqueLevel(puzzle: Grid): number {
  return solveLogically(puzzle).level;
}

export function grade(puzzle: Grid): Difficulty {
  return levelToDifficulty(techniqueLevel(puzzle));
}

/** Hızlı kontrol: bulmaca en fazla `maxLevel` teknikle çözülebiliyor mu? */
export function solvableWithin(puzzle: Grid, maxLevel: number): boolean {
  return solveLogically(puzzle, Math.min(maxLevel, 4)).solved || maxLevel >= 5;
}
