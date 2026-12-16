import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ChapterTitlePipe } from '../../../core/pipes/chapter-title.pipe';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { AnswerInputComponent } from '../../../shared/answer-input/answer-input.component';

@Component({
  selector: 'app-question-bank',
  standalone: true,
  imports: [CommonModule, FormsModule, ChapterTitlePipe, AnswerInputComponent],
  templateUrl: './question-bank.component.html',
  styleUrl: './question-bank.component.css',
})
export class QuestionBankComponent implements OnInit {
  private api = inject(ApiService);

  allQuestions = signal<any[]>([]);
  lessons = signal<any[]>([]);
  loading = signal(true);

  search = signal('');
  selectedLessonId = signal<number | 'ALL'>('ALL');
  difficulty = signal<string>('ALL');
  showCompleted = signal(true);
  activeSolveId = signal<number | null>(null);
  /** Tag opened from a tag card (null = show the tag cards). */
  selectedTagId = signal<number | null>(null);

  private tagIdOf(item: any): number | null {
    const t = item.tags?.[0];
    return t ? (t.id ?? t.knowledge_tag_id ?? null) : null;
  }

  /** Questions of the chosen chapter (chips), before tag/search/difficulty filters. */
  lessonQuestions = computed(() => {
    const lid = this.selectedLessonId();
    return this.allQuestions().filter((item) => lid === 'ALL' || item.lesson_id === lid);
  });

  /** One card per knowledge tag in the chosen chapter. */
  tagCards = computed(() => {
    const map = new Map<number | string, any>();
    for (const q of this.lessonQuestions()) {
      const id = this.tagIdOf(q) ?? 'none';
      if (!map.has(id)) {
        map.set(id, { id, name: q.tags?.[0]?.name || 'ไม่ระบุหัวข้อ', order_index: q.order_index, lesson_title: q.lesson_title, total: 0, solved: 0, EASY: 0, MEDIUM: 0, HARD: 0 });
      }
      const c = map.get(id);
      c.total++;
      if (q.solved) c.solved++;
      if (c[q.difficulty] !== undefined) c[q.difficulty]++;
    }
    return [...map.values()].sort((x, y) => (Number(x.id) || 9999) - (Number(y.id) || 9999));
  });

  selectedTag = computed(() => this.tagCards().find((c) => c.id === this.selectedTagId()) || null);

  openTag(id: number | string): void {
    this.selectedTagId.set(id as number);
    this.activeSolveId.set(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  pickLesson(id: number | 'ALL'): void {
    this.selectedLessonId.set(id);
    this.selectedTagId.set(null);
  }

  filteredQuestions = computed(() => {
    const q = this.search().trim().toLowerCase();
    const lid = this.selectedLessonId();
    const diff = this.difficulty();
    const showDone = this.showCompleted();
    const tagId = this.selectedTagId();

    return this.allQuestions().filter((item) => {
      if (tagId !== null && (this.tagIdOf(item) ?? 'none') !== tagId) return false;
      if (q && !item.question_text.toLowerCase().includes(q)) return false;
      if (lid !== 'ALL' && item.lesson_id !== lid) return false;
      if (diff !== 'ALL' && item.difficulty !== diff) return false;
      if (!showDone && item.solved) return false;
      return true;
    });
  });

  solvedCount = computed(() => this.allQuestions().filter((q) => q.solved).length);

  selectedLesson = computed(() => {
    const lid = this.selectedLessonId();
    return lid === 'ALL' ? null : this.lessons().find((l) => l.id === lid) || null;
  });

  /** Number of questions in a chapter (for the chapter chips). */
  countFor(lessonId: number): number {
    return this.allQuestions().filter((q) => q.lesson_id === lessonId).length;
  }

  ngOnInit(): void {
    this.api.getLessons().subscribe({
      next: (res) => {
        this.lessons.set(res.lessons || []);
        // Start on the first chapter, as in the design
        if (this.selectedLessonId() === 'ALL' && res.lessons?.length) this.selectedLessonId.set(res.lessons[0].id);
      },
    });
    this.loadQuestions();
  }

  loadQuestions(): void {
    this.loading.set(true);
    this.api.getQuestionBank({}).subscribe({
      next: (res) => {
        this.allQuestions.set(res.questions || []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  toggleSolve(qid: number): void {
    this.activeSolveId.set(this.activeSolveId() === qid ? null : qid);
  }

  isTyped(q: any): boolean {
    return q.question_type === 'MATCHING' || q.question_type === 'FILL_IN_BLANK';
  }

  canSubmit(q: any): boolean {
    return this.isTyped(q) ? !!q.complete : !!q.selected;
  }

  onTypedAnswer(q: any, ev: { answer: any; complete: boolean }): void {
    q.answer = ev.answer;
    q.complete = ev.complete;
    q.feedback = null;
    this.allQuestions.update((list) => [...list]);
  }

  feedbackText(q: any): string {
    const f = q.feedback;
    if (f.is_correct) return 'ถูกต้อง! บันทึกและอัปเดตระดับความรู้สะสมแล้ว';
    if (q.question_type === 'MATCHING') return `จับคู่ถูก ${f.correct_pairs ?? 0} จาก ${f.total_pairs ?? 0} คู่ (ได้คะแนนตามสัดส่วนคู่ที่ถูก)`;
    if (q.question_type === 'FILL_IN_BLANK') return 'ไม่ถูกต้อง (ดูคำตอบที่ยอมรับด้านบน)';
    return 'ไม่ถูกต้อง (เฉลย: ' + f.correct_option + ')';
  }

  submitAnswer(q: any): void {
    if (!this.canSubmit(q)) return;
    q.submitting = true;
    this.api.submitQuestionBankAnswer(q.id, this.isTyped(q) ? q.answer : q.selected).subscribe({
      next: (res) => {
        q.feedback = res;
        if (res.is_correct) q.solved = true;
        q.submitting = false;
        // new array so the page re-renders (this app runs without zone.js)
        this.allQuestions.update((list) => [...list]);
      },
      error: () => {
        q.submitting = false;
        this.allQuestions.update((list) => [...list]);
      },
    });
  }
}
