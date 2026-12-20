import { Component, OnInit, OnDestroy, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Observable, of } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { AnswerInputComponent } from '../../../shared/answer-input/answer-input.component';

@Component({
  selector: 'app-quiz-runner',
  standalone: true,
  imports: [CommonModule, RouterModule, AnswerInputComponent],
  templateUrl: './quiz-runner.component.html',
  styleUrl: './quiz-runner.component.css',
})
export class QuizRunnerComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private api = inject(ApiService);

  quizMode: 'PRETEST' | 'EXERCISE' | 'POSTTEST' | 'FINAL' = 'PRETEST';

  /** Pre-test and the course Post-test: whole course, 10 questions per chapter, no AI */
  get isCourseTest(): boolean {
    return this.quizMode === 'PRETEST' || this.quizMode === 'FINAL';
  }

  /** Short Thai name of the current test type */
  get modeLabel(): string {
    switch (this.quizMode) {
      case 'PRETEST': return 'แบบทดสอบก่อนเรียน';
      case 'EXERCISE': return 'แบบฝึกหัดระหว่างเรียน';
      case 'POSTTEST': return 'แบบทดสอบท้ายบท (Quiz)';
      default: return 'แบบทดสอบหลังเรียน (Post-test)';
    }
  }
  lessonId: number | null = null;

  stage = signal<'INTRO' | 'ACTIVE' | 'RESULT'>('INTRO');
  loading = signal(false);
  submitting = signal(false);
  aiLoading = signal(false);
  error = signal('');
  aiHint = signal('');
  aiUsedCount = signal(0);
  /** Pre-test can be taken once: the learner's earlier Pre-test result, if any */
  pretestDone = signal<any>(null);

  sessionId = signal<number | null>(null);
  questions = signal<any[]>([]);
  currentIndex = signal(0);
  summaryResult = signal<any>(null);

  elapsedSeconds = signal(0);
  private timerHandle: any = null;

  currentQuestion = computed(() => this.questions()[this.currentIndex()] || null);
  answeredCount = computed(() => this.questions().filter((q) => this.isAnswered(q)).length);

  formattedTime = computed(() => this.formatDuration(this.elapsedSeconds()));

  modeTitle = computed(() => {
    if (this.quizMode === 'PRETEST') return 'PRETEST';
    if (this.quizMode === 'EXERCISE') return 'EXERCISE';
    if (this.quizMode === 'FINAL') return 'POST-TEST';
    return 'QUIZ';
  });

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

  ngOnDestroy(): void {
    this.stopTimer();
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

  private startTimer(): void {
    this.stopTimer();
    this.elapsedSeconds.set(0);
    this.timerHandle = setInterval(() => {
      this.elapsedSeconds.update((v) => v + 1);
    }, 1000);
  }

  private stopTimer(): void {
    if (this.timerHandle) {
      clearInterval(this.timerHandle);
      this.timerHandle = null;
    }
  }

  startQuiz(): void {
    this.loading.set(true);
    this.error.set('');
    this.aiHint.set('');
    this.aiUsedCount.set(0);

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
        this.sessionId.set(res.session_id || res.sessionId);
        this.questions.set((res.questions || []).map((q: any) => ({ ...q, answer: q.submitted_answer || null, complete: !!q.submitted_answer })));
        this.currentIndex.set(0);
        this.stage.set('ACTIVE');
        this.loading.set(false);
        this.startTimer();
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

  selectOption(key: string): void {
    const q = this.currentQuestion();
    if (!q) return;
    if (this.quizMode === 'EXERCISE' && q.submitted) return;

    const updated = [...this.questions()];
    updated[this.currentIndex()] = { ...q, selected_option: key };
    this.questions.set(updated);

    if (this.quizMode !== 'EXERCISE' && this.sessionId()) {
      this.api.submitSessionAnswer(this.sessionId()!, q.question_id || q.id, key).subscribe();
    }
  }

  /** Multiple choice: an option picked. Matching: every pair matched. Fill in: text typed. */
  isAnswered(q: any): boolean {
    if (!q) return false;
    if (q.question_type === 'MATCHING' || q.question_type === 'FILL_IN_BLANK') return !!q.complete;
    return !!q.selected_option;
  }

  /** Answer change from a matching / fill-in question */
  onTypedAnswer(ev: { answer: any; complete: boolean }): void {
    const q = this.currentQuestion();
    if (!q || (this.quizMode === 'EXERCISE' && q.submitted)) return;
    const updated = [...this.questions()];
    updated[this.currentIndex()] = { ...q, answer: ev.answer, complete: ev.complete, dirty: true };
    this.questions.set(updated);
    // Tests save as they go; matching saves once every pair is matched, fill-in when the box loses focus
    if (this.quizMode !== 'EXERCISE' && q.question_type === 'MATCHING' && ev.complete) this.saveTypedAnswer();
  }

  /** Save the current matching / fill-in answer of a test round (not Exercise: that is checked on demand) */
  saveTypedAnswer(): void {
    this.pendingSave().subscribe({ error: (err) => this.error.set(err.error?.error || 'บันทึกคำตอบไม่สำเร็จ') });
  }

  /** The save request for the current unsaved matching / fill-in answer, or an empty one */
  private pendingSave(): Observable<any> {
    const q = this.currentQuestion();
    const sid = this.sessionId();
    if (!q || !sid || this.quizMode === 'EXERCISE' || !q.complete || !q.dirty) return of(null);
    const updated = [...this.questions()];
    updated[this.currentIndex()] = { ...q, dirty: false };
    this.questions.set(updated);
    return this.api.submitSessionAnswer(sid, q.question_id || q.id, q.answer);
  }

  /** Text under an Exercise answer after it is checked */
  feedbackText(q: any): string {
    if (q.is_correct) return 'ถูกต้อง! บันทึกและปรับค่าความรู้สะสมรายหัวข้อแล้ว';
    if (q.question_type === 'MATCHING') return `จับคู่ถูก ${q.correct_pairs ?? 0} จาก ${q.total_pairs ?? 0} คู่ (ได้คะแนนตามสัดส่วนคู่ที่ถูก)`;
    if (q.question_type === 'FILL_IN_BLANK') return 'ไม่ถูกต้อง (ดูคำตอบที่ยอมรับด้านบน)';
    return 'ไม่ถูกต้อง (เฉลย: ' + q.correct_option + ')';
  }

  submitExerciseAnswer(): void {
    const q = this.currentQuestion();
    const sid = this.sessionId();
    if (!q || !sid || !this.isAnswered(q) || q.submitted) return;
    const payload = q.question_type === 'MATCHING' || q.question_type === 'FILL_IN_BLANK' ? q.answer : q.selected_option;

    this.submitting.set(true);
    this.api.submitSessionAnswer(sid, q.question_id || q.id, payload).subscribe({
      next: (res) => {
        const updated = [...this.questions()];
        updated[this.currentIndex()] = {
          ...q,
          submitted: true,
          is_correct: res.is_correct,
          correct_option: res.correct_option,
          correct_matches: res.correct_matches,
          correct_answers: res.correct_answers,
          correct_pairs: res.correct_pairs,
          total_pairs: res.total_pairs,
          explanation: res.explanation,
        };
        this.questions.set(updated);
        this.submitting.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.error || 'ส่งคำตอบไม่สำเร็จ');
        this.submitting.set(false);
      },
    });
  }

  finishSession(): void {
    const sid = this.sessionId();
    if (!sid) return;

    if (this.answeredCount() < this.questions().length) {
      const remaining = this.questions().length - this.answeredCount();
      if (!confirm(`คุณยังไม่ได้เลือกคำตอบอีก ${remaining} ข้อ (ใช้เวลาไปแล้ว ${this.formattedTime()}) ต้องการยืนยันส่งแบบทดสอบหรือไม่?`)) {
        return;
      }
    }

    this.submitting.set(true);
    // save a fill-in answer that is still in the box before submitting the round
    this.pendingSave().subscribe({
      next: () => this.completeRound(sid),
      error: () => this.completeRound(sid),
    });
  }

  private completeRound(sid: number): void {
    this.api.completeQuizSession(sid).subscribe({
      next: (res) => {
        this.stopTimer();
        this.summaryResult.set(res);
        this.stage.set('RESULT');
        this.submitting.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.error || 'ไม่สามารถส่งแบบทดสอบได้');
        this.submitting.set(false);
      },
    });
  }

  askAiHint(): void {
    const q = this.currentQuestion();
    // AI hints are only for Exercise rounds (team rule)
    if (!q || this.quizMode !== 'EXERCISE') return;

    this.aiLoading.set(true);
    this.aiUsedCount.update((c) => c + 1);

    this.api
      .requestAiHint(q.question_id || q.id, 'EXERCISE_HINT')
      .subscribe({
        next: (res) => {
          this.aiHint.set(res.recommendation || res.hint);
          this.aiLoading.set(false);
        },
        error: () => {
          this.aiHint.set('ไม่สามารถเชื่อมต่อ AI ได้ในขณะนี้ กรุณาทบทวนแนวคิดหลักของหัวข้อในบทเรียน');
          this.aiLoading.set(false);
        },
      });
  }

  prevQuestion(): void {
    this.saveTypedAnswer();
    if (this.currentIndex() > 0) {
      this.currentIndex.update((i) => i - 1);
      this.aiHint.set('');
    }
  }

  nextQuestion(): void {
    this.saveTypedAnswer();
    if (this.currentIndex() < this.questions().length - 1) {
      this.currentIndex.update((i) => i + 1);
      this.aiHint.set('');
    }
  }

  goToQuestion(idx: number): void {
    this.saveTypedAnswer();
    this.currentIndex.set(idx);
    this.aiHint.set('');
  }
}
