import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { AdminStudentsComponent } from '../students/admin-students.component';
import { QuestionEditorComponent } from '../shared/question-editor.component';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, AdminStudentsComponent, QuestionEditorComponent],
  templateUrl: './admin-dashboard.component.html',
  styleUrl: './admin-dashboard.component.css',
})
export class AdminDashboardComponent implements OnInit {
  private api = inject(ApiService);

  activeTab = signal<'students' | 'lessons' | 'questions' | 'stats'>('students');
  stats = signal<any>(null);
  students = signal<any[]>([]);
  tagStats = signal<any[]>([]);
  lessons = signal<any[]>([]);
  tags = signal<any[]>([]);
  questions = signal<any[]>([]);
  message = signal('');
  errorMsg = signal('');

  // Inline Lesson Form
  showLessonForm = false;
  editingLessonId: number | null = null;
  lessonForm = { order_index: 1, title: '', description: '' };

  // Question form (all three formats)
  showQuestionForm = signal(false);
  editingQuestion = signal<any>(null);

  ngOnInit(): void {
    this.loadAll();
  }

  loadAll(): void {
    this.api.getAdminOverview().subscribe({
      next: (res) => {
        this.stats.set(res.stats);
        this.students.set(res.students || []);
        this.tagStats.set(res.tagStats || []);
      },
      error: (err) => this.showError(err.error?.error || 'ไม่สามารถโหลดข้อมูลภาพรวมได้'),
    });
    this.api.getAdminLessons().subscribe({
      next: (res) => this.lessons.set(res.lessons || []),
    });
    this.api.getAdminTags().subscribe({
      next: (res) => this.tags.set(res.tags || []),
    });
    this.api.getAdminQuestions().subscribe({
      next: (res) => this.questions.set(res.questions || []),
    });
  }

  setTab(tab: 'students' | 'lessons' | 'questions' | 'stats'): void {
    this.activeTab.set(tab);
    this.message.set('');
    this.errorMsg.set('');
  }

  getInitial(name: string): string {
    return (name || '?').trim().charAt(0).toUpperCase();
  }

  // Lesson CRUD
  openLessonForm(lesson?: any): void {
    if (lesson) {
      this.editingLessonId = lesson.id;
      this.lessonForm = {
        order_index: lesson.order_index,
        title: lesson.title,
        description: lesson.description || '',
      };
    } else {
      this.editingLessonId = null;
      this.lessonForm = {
        order_index: this.lessons().length + 1,
        title: '',
        description: 'ความรู้และความเข้าใจ',
      };
    }
    this.showLessonForm = true;
  }

  saveLesson(): void {
    if (!this.lessonForm.title.trim()) return;
    const obs$ = this.editingLessonId
      ? this.api.updateAdminLesson(this.editingLessonId, this.lessonForm)
      : this.api.createAdminLesson(this.lessonForm);

    obs$.subscribe({
      next: () => {
        this.showLessonForm = false;
        this.showSuccess('บันทึกบทเรียนเรียบร้อยแล้ว');
        this.loadAll();
      },
      error: (err) => this.showError(err.error?.error || 'บันทึกบทเรียนไม่สำเร็จ'),
    });
  }

  deleteLesson(id: number): void {
    if (!confirm('ยืนยันการลบบทเรียนนี้?')) return;
    this.api.deleteAdminLesson(id).subscribe({
      next: () => {
        this.showSuccess('ลบบทเรียนเรียบร้อยแล้ว');
        this.loadAll();
      },
      error: (err) => this.showError(err.error?.error || 'ไม่สามารถลบบทเรียนได้'),
    });
  }

  // Question CRUD
  openQuestionForm(): void {
    this.editingQuestion.set(null);
    this.showQuestionForm.set(true);
  }

  editQuestion(q: any): void {
    this.editingQuestion.set(q);
    this.showQuestionForm.set(true);
  }

  onQuestionSaved(): void {
    this.showQuestionForm.set(false);
    this.showSuccess('บันทึกข้อสอบเรียบร้อยแล้ว');
    this.loadAll();
  }

  deleteQuestion(id: number): void {
    if (!confirm('ยืนยันลบข้อสอบนี้?')) return;
    this.api.deleteAdminQuestion(id).subscribe({
      next: () => {
        this.showSuccess('ลบข้อสอบเรียบร้อยแล้ว');
        this.loadAll();
      },
      error: (err) => this.showError(err.error?.error || 'ลบข้อสอบไม่สำเร็จ'),
    });
  }

  private showSuccess(msg: string): void {
    this.errorMsg.set('');
    this.message.set(msg);
  }

  private showError(msg: string): void {
    this.message.set('');
    this.errorMsg.set(msg);
  }
}
