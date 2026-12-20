import { Component, OnDestroy, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ChapterTitlePipe } from '../../../core/pipes/chapter-title.pipe';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { AnswerInputComponent } from '../../../shared/answer-input/answer-input.component';

/** One question inside a continuous practice session (its own answer state). */
interface PracticeItem {
  q: any;
  selected: string | null;
  answer: any;
  complete: boolean;
  feedback: any;
  submitting: boolean;
  error: string;
}

interface PracticeSession {
  title: string;
  /** Scope used by "ฝึกข้อที่ยังไม่ทำต่อ" from the summary */
  lessonId: number | 'ALL';
  tagId: number | null;
  items: PracticeItem[];
  index: number;
  summary: boolean;
}

@Component({
  selector: 'app-question-bank',
  standalone: true,
  imports: [CommonModule, FormsModule, ChapterTitlePipe, AnswerInputComponent],
  templateUrl: './question-bank.component.html',
  styleUrl: './question-bank.component.css',
})
export class QuestionBankComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);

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
    // Opened from a chapter ("ฝึกเพิ่มในคลังโจทย์"): start with that chapter selected
    const fromLesson = Number(this.route.snapshot.queryParamMap.get('lesson'));
    if (Number.isInteger(fromLesson) && fromLesson > 0) this.selectedLessonId.set(fromLesson);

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

  /* ------------------------------------------------ continuous practice mode */

  session = signal<PracticeSession | null>(null);
  toast = signal('');
  private toastTimer: any = null;

  ngOnDestroy(): void {
    clearTimeout(this.toastTimer);
  }

  private showToast(msg: string): void {
    this.toast.set(msg);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), 2600);
  }

  /** Not done yet, or answered wrong last time (the bank keeps the latest answer per question). */
  isUnsolved(q: any): boolean {
    return q.last_correct !== true;
  }

  /** Questions in a scope (chapter and/or tag), in bank order. */
  private scopeQuestions(lessonId: number | 'ALL', tagId: number | null): any[] {
    return this.allQuestions().filter(
      (q) => (lessonId === 'ALL' || q.lesson_id === lessonId) && (tagId === null || (this.tagIdOf(q) ?? 'none') === tagId)
    );
  }

  unsolvedCount(lessonId: number | 'ALL', tagId: number | null = null): number {
    return this.scopeQuestions(lessonId, tagId).filter((q) => this.isUnsolved(q)).length;
  }

  private scopeTitle(lessonId: number | 'ALL', tagId: number | null): string {
    if (tagId !== null) {
      const tag = this.tagCards().find((t) => t.id === tagId);
      const q = this.allQuestions().find((x) => (this.tagIdOf(x) ?? 'none') === tagId);
      return `Tag: ${tag?.name || q?.tags?.[0]?.name || 'ไม่ระบุหัวข้อ'}`;
    }
    if (lessonId !== 'ALL') {
      const l = this.lessons().find((x) => x.id === lessonId);
      const q = this.allQuestions().find((x) => x.lesson_id === lessonId);
      const no = l?.order_index ?? q?.order_index ?? '';
      const title = new ChapterTitlePipe().transform(l?.title ?? q?.lesson_title ?? '');
      return `บทที่ ${no}: ${title}`;
    }
    return 'ฝึกต่อเนื่อง: ทุกบทเรียน';
  }

  /** Starts a session over a chapter/tag. onlyUnsolved = not done + wrong last time. */
  startPractice(opts: { lessonId?: number | 'ALL'; tagId?: number | null; onlyUnsolved?: boolean } = {}): void {
    const lessonId = opts.lessonId ?? this.selectedLessonId();
    const tagId = opts.tagId ?? null;
    let pool = this.scopeQuestions(lessonId, tagId);
    if (opts.onlyUnsolved) {
      const unsolved = pool.filter((q) => this.isUnsolved(q));
      if (unsolved.length) pool = unsolved;
      else if (pool.length) this.showToast('คุณทำถูกครบทุกข้อในหมวดนี้แล้ว! เปิดโหมดทบทวนทั้งหมด');
    }
    if (!pool.length) {
      this.showToast('ไม่พบโจทย์ในหมวดที่เลือก');
      return;
    }
    this.launch(pool, this.scopeTitle(lessonId, tagId), lessonId, tagId);
  }

  private launch(questions: any[], title: string, lessonId: number | 'ALL', tagId: number | null): void {
    this.activeSolveId.set(null);
    this.session.set({
      title,
      lessonId,
      tagId,
      index: 0,
      summary: false,
      items: questions.map((q) => ({ q, selected: null, answer: null, complete: false, feedback: null, submitting: false, error: '' })),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /** Re-render after mutating the session (this app runs without zone.js) */
  private touch(): void {
    const s = this.session();
    if (s) this.session.set({ ...s });
  }

  current(): PracticeItem | null {
    const s = this.session();
    return s ? s.items[s.index] || null : null;
  }

  answeredItems(): PracticeItem[] {
    return this.session()?.items.filter((i) => !!i.feedback) || [];
  }

  correctSoFar(): number {
    return this.answeredItems().filter((i) => i.feedback.is_correct).length;
  }

  wrongSoFar(): number {
    return this.answeredItems().length - this.correctSoFar();
  }

  progressPct(): number {
    const s = this.session();
    return s && s.items.length ? Math.round(((s.index + 1) / s.items.length) * 100) : 0;
  }

  isLast(): boolean {
    const s = this.session();
    return !!s && s.index >= s.items.length - 1;
  }

  diffLabel(d: string): string {
    return d === 'EASY' ? 'ง่าย' : d === 'HARD' ? 'ยาก' : 'ปานกลาง';
  }

  pickOption(item: PracticeItem, key: string): void {
    if (item.feedback || item.submitting) return;
    item.selected = key;
    this.touch();
  }

  onPracticeTyped(item: PracticeItem, ev: { answer: any; complete: boolean }): void {
    if (item.feedback) return;
    item.answer = ev.answer;
    item.complete = ev.complete;
    this.touch();
  }

  canSubmitItem(item: PracticeItem): boolean {
    if (item.feedback || item.submitting) return false;
    return this.isTyped(item.q) ? item.complete : !!item.selected;
  }

  /** Saves the answer with the bank submit API (updates the knowledge score as before). */
  submitPractice(): void {
    const item = this.current();
    if (!item || !this.canSubmitItem(item)) return;
    item.submitting = true;
    item.error = '';
    this.touch();
    this.api.submitQuestionBankAnswer(item.q.id, this.isTyped(item.q) ? item.answer : item.selected).subscribe({
      next: (res) => {
        item.feedback = res;
        item.submitting = false;
        // keep the lobby counters in step with what was just answered
        item.q.last_correct = !!res.is_correct;
        if (res.is_correct) item.q.solved = true;
        this.allQuestions.update((list) => [...list]);
        this.touch();
      },
      error: (err) => {
        item.submitting = false;
        item.error = err.error?.error || 'ส่งคำตอบไม่สำเร็จ กรุณาลองใหม่';
        this.touch();
      },
    });
  }

  practiceFeedbackTitle(item: PracticeItem): string {
    const f = item.feedback;
    if (f.is_correct) return '✓ ถูกต้อง! บันทึกและอัปเดตระดับความรู้แล้ว';
    if (item.q.question_type === 'MATCHING') return `✕ ยังไม่ถูกต้อง (จับคู่ถูก ${f.correct_pairs ?? 0} จาก ${f.total_pairs ?? 0} คู่ ได้คะแนนตามสัดส่วน)`;
    return '✕ ยังไม่ถูกต้อง (บันทึกเป็น "ควรทบทวน" แล้ว)';
  }

  prevPractice(): void {
    const s = this.session();
    if (!s || s.index === 0) return;
    s.index--;
    this.touch();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  nextPractice(): void {
    const s = this.session();
    if (!s) return;
    if (s.index + 1 >= s.items.length) {
      this.showSummary();
      return;
    }
    s.index++;
    this.touch();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  goTo(i: number): void {
    const s = this.session();
    if (!s) return;
    s.index = i;
    this.touch();
  }

  showSummary(): void {
    const s = this.session();
    if (!s) return;
    s.summary = true;
    this.touch();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  retryWrong(): void {
    const s = this.session();
    if (!s) return;
    const wrong = s.items.filter((i) => i.feedback && !i.feedback.is_correct).map((i) => i.q);
    if (wrong.length) this.launch(wrong, `ทบทวนข้อที่ผิด (${wrong.length} ข้อ)`, s.lessonId, s.tagId);
  }

  continueUnsolved(): void {
    const s = this.session();
    this.startPractice({ lessonId: s?.lessonId ?? this.selectedLessonId(), tagId: s?.tagId ?? null, onlyUnsolved: true });
  }

  exitPractice(): void {
    this.session.set(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
