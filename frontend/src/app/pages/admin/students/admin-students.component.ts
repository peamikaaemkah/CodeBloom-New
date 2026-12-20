import { Component, HostListener, Input, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PagerComponent } from '../shared/pager.component';
import { ApiService } from '../../../core/services/api.service';

type Modal = null | 'form' | 'delete' | 'detail';

/** Admin: learner accounts (list, search, add, edit, suspend, new password, soft delete, restore, results). */
@Component({
  selector: 'app-admin-students',
  standalone: true,
  imports: [CommonModule, FormsModule, PagerComponent],
  templateUrl: './admin-students.component.html',
})
export class AdminStudentsComponent implements OnInit {
  private api = inject(ApiService);
  /** Overview page: no add button and no manage column. */
  @Input() compact = false;
  lessonFilters = [
    { id: 'ALL', label: 'ทั้งหมด' },
    { id: 'LEARNING', label: 'กำลังเรียน' },
    { id: 'PASSED', label: 'ผ่านแล้ว' },
    { id: 'LOCKED', label: 'ล็อก' },
  ];
  lessonFilter = signal('ALL');

  students = signal<any[]>([]);

  page = signal(1);
  readonly pageSize = 5;
  paged(list: any[]): any[] {
    const pages = Math.max(1, Math.ceil(list.length / this.pageSize));
    const p = Math.min(this.page(), pages);
    return list.slice((p - 1) * this.pageSize, p * this.pageSize);
  }
  counts = signal<any>({ active: 0, suspended: 0, deleted: 0, current: 0 });
  loading = signal(false);
  message = signal('');
  listError = signal('');

  search = '';
  status = 'current';

  modal = signal<Modal>(null);
  target = signal<any>(null);
  f: any = {};
  formError = signal('');
  saving = signal(false);
  confirmText = '';
  detail = signal<any>(null);
  detailError = signal('');

