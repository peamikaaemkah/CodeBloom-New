import { Component, EventEmitter, OnDestroy, Output, ViewEncapsulation, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_SECONDS = 60;

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  imports: [CommonModule, FormsModule],
  templateUrl: './forgot-password.html',
  styleUrl: '../login/login.css'
})
export class ForgotPassword implements OnDestroy {
  @Output() close = new EventEmitter<void>();
  @Output() backToLogin = new EventEmitter<void>();

  private authService = inject(AuthService);

  email = '';
  step = signal<'form' | 'sent'>('form');
  loading = signal(false);
  error = signal('');
  message = signal('');
  minutes = signal(30);
  resendIn = signal(0);
  private timer: any;

  submit(): void {
    const email = this.email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(email)) {
      this.error.set('กรุณากรอกอีเมลให้ถูกต้อง');
      return;
    }
    this.error.set('');
    this.loading.set(true);
    this.authService.forgotPassword(email).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.message.set(res?.message || '');
        this.minutes.set(res?.expires_in_minutes || 30);
        this.step.set('sent');
        this.startCountdown();
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err.status === 0
          ? 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่อีกครั้ง'
          : err.error?.error || 'ส่งคำขอไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      }
    });
  }

  private startCountdown(): void {
    this.resendIn.set(RESEND_SECONDS);
    clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.resendIn.update((n) => n - 1);
      if (this.resendIn() <= 0) clearInterval(this.timer);
    }, 1000);
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
  }
}
