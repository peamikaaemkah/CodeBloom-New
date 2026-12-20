import { Component, ElementRef, HostListener, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './admin-layout.component.html',
  styleUrl: './admin-layout.component.css',
})
export class AdminLayoutComponent {
  auth = inject(AuthService);
  private host = inject(ElementRef);
  dropdownOpen = signal(false);

  displayName(): string {
    const u = this.auth.currentUser();
    return u?.fullName || u?.name || u?.username || 'ผู้ดูแลระบบ';
  }

  initial(): string {
    return this.displayName().trim().charAt(0).toUpperCase() || 'A';
  }

  /** Close the user menu on a click outside it or on Escape. */
  @HostListener('document:click', ['$event'])
  onDocClick(e: Event): void {
    if (!this.dropdownOpen()) return;
    const menu = (this.host.nativeElement as HTMLElement).querySelector('.ad-usermenu');
    if (menu && !menu.contains(e.target as Node)) this.dropdownOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEsc(): void {
    this.dropdownOpen.set(false);
  }
}
