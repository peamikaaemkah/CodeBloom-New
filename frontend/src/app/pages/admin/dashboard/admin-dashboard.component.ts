import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../../core/services/api.service';
import { AdminStudentsComponent } from '../students/admin-students.component';

/** Admin overview: class KPIs (incl. Pre-test vs Post-test), learner manager, topics learners struggle with */
@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, AdminStudentsComponent],
  templateUrl: './admin-dashboard.component.html',
  styleUrl: './admin-dashboard.component.css',
})
export class AdminDashboardComponent implements OnInit {
  private api = inject(ApiService);

  /** Research criteria (fixed by the study design, shown read-only) */
  readonly PASS = 80;
  readonly REVIEW = 50;

  stats = signal<any>(null);
  tagStats = signal<any[]>([]);
  lessonNo = signal<Map<number, number>>(new Map());
  errorMsg = signal('');
  loaded = signal(false);

  /** Topics whose class average is below the 80% pass line, weakest first */
  troubleTopics = computed(() =>
    this.tagStats()
      .filter((t) => t.attempts > 0 && t.accuracy < this.PASS)
      .sort((a, b) => a.accuracy - b.accuracy)
      .slice(0, 4)
  );

  ngOnInit(): void {
    this.api.getAdminOverview().subscribe({
      next: (res) => {
        this.stats.set(res.stats);
        this.tagStats.set(res.tagStats || []);
        this.lessonNo.set(new Map((res.lessonPassRates || []).map((l: any) => [l.lesson_id, l.order_index])));
        this.loaded.set(true);
      },
      error: (err) => {
        this.errorMsg.set(err.error?.error || 'ไม่สามารถโหลดข้อมูลภาพรวมได้');
        this.loaded.set(true);
      },
    });
  }

  chapterOf(t: any): string {
    const n = this.lessonNo().get(t.lesson_id);
    return n ? `บทที่ ${n}` : 'ยังไม่ผูกบท';
  }

  pct(v: number | null | undefined): string {
    return v === null || v === undefined ? '–' : `${Number(v).toFixed(2)}%`;
  }

  gainText(): string {
    const g = this.stats()?.avgGain;
    if (g === null || g === undefined) return 'ยังไม่มีผู้เรียนทำ Post-test';
    return `${g >= 0 ? '+' : ''}${Number(g).toFixed(2)}% จากก่อนเรียน`;
  }
}
