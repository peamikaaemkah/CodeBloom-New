import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ChapterTitlePipe } from '../../../../core/pipes/chapter-title.pipe';
import { RouterModule } from '@angular/router';
import { ApiService } from '../../../../core/services/api.service';

/** คลังเนื้อหา: one row per chapter (layout from the CodeBloom lesson page design). */
@Component({
  selector: 'app-lesson-list',
  standalone: true,
  imports: [CommonModule, RouterModule, ChapterTitlePipe],
  templateUrl: './lesson-list.component.html',
  styleUrl: './lesson-list.component.css',
})
export class LessonListComponent implements OnInit {
  private api = inject(ApiService);
  lessons = signal<any[]>([]);
  loading = signal(true);

  total(l: any): number {
    return (l.sub_lessons || []).length;
  }

  read(l: any): number {
    return (l.sub_lessons || []).filter((s: any) => s.completed).length;
  }

  ngOnInit(): void {
    this.api.getLessons().subscribe({
      next: (res) => {
        this.lessons.set(res.lessons || []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
