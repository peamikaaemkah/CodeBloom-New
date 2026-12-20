import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ChapterTitlePipe } from '../../../../core/pipes/chapter-title.pipe';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { ApiService } from '../../../../core/services/api.service';
import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'app-lesson-detail',
  standalone: true,
  imports: [CommonModule, RouterModule, ChapterTitlePipe],
  templateUrl: './lesson-detail.component.html',
  styleUrl: './lesson-detail.component.css',
})
export class LessonDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private api = inject(ApiService);
  private auth = inject(AuthService);

  lesson = signal<any>(null);
  progress = signal<any>(null);
  loading = signal(true);
  error = signal('');
  /** Sub-topic being saved as read */
  savingId = signal<number | null>(null);
  saveError = signal('');

  get isAdmin(): boolean {
    return this.auth.currentUser()?.role === 'ADMIN';
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.api.getLessonDetail(id).subscribe({
      next: (res) => {
        this.lesson.set(res.lesson);
        this.progress.set(res.progress);
        this.loading.set(false);
        // opened from a sub-topic on the learning path: jump to it
        const frag = this.route.snapshot.fragment;
        if (frag) setTimeout(() => document.getElementById(frag)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
      },
      error: (err) => {
        this.error.set(err.error?.error || 'ไม่สามารถเข้าถึงบทเรียนได้');
        this.loading.set(false);
      },
    });
  }

  unreadCount(): number {
    return (this.lesson()?.contents || []).filter((c: any) => !c.is_read).length;
  }

  /** Marks one sub-topic as read; the chapter Exercise opens once every sub-topic is read. */
  markRead(content: any): void {
    const l = this.lesson();
    if (!l || content.is_read || this.savingId() !== null) return;
    this.savingId.set(content.id);
    this.saveError.set('');
    this.api.markSubLessonRead(l.id, content.id).subscribe({
      next: (res) => {
        const readIds = new Set<number>(res.read_sub_lesson_ids || [content.id]);
        // new objects so the page re-renders (this app runs without zone.js)
        this.lesson.set({ ...l, contents: l.contents.map((c: any) => ({ ...c, is_read: c.is_read || readIds.has(c.id) })) });
        this.progress.set(res.progress);
        this.savingId.set(null);
      },
      error: (err) => {
        this.saveError.set(err.error?.error || 'บันทึกการอ่านไม่สำเร็จ');
        this.savingId.set(null);
      },
    });
  }

  scrollTo(id: number): void {
    document.getElementById('sub-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
