import { Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

/** The system's own confirm box (used instead of the browser confirm()) */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="sm-overlay" (click)="cancel.emit()">
      <div class="sm-dialog sm-narrow" role="alertdialog" aria-modal="true" (click)="$event.stopPropagation()">
        <div class="sm-head">
          <h5 [class.text-danger]="danger">{{ title }}</h5>
          <button type="button" class="btn-close" (click)="cancel.emit()" aria-label="ปิด"></button>
        </div>
        <p class="small mb-0" style="color: var(--t2)">{{ message }}</p>
        <div class="d-flex justify-content-end gap-2 mt-4">
          <button type="button" class="btn btn-outline-secondary btn-sm px-3" (click)="cancel.emit()">ยกเลิก</button>
          <button type="button" class="btn btn-sm px-4" [ngClass]="danger ? 'btn-danger' : 'btn-primary'" [disabled]="busy" (click)="confirm.emit()">{{ confirmLabel }}</button>
        </div>
      </div>
    </div>
  `,
})
export class ConfirmDialogComponent {
  @Input() title = 'ยืนยัน';
  @Input() message = '';
  @Input() confirmLabel = 'ยืนยัน';
  @Input() danger = true;
  @Input() busy = false;
  @Output() confirm = new EventEmitter<void>();
  @Output() cancel = new EventEmitter<void>();

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.cancel.emit();
  }
}
