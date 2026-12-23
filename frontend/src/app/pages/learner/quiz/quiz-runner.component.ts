import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { AnswerInputComponent } from '../../../shared/answer-input/answer-input.component';
import { ChapterTitlePipe } from '../../../core/pipes/chapter-title.pipe';
import { ConfirmDialogComponent } from '../../admin/shared/confirm-dialog.component';

@Component({
  selector: 'app-quiz-runner',
  standalone: true,
  imports: [CommonModule, RouterModule, AnswerInputComponent, ChapterTitlePipe, ConfirmDialogComponent],
  templateUrl: './quiz-runner.component.html',
  styleUrl: './quiz-runner.component.css',
})
export class QuizRunnerComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private api = inject(ApiService);

  quizMode: 'PRETEST' | 'EXERCISE' | 'POSTTEST' | 'FINAL' = 'PRETEST';

  /** Pre-test and the course Post-test: whole course, 10 questions per chapter, no AI */
  get isCourseTest(): boolean {
    return this.quizMode === 'PRETEST' || this.quizMode === 'FINAL';
  }

  lessonId: number | null = null;

  stage = signal<'INTRO' | 'ACTIVE' | 'RESULT'>('INTRO');
  loading = signal(false);
  submitting = signal(false);
  aiLoading = signal(false);
  error = signal('');
  hintsUsed = signal(0);
  hintLimit = signal(3);
  hintsLeft = computed(() => Math.max(0, this.hintLimit() - this.hintsUsed()));
  confirmOpen = signal(false);
  /** Autosave of the test types: answers are sent one after another, in the order they were given */
  saveState = signal<'saved' | 'saving' | 'error'>('saved');
  private saveQueue: Promise<void> = Promise.resolve();
  private savesPending = 0;
  /** Pre-test can be taken once: the learner's earlier Pre-test result, if any */
  pretestDone = signal<any>(null);

  sessionId = signal<number | null>(null);
  questions = signal<any[]>([]);
  currentIndex = signal(0);
  summaryResult = signal<any>(null);

  currentQuestion = computed(() => this.questions()[this.currentIndex()] || null);
  answeredCount = computed(() => this.questions().filter((q) => this.isAnswered(q)).length);
  progressPercent = computed(() => {
    const total = this.questions().length;
    return total ? Math.round((this.answeredCount() / total) * 100) : 0;
  });

  /** Chapters that have questions in this round, in course order */
  chapters = computed(() => {
    const byOrder = new Map<number, string>();
    for (const q of this.questions()) if (q.order_index != null) byOrder.set(q.order_index, q.lesson_title);
    return [...byOrder].sort((a, b) => a[0] - b[0]).map(([order, title]) => ({ order, title }));
  });

  roundTitle = computed(() => {
    const chapter = this.chapters()[0]?.order ?? '';
    switch (this.quizMode) {
      case 'PRETEST': return 'แบบทดสอบก่อนเรียน (Pre-test)';
      case 'EXERCISE': return `แบบฝึกหัดระหว่างเรียน · บทที่ ${chapter}`;
      case 'POSTTEST': return `แบบทดสอบท้ายบทที่ ${chapter} (Quiz)`;
      default: return 'แบบทดสอบหลังเรียน (Post-test)';
    }
  });

  /** Where the exit button goes. The round stays open and resumes where it was. */
  get exitLink(): string {
    return this.isCourseTest ? '/app/dashboard' : '/app/learning-path';
  }

  introHeading = computed(() => {
    if (this.quizMode === 'PRETEST') return 'แบบทดสอบก่อนเรียน';
    if (this.quizMode === 'EXERCISE') return 'แบบฝึกหัดเสริมความเข้าใจรายบท';
    if (this.quizMode === 'FINAL') return 'แบบทดสอบหลังเรียน (Post-test)';
    return 'แบบทดสอบท้ายบท (Quiz)';
  });

  ngOnInit(): void {
    this.quizMode = this.route.snapshot.data['mode'] || 'PRETEST';
    const lid = this.route.snapshot.paramMap.get('lessonId');
    this.lessonId = lid ? Number(lid) : null;

    if (this.quizMode === 'EXERCISE') {
      this.startQuiz();
    }
    if (this.quizMode === 'PRETEST') {
      this.api.getDashboard().subscribe({
        next: (d) => this.pretestDone.set(d?.scores?.pretest || null),
        error: () => {},
      });
    }
  }

  formatDuration(totalSeconds: number): string {
    const secs = Math.max(0, Math.floor(totalSeconds || 0));
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const remSecs = secs % 60;
    const mm = String(mins).padStart(2, '0');
    const ss = String(remSecs).padStart(2, '0');
    return hrs > 0 ? `${String(hrs).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  startQuiz(): void {
    this.loading.set(true);
    this.error.set('');
    this.saveState.set('saved');

    let obs$;
    if (this.quizMode === 'PRETEST') {
      obs$ = this.api.startPretest();
    } else if (this.quizMode === 'FINAL') {
      obs$ = this.api.startFinalTest();
    } else if (this.quizMode === 'EXERCISE' && this.lessonId) {
      obs$ = this.api.startExercise(this.lessonId);
    } else if (this.quizMode === 'POSTTEST' && this.lessonId) {
      obs$ = this.api.startPosttest(this.lessonId);
    } else {
      this.error.set('ไม่พบรหัสบทเรียน');
      this.loading.set(false);
      return;
    }

    obs$.subscribe({
      next: (res) => {
        if (!res?.questions?.length) {
          // Never switch to an empty answer screen: say why instead
          this.error.set('ไม่พบข้อสอบในรอบนี้ (อาจถูกลบออกจากคลังโจทย์) กรุณาแจ้งผู้ดูแลระบบ');
          this.loading.set(false);
          return;
        }
        const sid = res.session_id || res.sessionId;
        this.sessionId.set(sid);
        this.hintsUsed.set(res.hint_used_count || 0);
        this.hintLimit.set(res.hint_limit ?? 3);
        this.questions.set(this.withLocalNotes(sid, res.questions));
        // A resumed round continues at the first question without an answer
        this.currentIndex.set(Math.max(0, this.questions().findIndex((q) => !this.isAnswered(q))));
        this.stage.set('ACTIVE');
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.error || 'ไม่สามารถโหลดข้อสอบได้');
        this.loading.set(false);
      },
    });
  }

  retryQuiz(): void {
    this.summaryResult.set(null);
    this.startQuiz();
  }

  /* ------------------------------------------------------------ this browser's notes */

  // Review flags, AI hints already received and Exercise answers not checked yet are not stored by
  // the server; they are kept in this browser until the round is submitted.
  private notesKey(sid: number): string {
    return `quiz-round-${sid}`;
  }

  private withLocalNotes(sid: number, questions: any[]): any[] {
    let notes: any = {};
    try {
      notes = JSON.parse(localStorage.getItem(this.notesKey(sid)) || '{}') || {};
    } catch {
      // unreadable or blocked storage: start without notes
    }
    return questions.map((q) => {
      const note = notes[q.id] || {};
      const saved = !!q.selected_option || !!q.submitted_answer;
      const item = {
        ...q,
        answer: q.submitted_answer || null,
        complete: !!q.submitted_answer,
        on_server: saved,
        flagged: !!note.flagged,
        hint: note.hint || '',
      };
      if (this.quizMode === 'EXERCISE' && !saved && note.draft) Object.assign(item, note.draft);
      return item;
    });
  }

  private storeLocalNotes(): void {
    const sid = this.sessionId();
    if (!sid) return;
    const notes: any = {};
    for (const q of this.questions()) {
      const note: any = {};
      if (q.flagged) note.flagged = true;
      if (q.hint) note.hint = q.hint;
      if (this.quizMode === 'EXERCISE' && !q.submitted && this.hasInput(q)) {
        note.draft = { selected_option: q.selected_option, answer: q.answer, complete: q.complete };
      }
      if (Object.keys(note).length) notes[q.id] = note;
    }
    try {
      localStorage.setItem(this.notesKey(sid), JSON.stringify(notes));
    } catch {
      // storage full or blocked: the round still works, only the notes are not kept
    }
  }

  private patchQuestion(id: number, change: any): void {
    this.questions.update((list) => list.map((q) => (q.id === id ? { ...q, ...change } : q)));
  }

  /* ------------------------------------------------------------ answering */

  selectOption(key: string): void {
    const q = this.currentQuestion();
    if (!q || q.submitted) return;
    this.patchQuestion(q.id, { selected_option: key, dirty: true });
    this.saveCurrent();
  }

  /** Multiple choice: an option picked. Matching: every pair matched. Fill in: text typed. */
  isAnswered(q: any): boolean {
    if (!q) return false;
    if (q.question_type === 'MATCHING' || q.question_type === 'FILL_IN_BLANK') return !!q.complete;
    return !!q.selected_option;
  }

  /** Anything to clear, also a matching question with only some pairs matched */
  hasInput(q: any): boolean {
    return !!q.selected_option || !!q.answer?.answer_text || Object.keys(q.answer?.matches || {}).length > 0;
  }

  /** Answer change from a matching / fill-in question */
  onTypedAnswer(ev: { answer: any; complete: boolean }): void {
    const q = this.currentQuestion();
    if (!q || q.submitted) return;
    this.patchQuestion(q.id, { answer: ev.answer, complete: ev.complete, dirty: true });
    // Matching saves on every change; fill-in saves when the box loses focus (commit)
    if (q.question_type === 'MATCHING') this.saveCurrent();
  }

  clearAnswer(): void {
    const q = this.currentQuestion();
    if (!q || q.submitted) return;
    this.patchQuestion(q.id, { selected_option: null, answer: null, complete: false, dirty: true });
    this.saveCurrent();
  }

  toggleFlag(): void {
    const q = this.currentQuestion();
    if (!q) return;
    this.patchQuestion(q.id, { flagged: !q.flagged });
    this.storeLocalNotes();
  }

  /** Tests: autosave to the server. Exercise: keep the draft here until it is checked. */
  saveCurrent(): void {
    const q = this.currentQuestion();
    if (!q) return;
    if (this.quizMode === 'EXERCISE') this.storeLocalNotes();
    else if (q.dirty) this.queueSave(q.id);
  }

  private queueSave(id: number): void {
    this.savesPending++;
    this.saveState.set('saving');
    this.saveQueue = this.saveQueue.then(async () => {
      await this.saveAnswer(id);
      this.savesPending--;
      if (this.savesPending === 0) this.saveState.set(this.questions().some((q) => q.save_failed) ? 'error' : 'saved');
    });
  }

  /** Sends the current state of one answer: saves it, or removes it when it was cleared */
  private async saveAnswer(id: number): Promise<void> {
    const sid = this.sessionId();
    const q = this.questions().find((item) => item.id === id);
    if (!sid || !q?.dirty) return;
    const answered = this.isAnswered(q);
    this.patchQuestion(id, { dirty: false });
    try {
      if (answered) await firstValueFrom(this.api.submitSessionAnswer(sid, id, this.answerPayload(q)));
      else if (q.on_server) await firstValueFrom(this.api.clearSessionAnswer(sid, id));
      this.patchQuestion(id, { on_server: answered, save_failed: false });
    } catch {
      this.patchQuestion(id, { dirty: true, save_failed: true });
    }
  }

  private answerPayload(q: any): any {
    return q.question_type === 'MATCHING' || q.question_type === 'FILL_IN_BLANK' ? q.answer : q.selected_option;
  }

  /** Text under an Exercise answer after it is checked */
  feedbackText(q: any): string {
    if (q.is_correct) return 'ถูกต้อง! บันทึกและปรับค่าความรู้สะสมรายหัวข้อแล้ว';
    if (q.question_type === 'MATCHING') return `จับคู่ถูก ${q.correct_pairs ?? 0} จาก ${q.total_pairs ?? 0} คู่ (ได้คะแนนตามสัดส่วนคู่ที่ถูก)`;
    if (q.question_type === 'FILL_IN_BLANK') return 'ไม่ถูกต้อง (ดูคำตอบที่ยอมรับด้านบน)';
    return 'ไม่ถูกต้อง (เฉลย: ' + q.correct_option + ')';
  }

  /** Exercise: check one answer and show the result */
  private async checkAnswer(q: any): Promise<void> {
    const res = await firstValueFrom(this.api.submitSessionAnswer(this.sessionId()!, q.id, this.answerPayload(q)));
    this.patchQuestion(q.id, {
      submitted: true,
      is_correct: res.is_correct,
      correct_option: res.correct_option,
      correct_matches: res.correct_matches,
      correct_answers: res.correct_answers,
      correct_pairs: res.correct_pairs,
      total_pairs: res.total_pairs,
      explanation: res.explanation,
    });
    this.storeLocalNotes();
  }

  async checkCurrent(): Promise<void> {
    const q = this.currentQuestion();
    if (!q || q.submitted || !this.isAnswered(q) || this.submitting()) return;
    this.submitting.set(true);
    this.error.set('');
    try {
      await this.checkAnswer(q);
    } catch (err: any) {
      this.error.set(err.error?.error || 'ส่งคำตอบไม่สำเร็จ');
    }
    this.submitting.set(false);
  }

  /* ------------------------------------------------------------ submitting the round */

  askSubmit(): void {
    this.saveCurrent();
    this.confirmOpen.set(true);
  }

  submitMessage(): string {
    const remaining = this.questions().length - this.answeredCount();
    const flagged = this.questions().filter((q) => q.flagged).length;
    const parts = [];
    if (remaining) parts.push(`ยังไม่ได้ตอบ ${remaining} ข้อ (นับเป็นข้อที่ผิด)`);
    if (flagged) parts.push(`มีข้อที่ทำเครื่องหมายทบทวนไว้ ${flagged} ข้อ`);
    if (!parts.length) parts.push(`ตอบครบ ${this.questions().length} ข้อแล้ว`);
    return `${parts.join(' และ')} เมื่อส่งแล้วจะแก้คำตอบไม่ได้`;
  }

  async finishSession(): Promise<void> {
    const sid = this.sessionId();
    if (!sid || this.submitting()) return;
    this.submitting.set(true);
    this.error.set('');
    try {
      // Every answer on screen must reach the server first, or it would be marked wrong
      if (this.quizMode === 'EXERCISE') {
        for (const q of this.questions()) if (!q.submitted && this.isAnswered(q)) await this.checkAnswer(q);
      } else {
        this.questions().filter((q) => q.dirty).forEach((q) => this.queueSave(q.id));
        await this.saveQueue;
        if (this.questions().some((q) => q.dirty)) throw new Error('unsaved answers');
      }
      const res = await firstValueFrom(this.api.completeQuizSession(sid));
      try {
        localStorage.removeItem(this.notesKey(sid));
      } catch {
        // storage blocked: nothing was kept
      }
      this.summaryResult.set(res);
      this.stage.set('RESULT');
    } catch (err: any) {
      this.error.set(err.error?.error || 'ส่งไม่สำเร็จ คำตอบบางข้ออาจยังไม่ถูกบันทึก กรุณาตรวจสอบการเชื่อมต่อแล้วกดส่งอีกครั้ง');
    }
    this.confirmOpen.set(false);
    this.submitting.set(false);
  }

  /* ------------------------------------------------------------ AI hints (Exercise only) */

  canAskHint(): boolean {
    const q = this.currentQuestion();
    return !!q && !q.hint && !q.submitted && !this.aiLoading() && this.hintsLeft() > 0;
  }

  askAiHint(): void {
    const q = this.currentQuestion();
    if (this.quizMode !== 'EXERCISE' || !this.canAskHint()) return;

    this.aiLoading.set(true);
    this.error.set('');
    this.api.requestAiHint(q.id, 'EXERCISE_HINT').subscribe({
      next: (res) => {
        this.hintsUsed.set(res.hint_used_count);
        this.patchQuestion(q.id, { hint: res.recommendation || res.hint });
        this.storeLocalNotes();
        this.aiLoading.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.error || 'ขอคำแนะนำ AI ไม่สำเร็จ กรุณาลองอีกครั้ง');
        this.aiLoading.set(false);
      },
    });
  }

  /* ------------------------------------------------------------ navigation and labels */

  prevQuestion(): void {
    this.goToQuestion(this.currentIndex() - 1);
  }

  nextQuestion(): void {
    this.goToQuestion(this.currentIndex() + 1);
  }

  goToQuestion(idx: number): void {
    if (idx < 0 || idx >= this.questions().length) return;
    this.saveCurrent();
    this.currentIndex.set(idx);
  }

  topicLabel(q: any): string {
    const chapter = q.order_index != null ? `บทที่ ${q.order_index}` : '';
    const tag = q.tags?.[0]?.name || '';
    if (this.quizMode === 'FINAL') return `รวมทุกบท · ${chapter}: ${tag}`;
    return [chapter, tag].filter(Boolean).join(' · ');
  }

  /** File name in the code header: the public class, else the first class in the snippet */
  codeFileName(code: string): string {
    const name = (/public\s+(?:abstract\s+|final\s+)*(?:class|interface)\s+(\w+)/.exec(code) || /\b(?:class|interface)\s+(\w+)/.exec(code))?.[1];
    return name ? `${name}.java` : 'ตัวอย่างโค้ด';
  }

  cellState(q: any): string {
    if (q.flagged) return 'flag';
    if (q.submitted && !q.is_correct) return 'bad';
    return this.isAnswered(q) ? 'done' : '';
  }

  cellLabel(q: any, i: number): string {
    const state = q.submitted ? (q.is_correct ? 'ตอบถูก' : 'ตอบผิด') : this.isAnswered(q) ? 'ตอบแล้ว' : 'ยังไม่ตอบ';
    return `ข้อ ${i + 1} ${state}${q.flagged ? ' ทำเครื่องหมายทบทวน' : ''}`;
  }
}
