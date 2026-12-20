import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { QuestionEditorComponent } from '../shared/question-editor.component';
import { PagerComponent } from '../shared/pager.component';
import { ConfirmDialogComponent } from '../shared/confirm-dialog.component';

@Component({
  selector: 'app-admin-questions',
  standalone: true,
  imports: [CommonModule, FormsModule, QuestionEditorComponent, ConfirmDialogComponent, PagerComponent],
  templateUrl: './admin-questions.component.html',
  styleUrl: './admin-questions.component.css',
})
export class AdminQuestionsComponent implements OnInit {
  private api = inject(ApiService);
  questions = signal<any[]>([]);

  page = signal(1);
  readonly pageSize = 5;
  paged(list: any[]): any[] {
    const pages = Math.max(1, Math.ceil(list.length / this.pageSize));
    const p = Math.min(this.page(), pages);
    return list.slice((p - 1) * this.pageSize, p * this.pageSize);
  }
  lessons = signal<any[]>([]);
  tags = signal<any[]>([]);
  message = signal('');
  loaded = signal(false);
  showForm = signal(false);
  editing = signal<any>(null);
  confirmDelete = signal<any>(null);

  search = '';
  filterLessonId: number | undefined = undefined;
  filterDifficulty = '';
  filterType = '';

  readonly typeLabels: Record<string, string> = { MULTIPLE_CHOICE: 'ปรนัย', MATCHING: 'จับคู่', FILL_IN_BLANK: 'เติมคำ' };

  ngOnInit(): void {
    this.api.getAdminLessons().subscribe((res) => this.lessons.set(res.lessons || []));
    this.api.getAdminTags().subscribe((res) => this.tags.set(res.tags || []));
    this.loadQuestions();
  }

  loadQuestions(): void {
    this.api
      .getAdminQuestions({
        search: this.search || undefined,
        lessonId: this.filterLessonId,
        difficulty: this.filterDifficulty || undefined,
        type: this.filterType || undefined,
      })
      .subscribe({
        next: (res) => {
          this.questions.set(res.questions || []);
          this.page.set(1);
          this.loaded.set(true);
        },
        error: () => this.loaded.set(true),
      });
  }

  openNewForm(): void {
    this.editing.set(null);
    this.showForm.set(true);
    window.scrollTo({ top: 0 });
  }

  editQuestion(q: any): void {
    this.editing.set(q);
    this.showForm.set(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  onSaved(): void {
    this.showForm.set(false);
    this.message.set('บันทึกข้อสอบเรียบร้อยแล้ว');
    this.loadQuestions();
  }

  answerSummary(q: any): string {
    if (q.question_type === 'MATCHING') return `${q.pairs?.length || 0} คู่`;
    if (q.question_type === 'FILL_IN_BLANK') return (q.accepted_answers || []).join(' / ');
    if (!q.correct_option) return '';
    const opt = (q.options || []).find((o: any) => o.option_key === q.correct_option);
    return `เฉลย ${q.correct_option}` + (opt?.option_text ? ` (${opt.option_text})` : '');
  }

  hasHistory(q: any): boolean {
    return (q.usage?.submissions || 0) > 0 || (q.usage?.rounds || 0) > 0;
  }

  deleteQuestion(q: any): void {
    this.confirmDelete.set(null);
    this.api.deleteAdminQuestion(q.id).subscribe({
      next: (res) => {
        this.message.set(res.message || 'ลบข้อสอบเรียบร้อยแล้ว');
        this.loadQuestions();
      },
      error: (err) => this.message.set(err.error?.error || 'ลบไม่สำเร็จ'),
    });
  }
}
