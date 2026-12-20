import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

/** Admin table pager: "แสดง 1–5 จาก N รายการ (หน้า 1 จาก P)" + page buttons with ellipsis. */
@Component({
  selector: 'app-pager',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="ad-pager" *ngIf="total > 0">
      <span class="info">แสดง <b>{{ from }}–{{ to }}</b> จาก <b>{{ total }}</b> รายการ (หน้า {{ current }} จาก {{ pages }})</span>
      <nav class="btns" *ngIf="pages > 1" aria-label="เปลี่ยนหน้า">
        <button type="button" [disabled]="current <= 1" (click)="go(current - 1)" aria-label="หน้าก่อนหน้า">&lt;</button>
        <ng-container *ngFor="let p of items">
          <span *ngIf="p === 0" class="gap">…</span>
          <button *ngIf="p !== 0" type="button" [class.on]="p === current" (click)="go(p)">{{ p }}</button>
        </ng-container>
        <button type="button" [disabled]="current >= pages" (click)="go(current + 1)" aria-label="หน้าถัดไป">&gt;</button>
      </nav>
    </div>
  `,
})
export class PagerComponent {
  @Input() total = 0;
  @Input() page = 1;
  @Input() size = 5;
  @Output() pageChange = new EventEmitter<number>();

  get pages(): number { return Math.max(1, Math.ceil(this.total / this.size)); }
  get current(): number { return Math.min(Math.max(1, this.page), this.pages); }
  get from(): number { return (this.current - 1) * this.size + 1; }
  get to(): number { return Math.min(this.total, this.current * this.size); }
  /** Page numbers; 0 = ellipsis. Shows first, last and current ±1. */
  get items(): number[] {
    const n = this.pages, c = this.current, out: number[] = [];
    for (let p = 1; p <= n; p++) {
      if (p === 1 || p === n || Math.abs(p - c) <= 1) out.push(p);
      else if (out[out.length - 1] !== 0) out.push(0);
    }
    return out;
  }
  go(p: number): void {
    if (p >= 1 && p <= this.pages && p !== this.current) this.pageChange.emit(p);
  }
}
