import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { from, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface Insumo {
  id?: number;
  codigo: string;
  nombre: string;
  categoria: string;
  marca?: string;
  stock: number;
  unidad_medida: string;
  precio_compra: number;
  precio_venta: number;
  created_at?: string;
}

@Injectable({
  providedIn: 'root'
})
export class InsumosService {
  private supabase: SupabaseClient;

  constructor() {
    this.supabase = createClient(environment.supabaseUrl, environment.supabaseKey);
  }

  obtenerTodos(): Observable<{ data: Insumo[] | null; error: any }> {
    const query = this.supabase
      .from('insumos_medicos')
      .select('*')
      .order('codigo', { ascending: true });
    return from(query);
  }

  generarCodigo(): Observable<{ data: { codigo: string }[] | null; error: any }> {
    const query = this.supabase
      .from('insumos_medicos')
      .select('codigo')
      .order('codigo', { ascending: false })
      .limit(1);
    return from(query);
  }

  crear(insumo: Insumo): Observable<any> {
    const query = this.supabase
      .from('insumos_medicos')
      .insert([insumo]);
    return from(query);
  }

  actualizar(codigo: string, insumo: Partial<Insumo>): Observable<any> {
    const query = this.supabase
      .from('insumos_medicos')
      .update(insumo)
      .eq('codigo', codigo);
    return from(query);
  }

  eliminar(id: number): Observable<any> {
    const query = this.supabase
      .from('insumos_medicos')
      .delete()
      .eq('id', id);
    return from(query);
  }
}