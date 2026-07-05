import { Component } from '@angular/core'
import { CommonModule } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { HttpClient } from '@angular/common/http'
import { Router } from '@angular/router'

import { MatButtonModule } from '@angular/material/button'
import { MatInputModule } from '@angular/material/input'
import { MatCardModule } from '@angular/material/card'
import { MatIconModule } from '@angular/material/icon'
import { MatFormFieldModule } from '@angular/material/form-field'

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatInputModule,
    MatCardModule,
    MatIconModule,          
    MatFormFieldModule      
  ],
  templateUrl: './login.html',
  styleUrls: ['./login.css']
})
export class Login {

  usuario = ''
  contrasena = ''
  error = ''

  constructor(
    private http: HttpClient,
    private router: Router
  ) {}

  login() {
  this.http.post<any>('http://localhost:3000/login', {
    usuario: this.usuario,
    contrasena: this.contrasena
  }).subscribe({
    next: (res) => {
      localStorage.setItem('rol', res.rol);
      localStorage.setItem('usuario', res.usuario);
      localStorage.setItem('nombre', res.nombre);
      this.router.navigate(['/inicio']);
    },
    error: (err) => {
      this.error = err.error?.message || 'Error de conexión';
    }
  });
}
}
