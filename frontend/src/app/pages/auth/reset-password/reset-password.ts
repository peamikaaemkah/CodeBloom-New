import { Component, OnInit, ViewEncapsulation, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { BackgroundBlobs } from '../../home/components/background-blobs/background-blobs';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  imports: [CommonModule, FormsModule, BackgroundBlobs],
  templateUrl: './reset-password.html',
  styleUrl: '../login/login.css'
})
export class ResetPassword implements OnInit {
  private authService = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  token = '';
  step = signal<'checking' | 'invalid' | 'form' | 'done'>('checking');
  password = '';
  confirmPassword = '';
  showPassword = false;
  loading = signal(false);
  error = signal('');
  invalidMessage = signal('ลิงก์ตั้งรหัสผ่านใหม่ไม่ถูกต้อง หมดอายุ หรือถูกใช้ไปแล้ว กรุณาขอลิงก์ใหม่อีกครั้ง');

  ngOnInit(): void {
    this.token = this.route.snapshot.queryParamMap.get('token') || '';
    if (!this.token) {
      this.step.set('invalid');
      return;
    }
    this.authService.verifyResetToken(this.token).subscribe({
      next: () => this.step.set('form'),
      error: (err) => {
        if (err.status === 0) this.invalidMessage.set('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่อีกครั้ง');
        else if (err.error?.error) this.invalidMessage.set(err.error.error);
        this.step.set('invalid');
      }
    });
  }

  submit(): void {
    if (this.password.length < 8) {
      this.error.set('รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร');
      return;
    }
    if (this.password !== this.confirmPassword) {
      this.error.set('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }
    this.error.set('');
    this.loading.set(true);
    this.authService.resetPassword(this.token, this.password, this.confirmPassword).subscribe({
      next: () => {
        this.loading.set(false);
        this.step.set('done');
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err.status === 0 ? 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่อีกครั้ง' : err.error?.error || 'ตั้งรหัสผ่านใหม่ไม่สำเร็จ';
        if (err.status === 400 && msg.startsWith('ลิงก์')) {
          this.invalidMessage.set(msg);
          this.step.set('invalid');
        } else {
          this.error.set(msg);
        }
      }
    });
  }

  goLogin(): void {
    this.router.navigate(['/home'], { queryParams: { auth: 'login' } });
  }

  requestNewLink(): void {
    this.router.navigate(['/home'], { queryParams: { auth: 'forgot' } });
  }
}
