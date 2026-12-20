import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { PagerComponent } from '../shared/pager.component';
import { ConfirmDialogComponent } from '../shared/confirm-dialog.component';

@Component({
  selector: 'app-admin-tags',
  standalone: true,
  imports: [CommonModule, FormsModule, ConfirmDialogComponent, PagerComponent],
  templateUrl: './admin-tags.component.html',
  styleUrl: './admin-tags.component.css',
})
export class AdminTagsComponent implements OnInit {
  private api = inject(ApiService);
  tags = signal<any[]>([]);

  page = signal(1);
  readonly pageSize = 5;
  paged(list: any[]): any[] {
    const pages = Math.max(1, Math.ceil(list.length / this.pageSize));
    const p = Math.min(this.page(), pages);
    return list.slice((p - 1) * this.pageSize, p * this.pageSize);
  }
  lessons = signal<any[]>([]);
  message = signal('');
  loaded = signal(false);
  formError = signal('');
  showForm = signal(false);
  saving = signal(false);
  toDelete = signal<any>(null);

  editingId: number | null = null;
  f: any = { tag_name: '', lesson_id: null, description: '' };
  q = '';
  lessonFilter: number | null = null;

  shownTags(): any[] {
    const q = this.q.trim().toLowerCase();
    return this.tags().filter(
      (t) =>
        (this.lessonFilter === null || t.lesson_id === this.lessonFilter) &&
        (!q || `${t.tag_name} ${t.description || ''}`.toLowerCase().includes(q))
    );
  }

  ngOnInit(): void {
    this.loadTags();
    this.api.getAdminLessons().subscribe((res) => this.lessons.set(res.lessons || []));
  }

  loadTags(): void {
    this.api.getAdminTags().subscribe({
      next: (res) => {
        this.tags.set(res.tags || []);
        this.loaded.set(true);
      },
      error: () => this.loaded.set(true),
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.showForm()) this.showForm.set(false);
  }

  openAdd(): void {
    this.editingId = null;
    this.f = { tag_name: '', lesson_id: this.lessons()[0]?.id ?? null, description: '' };
    this.formError.set('');
    this.showForm.set(true);
  }

  openEdit(t: any): void {
    this.editingId = t.id;
    this.f = { tag_name: t.tag_name, lesson_id: t.lesson_id ?? null, description: t.description || '' };
    this.formError.set('');
    this.showForm.set(true);
  }

  save(): void {
    if (!this.f.tag_name.trim()) {
      this.formError.set('กรุณาระบุชื่อ Knowledge Tag');
      return;
    }
    const payload = { tag_name: this.f.tag_name.trim(), lesson_id: this.f.lesson_id, description: this.f.description };
    const req$ = this.editingId ? this.api.updateAdminTag(this.editingId, payload) : this.api.createAdminTag(payload);
    this.saving.set(true);
    req$.subscribe({
      next: (res) => {
        this.saving.set(false);
        this.showForm.set(false);
        this.message.set(res.message || 'บันทึกเรียบร้อยแล้ว');
        this.loadTags();
      },
      error: (err) => {
        this.saving.set(false);
        this.formError.set(err.error?.error || 'บันทึกไม่สำเร็จ');
      },
    });
  }

  deleteTag(): void {
    const t = this.toDelete();
    if (!t) return;
    this.api.deleteAdminTag(t.id).subscribe({
      next: (res) => {
        this.toDelete.set(null);
        this.message.set(res.message);
        this.loadTags();
      },
      error: (err) => {
        this.toDelete.set(null);
        this.message.set(err.error?.error || 'ลบไม่สำเร็จ');
      },
    });
  }
}
