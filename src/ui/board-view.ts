/**
 * Tahtanın DOM'u. Hücreler bir kez kurulur; her render yalnızca sınıf, metin ve
 * aria niteliklerini günceller (stil niteliği yok; tüm görünüm CSS sınıflarıyla).
 */
import { boxOf, colOf, digitsOf, rowOf } from '../core/board';

export interface BoardModel {
  values: number[];
  givens: number[];
  notes: number[];
  selected: number;
  conflicts: Set<number>;
  hintCell: number;
  hintArea: Set<number>;
  finished: boolean;
}

export class BoardView {
  private cells: HTMLElement[] = [];
  private digitEls: HTMLElement[] = [];
  private noteEls: HTMLElement[][] = [];
  private onSelect: (i: number) => void;

  constructor(
    private root: HTMLElement,
    onSelect: (i: number) => void,
  ) {
    this.onSelect = onSelect;
    this.build();
  }

  private build(): void {
    this.root.replaceChildren();
    for (let r = 0; r < 9; r++) {
      const row = document.createElement('div');
      row.className = 'row';
      row.setAttribute('role', 'row');
      row.setAttribute('aria-rowindex', String(r + 1));
      for (let c = 0; c < 9; c++) {
        const i = r * 9 + c;
        const cell = document.createElement('div');
        cell.className = 'cell';
        if (c === 2 || c === 5) cell.classList.add('edge-r');
        if (r === 2 || r === 5) cell.classList.add('edge-b');
        cell.setAttribute('role', 'gridcell');
        cell.setAttribute('aria-colindex', String(c + 1));
        cell.tabIndex = -1;
        cell.dataset.cell = String(i);

        const digit = document.createElement('span');
        digit.className = 'digit';
        digit.setAttribute('aria-hidden', 'true');
        const notes = document.createElement('span');
        notes.className = 'notes';
        notes.setAttribute('aria-hidden', 'true');
        const noteSpans: HTMLElement[] = [];
        for (let d = 1; d <= 9; d++) {
          const n = document.createElement('span');
          n.textContent = String(d);
          notes.append(n);
          noteSpans.push(n);
        }
        cell.append(digit, notes);
        row.append(cell);
        this.cells.push(cell);
        this.digitEls.push(digit);
        this.noteEls.push(noteSpans);
      }
      this.root.append(row);
    }
    this.root.addEventListener('pointerdown', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('.cell');
      if (el?.dataset.cell) this.onSelect(Number(el.dataset.cell));
    });
    this.root.addEventListener('focusin', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('.cell');
      if (el?.dataset.cell) this.onSelect(Number(el.dataset.cell));
    });
  }

  render(m: BoardModel): void {
    const sel = m.selected;
    const selDigit = sel >= 0 ? m.values[sel] : 0;
    for (let i = 0; i < 81; i++) {
      const cell = this.cells[i];
      const v = m.values[i];
      const given = m.givens[i] !== 0;
      const isPeer =
        sel >= 0 && i !== sel && (rowOf(i) === rowOf(sel) || colOf(i) === colOf(sel) || boxOf(i) === boxOf(sel));
      const cl = cell.classList;
      cl.toggle('given', given);
      cl.toggle('player', !given && v !== 0);
      cl.toggle('sel', i === sel);
      cl.toggle('peer', isPeer);
      cl.toggle('same', selDigit !== 0 && v === selDigit && i !== sel);
      cl.toggle('conflict', m.conflicts.has(i));
      cl.toggle('hint', i === m.hintCell);
      cl.toggle('hint-area', m.hintArea.has(i) && i !== m.hintCell);
      cl.toggle('has-notes', v === 0 && m.notes[i] !== 0);

      this.digitEls[i].textContent = v ? String(v) : '';
      const notes = v === 0 ? m.notes[i] : 0;
      for (let d = 1; d <= 9; d++) {
        const on = (notes >> (d - 1)) & 1;
        const n = this.noteEls[i][d - 1];
        n.classList.toggle('on', on === 1);
        n.classList.toggle('match', on === 1 && d === selDigit);
      }

      cell.tabIndex = i === sel ? 0 : -1;
      cell.setAttribute('aria-selected', String(i === sel));
      if (given) cell.setAttribute('aria-readonly', 'true');
      else cell.removeAttribute('aria-readonly');
      cell.setAttribute('aria-label', this.label(i, v, given, notes, m.conflicts.has(i)));
    }
    this.root.classList.toggle('finished', m.finished);
  }

  private label(i: number, v: number, given: boolean, notes: number, conflict: boolean): string {
    let s = `Satır ${rowOf(i) + 1}, sütun ${colOf(i) + 1}, `;
    if (v) s += given ? `verilen ${v}` : `${v}`;
    else if (notes) s += `boş, notlar ${digitsOf(notes).join(' ')}`;
    else s += 'boş';
    if (conflict) s += ', çakışma';
    return s;
  }

  focus(i: number): void {
    this.cells[i]?.focus();
  }

  hasFocus(): boolean {
    return this.root.contains(document.activeElement);
  }

  /** Rakam girişi için kısa beliriş. */
  pop(i: number): void {
    this.replay(this.cells[i], 'pop');
  }

  /** Tamamlanan satır/sütun/kutu vurgusu. */
  flash(cells: number[]): void {
    for (const i of cells) this.replay(this.cells[i], 'flash');
  }

  private replay(el: HTMLElement, cls: string): void {
    el.classList.remove(cls);
    void el.offsetWidth; // animasyonu yeniden başlat
    el.classList.add(cls);
    el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
  }
}
