import { Component, OnInit, ViewChild, ViewEncapsulation, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BackgroundBlobs } from './components/background-blobs/background-blobs';
import { Navbar } from './components/navbar/navbar';
import { Hero } from './components/hero/hero';
import { Login } from '../auth/login/login';
import { Register } from '../auth/register/register';
import { ForgotPassword } from '../auth/forgot-password/forgot-password';
import { ActivatedRoute } from '@angular/router';

declare var AOS: any;

@Component({
  selector: 'app-home',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  imports: [
    CommonModule,
    BackgroundBlobs,
    Navbar,
    Hero,
    Login,
    Register,
    ForgotPassword,
  ],
  templateUrl: './home.html',
  styleUrl: './home.css'
})
export class Home implements OnInit {
  @ViewChild(Navbar) navbar!: Navbar;
  @ViewChild(Hero) hero!: Hero;

  private route = inject(ActivatedRoute);

  authMode: 'login' | 'register' | 'forgot' | null = null;
  loginAlertVisible = false;
  private alertTimer: any;

  ngOnInit(): void {
    if (typeof AOS !== 'undefined') {
      AOS.init({
        duration: 800,
        easing: 'ease-out-cubic',
        once: true,
        offset: 50
      });
    }
    // /home?auth=login (or register / forgot) opens that dialog, e.g. after resetting a password
    const auth = this.route.snapshot.queryParamMap.get('auth');
    if (auth === 'login' || auth === 'register' || auth === 'forgot') {
      this.openAuth(auth);
    }
  }

  scrollToSection(id: string): void {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }

  openAuth(mode: 'login' | 'register' | 'forgot'): void {
    this.authMode = mode;
    document.body.style.overflow = 'hidden';
  }

  closeAuth(): void {
    this.authMode = null;
    document.body.style.overflow = '';
    setTimeout(() => {
      if (this.navbar) this.navbar.loadUser();
      if (this.hero) {
        this.hero.isLoggedIn = !!(
          localStorage.getItem('user') || sessionStorage.getItem('user')
        );
      }
    }, 50);
  }

  onBackdropClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('auth-modal-overlay')) {
      this.closeAuth();
    }
  }

  onNeedLogin(): void {
    this.showLoginAlert();
    setTimeout(() => this.openAuth('login'), 1200);
  }

  onLoggedOut(): void {
    if (this.hero) this.hero.isLoggedIn = false;
  }

  showLoginAlert(): void {
    this.loginAlertVisible = true;
    clearTimeout(this.alertTimer);
    this.alertTimer = setTimeout(() => {
      this.loginAlertVisible = false;
    }, 3500);
  }
}
