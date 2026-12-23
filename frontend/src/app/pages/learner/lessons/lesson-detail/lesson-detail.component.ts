import { Component, OnInit, inject, signal, computed, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ChapterTitlePipe } from '../../../../core/pipes/chapter-title.pipe';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ApiService } from '../../../../core/services/api.service';
import { AuthService } from '../../../../core/services/auth.service';

/** Lesson reader: sub-lesson stepper on the left, one sub-lesson at a time on the right. */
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
  private sanitizer = inject(DomSanitizer);
  /** Rendered HTML per sub-lesson id, kept so re-renders don't reset the interactive demos. */
  private richCache = new Map<number, SafeHtml>();

  lesson = signal<any>(null);
  progress = signal<any>(null);
  loading = signal(true);
  error = signal('');
  /** Sub-topic being saved as read */
  savingId = signal<number | null>(null);
  saveError = signal('');
  /** Index of the sub-lesson shown on the right */
  cur = signal(0);

  /* Reading feedback from the lesson page design: top bar, back-to-top button, step ring filling as you scroll */
  readonly RING = 2 * Math.PI * 12;
  topPct = signal(0);
  showTop = signal(false);
  /** Furthest scroll position reached per sub-lesson id (0-100), only for the ring; reading is still saved by the button */
  scrollPct = signal<Record<number, number>>({});

  current = computed(() => this.lesson()?.contents?.[this.cur()] || null);
  isLastSub = computed(() => {
    const n = this.lesson()?.contents?.length || 0;
    return n > 0 && this.cur() === n - 1;
  });

  get isAdmin(): boolean {
    return this.auth.currentUser()?.role === 'ADMIN';
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.api.getLessonDetail(id).subscribe({
      next: (res) => {
        this.lesson.set(res.lesson);
        this.progress.set(res.progress);
        const contents = res.lesson?.contents || [];
        // opened from a sub-topic on the learning path (#sub-ID): start there, else at the first unread one
        const frag = this.route.snapshot.fragment || '';
        const fromFrag = contents.findIndex((c: any) => 'sub-' + c.id === frag);
        const firstUnread = contents.findIndex((c: any) => !c.is_read);
        this.cur.set(fromFrag >= 0 ? fromFrag : firstUnread >= 0 ? firstUnread : 0);
        this.loading.set(false);
        this.initRichContent();
        setTimeout(() => this.onScroll(), 120);
        this.autoReadLast();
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

  open(i: number): void {
    const n = this.lesson()?.contents?.length || 0;
    if (i < 0 || i >= n) return;
    this.cur.set(i);
    this.saveError.set('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    this.initRichContent();
    setTimeout(() => this.onScroll(), 120);
    this.autoReadLast();
  }

  /** The last sub-lesson has no "เรียนจบ" button, so opening it counts as reading it. */
  private autoReadLast(): void {
    const c = this.current();
    if (c && this.isLastSub() && !c.is_read && !this.isAdmin) this.markRead(c);
  }

  ringOffset(c: any): string {
    const p = c.is_read ? 100 : this.scrollPct()[c.id] || 0;
    return (this.RING * (1 - p / 100)).toFixed(1);
  }

  inProgress(c: any): boolean {
    return !c.is_read && (this.scrollPct()[c.id] || 0) > 0;
  }

  toTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  @HostListener('window:scroll')
  onScroll(): void {
    const docH = document.documentElement.scrollHeight - window.innerHeight;
    this.topPct.set(docH > 0 ? Math.min(100, Math.max(0, (window.scrollY / docH) * 100)) : 0);
    this.showTop.set(window.scrollY > 260);
    const c = this.current();
    const main = document.querySelector('.rd-main') as HTMLElement | null;
    if (!c || !main) return;
    const rect = main.getBoundingClientRect();
    const total = rect.height - window.innerHeight * 0.72;
    const pct = total > 0 ? Math.max(0, Math.min(100, Math.round(((-rect.top + window.innerHeight * 0.22) / total) * 100))) : 100;
    if (pct > (this.scrollPct()[c.id] || 0)) this.scrollPct.set({ ...this.scrollPct(), [c.id]: pct });
  }

  /** "เรียนจบบทนี้และไปต่อ": saves the sub-lesson as read, then opens the next one. */
  completeAndNext(): void {
    const c = this.current();
    if (!c) return;
    const goOn = () => {
      if (!this.isLastSub()) this.open(this.cur() + 1);
    };
    if (this.isAdmin || c.is_read) goOn();
    else this.markRead(c, goOn);
  }

  /** Marks one sub-topic as read; the chapter Exercise opens once every sub-topic is read. */
  markRead(content: any, done?: () => void): void {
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
        done?.();
      },
      error: (err) => {
        this.saveError.set(err.error?.error || 'บันทึกการอ่านไม่สำเร็จ');
        this.savingId.set(null);
      },
    });
  }

  /* ---------------- rich lesson content (chapters 1-2, imported from the CodeBloom lesson page) */

  /** Sub-lessons stored as HTML start with this marker (see backend data-fix 20261221_add_ch12_lesson_content). */
  isRich(c: any): boolean {
    return typeof c?.body === 'string' && c.body.startsWith('<!--cbl-->');
  }

  /** Content is written by the course team in the database, so it is trusted (keeps the demo buttons). */
  richBody(c: any): SafeHtml {
    let html = this.richCache.get(c.id);
    if (!html) {
      html = this.sanitizer.bypassSecurityTrustHtml(c.body);
      this.richCache.set(c.id, html);
    }
    return html;
  }

  trackById(_: number, c: any): number {
    return c.id;
  }

  /** Loads the lesson stylesheet and demo script once, then sets up the demos on the page. */
  private initRichContent(): void {
    if (!(this.lesson()?.contents || []).some((c: any) => this.isRich(c))) return;
    if (!document.getElementById('cb-lessons-css')) {
      const link = document.createElement('link');
      link.id = 'cb-lessons-css';
      link.rel = 'stylesheet';
      link.href = 'lesson-content/cb-lessons.css';
      document.head.appendChild(link);
    }
    const run = () => setTimeout(() => (window as any).cbLessonInit?.(), 30);
    if ((window as any).cbLessonInit) {
      run();
      return;
    }
    let script = document.getElementById('cb-lessons-js') as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = 'cb-lessons-js';
      script.src = 'lesson-content/cb-lessons.js';
      document.body.appendChild(script);
    }
    script.addEventListener('load', run, { once: true });
  }
}
