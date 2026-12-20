import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { ConfirmDialogComponent } from '../shared/confirm-dialog.component';

@Component({
  selector: 'app-admin-lessons',
  standalone: true,
  imports: [CommonModule, FormsModule, ConfirmDialogComponent],
  templateUrl: './admin-lessons.component.html',
  styleUrl: './admin-lessons.component.css',
})
export class AdminLessonsComponent implements OnInit {
  private api = inject(ApiService);
  lessons = signal<any[]>([]);
  allTags = signal<any[]>([]);
  message = signal('');
  loaded = signal(false);
  formError = signal('');
  showForm = signal(false);
  saving = signal(false);
  toDelete = signal<any>(null);

  editingId: number | null = null;
  form: any = { order_index: 1, title: '', description: '', tagIds: [], contents: [] };

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.api.getAdminLessons().subscribe({
      next: (res) => {
        this.lessons.set(res.lessons || []);
        this.loaded.set(true);
      },
      error: () => this.loaded.set(true),
    });
    this.api.getAdminTags().subscribe((res) => this.allTags.set(res.tags || []));
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.showForm()) this.showForm.set(false);
  }

  editLesson(l: any): void {
    this.editingId = l.id;
    this.form = {
      order_index: l.order_index,
      title: l.title,
      description: l.description,
      tagIds: (l.topics || []).map((t: any) => t.knowledge_tag_id),
      // id keeps each existing sub-topic (and learners' reading history of it) when saving
      contents: (l.contents || []).map((c: any) => ({ id: c.id, title: c.title, body: c.body, code_snippet: c.code_snippet || '' })),
    };
    this.formError.set('');
    this.showForm.set(true);
  }

  /** Tags that are free or already linked to this lesson (a tag belongs to one lesson only) */
  tagsForForm(): any[] {
    return this.allTags().filter((t) => !t.lesson_id || t.lesson_id === this.editingId);
  }

  toggleTag(tagId: number): void {
    const idx = this.form.tagIds.indexOf(tagId);
    if (idx >= 0) this.form.tagIds.splice(idx, 1);
    else this.form.tagIds.push(tagId);
  }

  addContentBlock(): void {
    this.form.contents.push({ title: '', body: '', code_snippet: '' });
  }

  saveLesson(): void {
    if (!this.editingId) return;
    if (!String(this.form.title || '').trim()) {
      this.formError.set('กรุณาระบุชื่อบทเรียน');
      return;
    }
    this.saving.set(true);
    this.api.updateAdminLesson(this.editingId, this.form).subscribe({
      next: () => {
        this.saving.set(false);
        this.showForm.set(false);
        this.message.set('บันทึกบทเรียนเรียบร้อยแล้ว');
        this.loadData();
      },
      error: (err) => {
        this.saving.set(false);
        this.formError.set(err.error?.error || 'เกิดข้อผิดพลาดในการบันทึก');
      },
    });
  }

  deleteLesson(): void {
    const l = this.toDelete();
    if (!l) return;
    this.api.deleteAdminLesson(l.id).subscribe({
      next: (res) => {
        this.toDelete.set(null);
        this.message.set(res.message);
        this.loadData();
      },
      error: (err) => {
        this.toDelete.set(null);
        this.message.set(err.error?.error || 'ลบไม่สำเร็จ');
      },
    });
  }
}
