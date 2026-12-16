import { Component, EventEmitter, Input, OnChanges, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';

const KEYS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

/** Add / edit form for all three question formats: multiple choice, matching, fill in the blank. */
@Component({
  selector: 'app-question-editor',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './question-editor.component.html',
})
export class QuestionEditorComponent implements OnChanges {
  private api = inject(ApiService);

  @Input() lessons: any[] = [];
  @Input() tags: any[] = [];
  /** Question to edit (admin format), or null to add a new one */
  @Input() question: any = null;
  @Output() saved = new EventEmitter<any>();
  @Output() cancel = new EventEmitter<void>();

  readonly types = [
    { id: 'MULTIPLE_CHOICE', label: 'ปรนัย', icon: 'fa-solid fa-list-ul' },
    { id: 'MATCHING', label: 'จับคู่', icon: 'fa-solid fa-arrows-left-right' },
    { id: 'FILL_IN_BLANK', label: 'เติมคำ', icon: 'fa-solid fa-i-cursor' },
  ];

  f: any = {};
  saving = signal(false);
  error = signal('');

  ngOnChanges(): void {
    const q = this.question;
    const tagId = q?.tag_id || q?.tag_relations?.[0]?.knowledge_tag_id || this.tags[0]?.id || null;
    this.f = {
      type: q?.question_type || 'MULTIPLE_CHOICE',
      lesson_id: q?.lesson_id || this.lessonOfTag(tagId) || this.lessons[0]?.id || null,
      tagId,
      difficulty: q?.difficulty || 'MEDIUM',
      question_text: q?.question_text || '',
      code_snippet: q?.code_snippet || '',
      explanation: q?.explanation || '',
      options: q?.options?.length
        ? q.options.map((o: any) => ({ option_text: o.option_text, is_correct: !!o.is_correct }))
        : [0, 1, 2, 3].map((i) => ({ option_text: '', is_correct: i === 0 })),
      pairs: q?.pairs?.length ? q.pairs.map((p: any) => ({ ...p })) : [{ left: '', right: '' }, { left: '', right: '' }, { left: '', right: '' }],
      answers: q?.accepted_answers?.length ? q.accepted_answers.map((a: string) => ({ text: a })) : [{ text: '' }],
      case_sensitive: !!q?.case_sensitive,
    };
    this.error.set('');
  }

  key(i: number): string {
    return KEYS[i];
  }
  lessonOfTag(tagId: number | null): number | null {
    const t = this.tags.find((x) => x.id === tagId);
    return t?.lesson_id ?? t?.lessons?.[0]?.id ?? null;
  }
  tagsOfLesson(): any[] {
    const list = this.tags.filter((t) => (t.lesson_id ?? t.lessons?.[0]?.id) === this.f.lesson_id);
    return list.length ? list : this.tags;
  }
  onLessonChange(): void {
    const list = this.tagsOfLesson();
    if (!list.some((t) => t.id === this.f.tagId)) this.f.tagId = list[0]?.id ?? null;
  }

  setCorrect(i: number): void {
    this.f.options.forEach((o: any, idx: number) => (o.is_correct = idx === i));
  }
  addOption(): void {
    if (this.f.options.length < 8) this.f.options.push({ option_text: '', is_correct: false });
  }
  removeOption(i: number): void {
    if (this.f.options.length <= 2) return;
    const wasCorrect = this.f.options[i].is_correct;
    this.f.options.splice(i, 1);
    if (wasCorrect) this.f.options[0].is_correct = true;
  }
  addPair(): void {
    if (this.f.pairs.length < 10) this.f.pairs.push({ left: '', right: '' });
  }
  removePair(i: number): void {
    if (this.f.pairs.length > 2) this.f.pairs.splice(i, 1);
  }
  addAnswer(): void {
    if (this.f.answers.length < 10) this.f.answers.push({ text: '' });
  }
  removeAnswer(i: number): void {
    if (this.f.answers.length > 1) this.f.answers.splice(i, 1);
  }

  private validate(): string {
    const f = this.f;
    if (!f.question_text.trim()) return 'กรุณาระบุโจทย์คำถาม';
    if (!f.tagId) return 'กรุณาเลือกหัวข้อ (Knowledge Tag)';
    if (f.type === 'MULTIPLE_CHOICE') {
      if (f.options.some((o: any) => !o.option_text.trim())) return 'กรุณากรอกตัวเลือกให้ครบ หรือลบตัวเลือกที่ไม่ใช้';
    } else if (f.type === 'MATCHING') {
      if (f.pairs.some((p: any) => !p.left.trim() || !p.right.trim())) return 'กรุณากรอกทั้งฝั่งซ้ายและขวาให้ครบทุกคู่ หรือลบคู่ที่ไม่ใช้';
    } else if (!f.answers.some((a: any) => a.text.trim())) {
      return 'กรุณากำหนดคำตอบที่ยอมรับได้อย่างน้อย 1 คำตอบ';
    }
    return '';
  }

  save(): void {
    const msg = this.validate();
    if (msg) {
      this.error.set(msg);
      return;
    }
    const f = this.f;
    const payload: any = {
      question_type: f.type,
      tagId: f.tagId,
      difficulty: f.difficulty,
      question_text: f.question_text.trim(),
      code_snippet: f.code_snippet,
      explanation: f.explanation,
    };
    if (f.type === 'MULTIPLE_CHOICE') {
      payload.options = f.options.map((o: any, i: number) => ({ option_key: KEYS[i], option_text: o.option_text.trim(), is_correct: o.is_correct }));
    } else if (f.type === 'MATCHING') {
      payload.pairs = f.pairs.map((p: any) => ({ left: p.left.trim(), right: p.right.trim() }));
    } else {
      payload.accepted_answers = f.answers.map((a: any) => a.text.trim()).filter((a: string) => a);
      payload.case_sensitive = f.case_sensitive;
    }
    this.saving.set(true);
    this.error.set('');
    const req$ = this.question?.id ? this.api.updateAdminQuestion(this.question.id, payload) : this.api.createAdminQuestion(payload);
    req$.subscribe({
      next: (res) => {
        this.saving.set(false);
        this.saved.emit(res);
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(err.error?.error || 'บันทึกไม่สำเร็จ');
      },
    });
  }
}
