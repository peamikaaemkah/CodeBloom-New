import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

/**
 * Answer area for MATCHING and FILL_IN_BLANK questions (multiple choice keeps its own buttons).
 * answer: {matches: {leftIndex: rightKey}} | {answer_text: string}
 * After checking, pass reveal = {is_correct, correct_matches?, correct_answers?, correct_pairs?, total_pairs?}.
 */
@Component({
  selector: 'app-answer-input',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './answer-input.component.html',
})
export class AnswerInputComponent {
  @Input() question: any;
  @Input() answer: any = null;
  @Input() locked = false;
  @Input() reveal: any = null;
  /** Fires on every change; complete = the answer can be sent (all pairs matched / text typed). */
  @Output() answerChange = new EventEmitter<{ answer: any; complete: boolean }>();
  /** Fill in the blank: fires when the learner leaves the box (to save without a request per key). */
  @Output() commit = new EventEmitter<void>();

  get lefts(): any[] {
    return this.question?.matching?.left || [];
  }
  get rights(): any[] {
    return this.question?.matching?.right || [];
  }
  matchOf(i: number): string {
    return this.answer?.matches?.[i] ?? '';
  }
  rightText(key: string): string {
    return this.rights.find((r) => r.key === key)?.text || '';
  }
  /** Right items already used by another row (each right item can be used once). */
  usedElsewhere(key: string, row: number): boolean {
    const m = this.answer?.matches || {};
    return Object.keys(m).some((k) => Number(k) !== row && m[k] === key);
  }
  setMatch(i: number, key: string): void {
    const matches = { ...(this.answer?.matches || {}) };
    if (key) matches[i] = key;
    else delete matches[i];
    const complete = this.lefts.every((l) => !!matches[l.index]);
    this.answerChange.emit({ answer: { matches }, complete });
  }
  rowState(i: number): 'ok' | 'bad' | '' {
    const correct = this.reveal?.correct_matches;
    if (!correct) return '';
    return this.matchOf(i) === correct[i] ? 'ok' : 'bad';
  }

  get text(): string {
    return this.answer?.answer_text ?? '';
  }
  setText(value: string): void {
    this.answerChange.emit({ answer: { answer_text: value }, complete: !!value.trim() });
  }
}
