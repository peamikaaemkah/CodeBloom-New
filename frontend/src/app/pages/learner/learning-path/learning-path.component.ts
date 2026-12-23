import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ChapterTitlePipe } from '../../../core/pipes/chapter-title.pipe';
import { RouterModule } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';

@Component({
  selector: 'app-learning-path',
  standalone: true,
  imports: [CommonModule, RouterModule, ChapterTitlePipe],
  templateUrl: './learning-path.component.html',
  styleUrl: './learning-path.component.css',
})
export class LearningPathComponent implements OnInit {
  private api = inject(ApiService);
  learningPath = signal<any>(null);
  loading = signal(true);

  /** Chapters whose sub-topic list is shown. */
  openSubs = signal<Set<number>>(new Set());

  ngOnInit(): void {
    this.api.getLearningPath().subscribe({
      next: (res) => {
        this.learningPath.set(res.learningPath);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  subsOpen(id: number): boolean { return this.openSubs().has(id); }

  toggleSubs(id: number): void { this.openSubs.set(this.flip(this.openSubs(), id)); }

  private flip(set: Set<number>, id: number): Set<number> {
    const next = new Set(set);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  }
}
