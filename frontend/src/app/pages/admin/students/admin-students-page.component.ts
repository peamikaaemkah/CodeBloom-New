import { Component } from '@angular/core';
import { AdminStudentsComponent } from './admin-students.component';

/** /admin/students: the learner-account manager as its own page */
@Component({
  selector: 'app-admin-students-page',
  standalone: true,
  imports: [AdminStudentsComponent],
  template: `<app-admin-students></app-admin-students>`,
})
export class AdminStudentsPageComponent {}
