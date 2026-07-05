import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { from, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface CuidadoItem {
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
export class CuidadoPersonalService {
  private supabase: SupabaseClient;

  constructor() {
    this.supabase = createClient(environment.supabaseUrl, environment.supabaseKey);
  }

  obtenerTodos(): Observable<{ data: CuidadoItem[] | null; error: any }> {
    const query = this.supabase
      .from('cuidado_personal')
      .select('*')
      .order('codigo', { ascending: true });
    return from(query);
  }

  generarCodigo(): Observable<{ data: { codigo: string }[] | null; error: any }> {
    const query = this.supabase
      .from('cuidado_personal')
      .select('codigo')
      .order('codigo', { ascending: false })
      .limit(1);
    return from(query);
  }

  crear(item: CuidadoItem): Observable<any> {
    const query = this.supabase
      .from('cuidado_personal')
      .insert([item]);
    return from(query);
  }

  actualizar(codigo: string, item: Partial<CuidadoItem>): Observable<any> {
    const query = this.supabase
      .from('cuidado_personal')
      .update(item)
      .eq('codigo', codigo);
    return from(query);
  }

  eliminar(id: number): Observable<any> {
    const query = this.supabase
      .from('cuidado_personal')
      .delete()
      .eq('id', id);
    return from(query);
  }
}