  readonly statusTabs = [
    { id: 'current', label: 'ทั้งหมด', count: 'current' },
    { id: 'active', label: 'ใช้งาน', count: 'active' },
    { id: 'suspended', label: 'ระงับ', count: 'suspended' },
    { id: 'deleted', label: 'ถูกลบ', count: 'deleted' },
  ];

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.getAdminStudents({ search: this.search.trim() || undefined, status: this.status }).subscribe({
      next: (res) => {
        this.students.set(res.students || []);
        this.counts.set(res.counts || this.counts());
        this.listError.set('');
        this.loading.set(false);
      },
      error: (err) => {
        this.listError.set(err.error?.error || 'โหลดรายชื่อผู้เรียนไม่สำเร็จ');
        this.loading.set(false);
      },
    });
  }

  setStatus(s: string): void {
    this.status = s;
    this.page.set(1);
    this.load();
  }

  initial(name: string): string {
    return (name || '?').trim().charAt(0).toUpperCase();
  }

  statusLabel(s: string): string {
    return s === 'ACTIVE' ? 'ใช้งาน' : s === 'SUSPENDED' ? 'ระงับ' : 'ถูกลบ';
  }
  statusPill(s: string): string {
    return s === 'ACTIVE' ? 'pill-green' : s === 'SUSPENDED' ? 'pill-amber' : 'pill-red';
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.modal()) this.close();
  }

  close(): void {
    this.modal.set(null);
    this.target.set(null);
  }

  /* ---------- add / edit ---------- */
  openAdd(): void {
    this.target.set(null);
    this.f = { firstName: '', lastName: '', username: '', email: '', isActive: true, password: '', confirm: '' };
    this.formError.set('');
    this.modal.set('form');
  }

  openEdit(s: any): void {
    this.target.set(s);
    this.f = {
      firstName: s.first_name,
      lastName: s.last_name,
      username: s.username,
      email: s.has_real_email ? s.email : '',
      isActive: s.is_active,
      password: '',
      confirm: '',
    };
    this.formError.set('');
    this.modal.set('form');
  }

  private validate(isNew: boolean): string {
    const f = this.f;
    if (!f.firstName.trim()) return 'กรุณากรอกชื่อ';
    if (isNew && !/^[a-z0-9._-]{3,100}$/.test(f.username.trim().toLowerCase()))
      return 'ชื่อผู้ใช้ต้องยาว 3 ตัวอักษรขึ้นไป ใช้ได้เฉพาะ a-z, 0-9, จุด, ขีดล่าง หรือขีดกลาง';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return 'กรุณากรอกอีเมลให้ถูกต้อง';
    if (isNew || f.password) {
      if (f.password.length < 8) return 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร';
      if (f.password !== f.confirm) return 'ยืนยันรหัสผ่านไม่ตรงกัน';
    }
    return '';
  }

  save(): void {
    const editing = this.target();
    const msg = this.validate(!editing);
    if (msg) {
      this.formError.set(msg);
      return;
    }
    const f = this.f;
    const base = { firstName: f.firstName.trim(), lastName: f.lastName.trim(), email: f.email.trim() };
    const req$ = editing
      ? this.api.updateAdminStudent(editing.id, { ...base, isActive: !!f.isActive, ...(f.password ? { newPassword: f.password } : {}) })
      : this.api.createAdminStudent({ ...base, username: f.username.trim().toLowerCase(), password: f.password });
    this.saving.set(true);
    this.formError.set('');
    req$.subscribe({
      next: (res) => {
        this.saving.set(false);
        this.message.set(res.message || 'บันทึกเรียบร้อยแล้ว');
        this.close();
        this.load();
      },
      error: (err) => {
        this.saving.set(false);
        this.formError.set(err.error?.error || 'บันทึกไม่สำเร็จ');
      },
    });
  }

  /** Quick suspend / reactivate from the table row */
  toggleActive(s: any): void {
    this.api.updateAdminStudent(s.id, { isActive: !s.is_active }).subscribe({
      next: () => {
        this.message.set(s.is_active ? `ระงับบัญชี ${s.username} แล้ว` : `เปิดใช้งานบัญชี ${s.username} แล้ว`);
        this.load();
      },
      error: (err) => this.message.set(err.error?.error || 'เปลี่ยนสถานะไม่สำเร็จ'),
    });
  }

  /* ---------- delete / restore ---------- */
  openDelete(s: any): void {
    this.target.set(s);
    this.confirmText = '';
    this.formError.set('');
    this.modal.set('delete');
  }

  confirmMatches(): boolean {
    return this.confirmText.trim().toLowerCase() === (this.target()?.username || '');
  }

  doDelete(): void {
    const s = this.target();
    if (!s || !this.confirmMatches()) return;
    this.saving.set(true);
    this.api.deleteAdminStudent(s.id, this.confirmText.trim().toLowerCase()).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.message.set(res.message);
        this.close();
        this.load();
      },
      error: (err) => {
        this.saving.set(false);
        this.formError.set(err.error?.error || 'ลบไม่สำเร็จ');
      },
    });
  }

  restore(s: any): void {
    this.api.restoreAdminStudent(s.id).subscribe({
      next: (res) => {
        this.message.set(res.message);
        this.load();
      },
      error: (err) => this.message.set(err.error?.error || 'กู้คืนไม่สำเร็จ'),
    });
  }

  /* ---------- results ---------- */
  openDetail(s: any): void {
    this.target.set(s);
    this.detail.set(null);
    this.lessonFilter.set('ALL');
    this.detailError.set('');
    this.modal.set('detail');
    this.api.getAdminStudent(s.id).subscribe({
      next: (res) => this.detail.set(res),
      error: (err) => this.detailError.set(err.error?.error || 'โหลดผลการเรียนไม่สำเร็จ'),
    });
  }

  lessonCount(d: any, id: string): number {
    return id === 'ALL' ? d.lessons.length : d.lessons.filter((l: any) => l.status === id).length;
  }
  filteredLessons(d: any): any[] {
    const f = this.lessonFilter();
    return f === 'ALL' ? d.lessons : d.lessons.filter((l: any) => l.status === f);
  }
  chipClass(c: any): string {
    if (!c.total || c.percentage === null) return 'na';
    return c.percentage >= 80 ? 'ok' : 'bad';
  }
  lessonStatus(s: string): { label: string; pill: string } {
    if (s === 'PASSED') return { label: 'ผ่านแล้ว', pill: 'pill-green' };
    if (s === 'LEARNING') return { label: 'กำลังเรียน', pill: 'pill-blue' };
    return { label: 'ล็อก', pill: 'pill-line' };
  }

  pct(v: number | null | undefined): string {
    return v === null || v === undefined ? '–' : `${Math.round(v * 100) / 100}%`;
  }
}
