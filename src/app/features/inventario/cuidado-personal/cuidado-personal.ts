import { Component, ViewChild, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { CuidadoPersonalService, CuidadoItem } from '../../../core/services/cuidado-personal.service';

@Component({
  selector: 'app-cuidado-personal',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, MatCardModule, MatIconModule, MatFormFieldModule,
    MatInputModule, MatButtonModule, MatTableModule, MatPaginatorModule, MatSortModule, MatSnackBarModule
  ],
  templateUrl: './cuidado-personal.html',
  styleUrls: ['../inventario.css'],
})
export class CuidadoPersonal implements AfterViewInit {

  form!: FormGroup;
  displayedColumns = ['codigo', 'nombre', 'marca', 'stock', 'precio_venta', 'acciones'];
  dataSource = new MatTableDataSource<CuidadoItem>();
  Items: CuidadoItem[] = [];
  filtroTexto = "";
  modoEdicion = false;
  codigoEditar: string | null = null;

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  constructor(
    private service: CuidadoPersonalService,
    private fb: FormBuilder,
    private snackBar: MatSnackBar
  ) {
    this.form = this.fb.group({
      codigo: ['', Validators.required],
      nombre: ['', Validators.required],
      categoria: ['', Validators.required],
      marca: [''],
      stock: [0, [Validators.required, Validators.min(0)]],
      unidad_medida: ['', Validators.required],
      precio_compra: [0, [Validators.required, Validators.min(0)]],
      precio_venta: [0, [Validators.required, Validators.min(0)]]
    });
  }

  ngAfterViewInit() {
    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;
    this.cargarDatos();
    this.generarCodigo();
  }

  cargarDatos() {
    this.service.obtenerTodos().subscribe({
      next: ({ data }) => {
        this.Items = data || [];
        this.dataSource.data = this.Items;
      }
    });
  }

  aplicarFiltro(event: Event) {
    const valor = (event.target as HTMLInputElement).value;
    this.filtroTexto = valor.toLowerCase();
    this.dataSource.data = this.Items.filter(c =>
      c.codigo.toLowerCase().includes(this.filtroTexto) ||
      c.nombre.toLowerCase().includes(this.filtroTexto)
    );
  }

  generarCodigo() {
    this.service.generarCodigo().subscribe({
      next: ({ data }) => {
        let codigo = '30.001'; // Prefijo 30 para aseo y cuidado personal
        if (data && data.length > 0) {
          const ultimo = data[0].codigo;
          const numero = parseInt(ultimo.split('.')[1]) + 1;
          codigo = `30.${numero.toString().padStart(3, '0')}`;
        }
        this.form.patchValue({ codigo });
      }
    });
  }

  guardar() {
    const data = this.form.value;
    if (this.modoEdicion) {
      this.service.actualizar(this.codigoEditar!, data).subscribe({
        next: () => {
          this.snackBar.open("✏️ Producto actualizado", "Cerrar", { duration: 3000 });
          this.reiniciar();
        }
      });
    } else {
      this.service.crear(data).subscribe({
        next: () => {
          this.snackBar.open("✅ Producto guardado", "Cerrar", { duration: 3000 });
          this.reiniciar();
        }
      });
    }
  }

  editar(item: CuidadoItem) {
    this.modoEdicion = true;
    this.codigoEditar = item.codigo;
    this.form.patchValue(item);
  }

  eliminar(id: number) {
    if (confirm('¿Eliminar este artículo?')) {
      this.service.eliminar(id).subscribe(() => {
        this.cargarDatos();
      });
    }
  }

  nuevoRegistro() { this.reiniciar(); }
  private reiniciar() {
    this.form.reset({ stock: 0, precio_compra: 0, precio_venta: 0 });
    this.modoEdicion = false;
    this.codigoEditar = null;
    this.generarCodigo();
    this.cargarDatos();
  }
}