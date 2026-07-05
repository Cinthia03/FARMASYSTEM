require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const { Pool } = require("pg");   

// ================================================
//           CONFIGURACIÓN APP
// ================================================
const app = express();
const PORT = 3000;


// ================================================
//           MIDDLEWARE 
// ================================================
app.use(express.json());

app.use(cors({
  origin: 'http://localhost:4200', 
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type'],
  credentials: true
}));


// ================================================
//           CONEXIÓN 
// ================================================
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false
  }
});
pool.connect()
  .then(() => console.log("✅ Conectado a Supabase"))
  .catch(err => console.error("❌ Error conexión:", err));


// ================================================
//           LOGIN - USUARIOS
// ================================================
app.post('/login', async (req, res) => {
  console.log('BODY:', req.body);

  try {
    const { usuario, contrasena } = req.body;

    if (!usuario || !contrasena) {
      return res.status(400).json({ message: 'Faltan usuario o contraseña' });
    }

    const result = await pool.query(
      'SELECT usuario, nombre, rol, contrasena FROM usuarios WHERE usuario = $1',
      [usuario]
    );

    console.log('ROWS:', result.rows);

    if (result.rows.length === 0) {
      return res.status(401).json({ message: 'Usuario no encontrado' });
    }

    const user = result.rows[0];

    const ok = await bcrypt.compare(contrasena, user.contrasena);
    if (!ok) {
      return res.status(401).json({ message: 'Contraseña incorrecta' });
    }

    return res.json({
      usuario: user.usuario,
      nombre: user.nombre,
      rol: user.rol
    });
  } catch (err) {
    console.error('ERROR LOGIN:', err);
    return res.status(500).json({ message: err.message });
  }
});


// ============================================================
//               INVENTARIO GENERAL (DASHBOARD Y KPIs)
// ============================================================

// TOTAL MEDICAMENTOS
app.get('/total-medicamentos', async (req, res) => {
  try {
    const result = await pool.query('SELECT COUNT(*) FROM medicamentos WHERE activo = true');
    res.json({ total: parseInt(result.rows[0].count) });
  } catch (error) {
    res.status(500).json({ message: 'Error obteniendo medicamentos' });
  }
});

// TOTAL INSUMOS
app.get('/total-insumos', async (req, res) => {
  try {
    const result = await pool.query('SELECT COUNT(*) FROM insumos_medicos WHERE activo = true');
    res.json({ total: parseInt(result.rows[0].count) });
  } catch (error) {
    res.status(500).json({ message: 'Error obteniendo insumos' });
  }
});

// TOTAL CUIDADO PERSONAL
app.get('/total-cuidado-personal', async (req, res) => {
  try {
    const result = await pool.query('SELECT COUNT(*) FROM cuidado_personal WHERE activo = true');
    res.json({ total: parseInt(result.rows[0].count) });
  } catch (error) {
    res.status(500).json({ message: 'Error obteniendo cuidado personal' });
  }
});

// KPI MEDICAMENTOS
app.get('/medicamentos-kpi', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        COALESCE(SUM(stock * precio_venta), 0) AS "valorTotal",
        COUNT(CASE WHEN COALESCE(stock, 0) <= COALESCE(stock_minimo, 0) THEN 1 END) AS "stockBajo",
        COALESCE(
          ROUND(
            (COUNT(CASE WHEN COALESCE(stock, 0) > COALESCE(stock_minimo, 0) THEN 1 END) * 100.0) / NULLIF(COUNT(*), 0)::numeric,
            0
          ),
          0
        ) AS "stockDisponible"
      FROM medicamentos WHERE activo = true
    `);
    res.json({
      valorTotal: parseFloat(result.rows[0].valorTotal) || 0,
      stockBajo: parseInt(result.rows[0].stockBajo) || 0,
      stockDisponible: parseInt(result.rows[0].stockDisponible) || 0
    });
  } catch (error) {
    console.error('--- ERROR EN MEDICAMENTOS-KPI ---', error);
    res.status(500).json({ message: 'Error obteniendo KPI medicamentos' });
  }
});

// KPI INSUMOS MÉDICOS
app.get('/insumos-kpi', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        COUNT(*) AS total,
        COALESCE(ROUND(AVG(precio_venta)::numeric, 2), 0) AS "tarifaPromedio",
        COUNT(DISTINCT unidad_medida) AS categorias
      FROM insumos_medicos WHERE activo = true
    `);
    const total = parseInt(result.rows[0].total) || 0;
    res.json({
      tarifaPromedio: parseFloat(result.rows[0].tarifaPromedio) || 0,
      categorias: parseInt(result.rows[0].categorias) || 0,
      porcentajeActivo: total > 0 ? 100 : 0
    });
  } catch (error) {
    console.error('--- ERROR EN INSUMOS-KPI ---', error);
    res.status(500).json({ message: 'Error obteniendo KPI insumos' });
  }
});

// KPI CUIDADO PERSONAL
app.get('/cuidado-personal-kpi', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        COUNT(*) AS total,
        COALESCE(ROUND(AVG(precio_venta)::numeric, 2), 0) AS "tarifaPromedio",
        COUNT(CASE WHEN COALESCE(stock, 0) <= 0 THEN 1 END) AS sinStock,
        COALESCE(
          ROUND(
            (COUNT(CASE WHEN COALESCE(stock, 0) > 0 THEN 1 END) * 100.0) / NULLIF(COUNT(*), 0)::numeric,
            0
          ), 
          0
        ) AS disponibilidad
      FROM cuidado_personal WHERE activo = true
    `);
    res.json({
      tarifaPromedio: parseFloat(result.rows[0].tarifaPromedio) || 0,
      mantenimiento: parseInt(result.rows[0].sinStock) || 0, // mapeado como productos sin stock
      disponibilidad: parseInt(result.rows[0].disponibilidad) || 0
    });
  } catch (error) {
    console.error('--- ERROR EN CUIDADO-PERSONAL-KPI ---', error);
    res.status(500).json({ message: 'Error obteniendo KPI cuidado personal' });
  }
});

// ACTIVIDAD RECIENTE (KARDEX/MOVIMIENTOS REALES DE TU BASE DE DATOS)
app.get('/actividad-reciente', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        m.motivo AS nombre,
        UPPER(m.tipo_movimiento) || ' de ' || m.cantidad || ' uds.' AS accion,
        m.tabla_origen AS modulo,
        CASE 
          WHEN m.tabla_origen = 'medicamentos' THEN 'Medicamentos'
          WHEN m.tabla_origen = 'insumos_medicos' THEN 'Insumos Médicos'
          ELSE 'Cuidado Personal'
        END AS "moduloLabel",
        'Hace un momento' AS tiempo
      FROM movimientos_inventario m
      ORDER BY m.fecha DESC
      LIMIT 6
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('ERROR EN ACTIVIDAD RECIENTE:', error);
    res.status(500).json({ message: 'Error obteniendo actividad reciente' });
  }
});

// ALERTAS DE STOCK CRÍTICO AUTOMÁTICAS (Basadas en stock_minimo de cada tabla)
app.get('/alertas-stock', async (req, res) => {
  try {
    const medicamentos = await pool.query(`
      SELECT
        nombre_comercial AS nombre,
        'Medicamentos' AS modulo,
        stock,
        CASE WHEN stock = 0 THEN 'critico' ELSE 'bajo' END AS nivel,
        'medication' AS icono
      FROM medicamentos
      WHERE stock <= stock_minimo AND activo = true
    `);

    const insumos = await pool.query(`
      SELECT
        nombre AS nombre,
        'Insumos Médicos' AS modulo,
        stock,
        CASE WHEN stock = 0 THEN 'critico' ELSE 'bajo' END AS nivel,
        'healing' AS icono
      FROM insumos_medicos
      WHERE stock <= stock_minimo AND activo = true
    `);

    const cuidado = await pool.query(`
      SELECT
        nombre AS nombre,
        'Cuidado Personal' AS modulo,
        stock,
        CASE WHEN stock = 0 THEN 'critico' ELSE 'bajo' END AS nivel,
        'clean_hands' AS icono
      FROM cuidado_personal
      WHERE stock <= stock_minimo AND activo = true
    `);

    res.json([...medicamentos.rows, ...insumos.rows, ...cuidado.rows]);
  } catch (error) {
    console.error('ERROR EN ALERTAS:', error);
    res.status(500).json({ message: 'Error obteniendo alertas stock' });
  }
});


// ============================================================
//               1. CRUD - MEDICAMENTOS
// ============================================================
app.get('/medicamentos', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM medicamentos WHERE activo = true ORDER BY codigo');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/medicamentos/generar-codigo/:categoria', async (req, res) => {
  try {
    const result = await pool.query("SELECT COALESCE(MAX(CAST(SUBSTRING(codigo FROM '[0-9]+') AS INTEGER)), 0) AS ultimo FROM medicamentos");
    const siguienteNum = (parseInt(result.rows[0].ultimo) + 1);
    const codigo = `MED-${siguienteNum.toString().padStart(4, '0')}`;
    res.json({ codigo });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/medicamentos/:codigo', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM medicamentos WHERE codigo=$1 AND activo = true', [req.params.codigo]);
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/medicamentos', async (req, res) => {
  try {
    const { nombre_comercial, nombre_generico, laboratorio, categoria, presentacion, concentracion, unidad_medida, stock, stock_minimo, precio_compra, precio_venta, lote, fecha_vencimiento, requiere_receta, registro_sanitario, proveedor_id } = req.body;
    
    const countResult = await pool.query("SELECT COALESCE(MAX(CAST(SUBSTRING(codigo FROM '[0-9]+') AS INTEGER)), 0) AS ultimo FROM medicamentos");
    const codigo = `MED-${(parseInt(countResult.rows[0].ultimo) + 1).toString().padStart(4, '0')}`;

    await pool.query(
      `INSERT INTO medicamentos 
      (codigo, nombre_comercial, nombre_generico, laboratorio, categoria, presentacion, concentracion, unidad_medida, stock, stock_minimo, precio_compra, precio_venta, lote, fecha_vencimiento, requiere_receta, registro_sanitario, proveedor_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
      [codigo, nombre_comercial, nombre_generico, laboratorio, categoria, presentacion, concentracion, unidad_medida || 'unidad', stock || 0, stock_minimo || 10, precio_compra || 0, precio_venta || 0, lote, fecha_vencimiento, requiere_receta || false, registro_sanitario, proveedor_id]
    );
    res.json({ message: "Medicamento creado", codigo });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/medicamentos/:codigo', async (req, res) => {
  try {
    const { nombre_comercial, nombre_generico, laboratorio, categoria, presentacion, concentracion, unidad_medida, stock, stock_minimo, precio_compra, precio_venta, lote, fecha_vencimiento, requiere_receta, registro_sanitario, proveedor_id } = req.body;
    await pool.query(
      `UPDATE medicamentos
       SET nombre_comercial=$1, nombre_generico=$2, laboratorio=$3, categoria=$4, presentacion=$5, concentracion=$6, unidad_medida=$7, stock=$8, stock_minimo=$9, precio_compra=$10, precio_venta=$11, lote=$12, fecha_vencimiento=$13, requiere_receta=$14, registro_sanitario=$15, proveedor_id=$16
       WHERE codigo=$17`,
      [nombre_comercial, nombre_generico, laboratorio, categoria, presentacion, concentracion, unidad_medida, stock, stock_minimo, precio_compra, precio_venta, lote, fecha_vencimiento, requiere_receta, registro_sanitario, proveedor_id, req.params.codigo]
    );
    res.json({ message: "Medicamento actualizado" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/medicamentos/:id', async (req, res) => {
  try {
    // Borrado lógico para preservar integridad o físico según desees
    await pool.query('UPDATE medicamentos SET activo = false WHERE id=$1', [req.params.id]);
    res.json({ message: "Medicamento eliminado" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// ============================================================
//               2. CRUD - INSUMOS MÉDICOS
// ============================================================
app.get('/insumos', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM insumos_medicos WHERE activo = true ORDER BY codigo');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/insumos/generar-codigo', async (req, res) => {
  try {
    const result = await pool.query("SELECT COALESCE(MAX(CAST(SUBSTRING(codigo FROM '[0-9]+') AS INTEGER)), 0) AS ultimo FROM insumos_medicos");
    const codigo = `INS-${(parseInt(result.rows[0].ultimo) + 1).toString().padStart(4, '0')}`;
    res.json({ codigo });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/insumos', async (req, res) => {
  try {
    const { nombre, categoria, marca, unidad_medida, stock, stock_minimo, precio_compra, precio_venta, lote, fecha_vencimiento, proveedor_id } = req.body;
    
    const countResult = await pool.query("SELECT COALESCE(MAX(CAST(SUBSTRING(codigo FROM '[0-9]+') AS INTEGER)), 0) AS ultimo FROM insumos_medicos");
    const codigo = `INS-${(parseInt(countResult.rows[0].ultimo) + 1).toString().padStart(4, '0')}`;

    await pool.query(
      `INSERT INTO insumos_medicos 
      (codigo, nombre, categoria, marca, unidad_medida, stock, stock_minimo, precio_compra, precio_venta, lote, fecha_vencimiento, proveedor_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [codigo, nombre, categoria, marca, unidad_medida || 'unidad', stock || 0, stock_minimo || 10, precio_compra || 0, precio_venta || 0, lote, fecha_vencimiento, proveedor_id]
    );
    res.json({ message: "Insumo médico creado", codigo });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/insumos/:codigo', async (req, res) => {
  try {
    const { nombre, categoria, marca, unidad_medida, stock, stock_minimo, precio_compra, precio_venta, lote, fecha_vencimiento, proveedor_id } = req.body;
    await pool.query(
      `UPDATE insumos_medicos
       SET nombre=$1, categoria=$2, marca=$3, unidad_medida=$4, stock=$5, stock_minimo=$6, precio_compra=$7, precio_venta=$8, lote=$9, fecha_vencimiento=$10, proveedor_id=$11
       WHERE codigo=$12`,
      [nombre, categoria, marca, unidad_medida, stock, stock_minimo, precio_compra, precio_venta, lote, fecha_vencimiento, proveedor_id, req.params.codigo]
    );
    res.json({ message: "Insumo médico actualizado" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/insumos/:id', async (req, res) => {
  try {
    await pool.query('UPDATE insumos_medicos SET activo = false WHERE id=$1', [req.params.id]);
    res.json({ message: "Insumo eliminado" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// ============================================================
//               3. CRUD - CUIDADO PERSONAL
// ============================================================
app.get('/cuidado-personal', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM cuidado_personal WHERE activo = true ORDER BY codigo');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/cuidado-personal/generar-codigo', async (req, res) => {
  try {
    const result = await pool.query("SELECT COALESCE(MAX(CAST(SUBSTRING(codigo FROM '[0-9]+') AS INTEGER)), 0) AS ultimo FROM cuidado_personal");
    const codigo = `CP-${(parseInt(result.rows[0].ultimo) + 1).toString().padStart(4, '0')}`;
    res.json({ codigo });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/cuidado-personal', async (req, res) => {
  try {
    const { nombre, marca, categoria, unidad_medida, stock, stock_minimo, precio_compra, precio_venta, lote, fecha_vencimiento, proveedor_id } = req.body;
    
    const countResult = await pool.query("SELECT COALESCE(MAX(CAST(SUBSTRING(codigo FROM '[0-9]+') AS INTEGER)), 0) AS ultimo FROM cuidado_personal");
    const codigo = `CP-${(parseInt(countResult.rows[0].ultimo) + 1).toString().padStart(4, '0')}`;

    await pool.query(
      `INSERT INTO cuidado_personal 
      (codigo, nombre, marca, categoria, unidad_medida, stock, stock_minimo, precio_compra, precio_venta, lote, fecha_vencimiento, proveedor_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [codigo, nombre, marca, categoria, unidad_medida || 'unidad', stock || 0, stock_minimo || 10, precio_compra || 0, precio_venta || 0, lote, fecha_vencimiento, proveedor_id]
    );
    res.json({ message: "Producto de cuidado personal creado", codigo });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/cuidado-personal/:codigo', async (req, res) => {
  try {
    const { nombre, marca, categoria, unidad_medida, stock, stock_minimo, precio_compra, precio_venta, lote, fecha_vencimiento, proveedor_id } = req.body;
    await pool.query(
      `UPDATE cuidado_personal
       SET nombre=$1, marca=$2, categoria=$3, unidad_medida=$4, stock=$5, stock_minimo=$6, precio_compra=$7, precio_venta=$8, lote=$9, fecha_vencimiento=$10, proveedor_id=$11
       WHERE codigo=$12`,
      [nombre, marca, categoria, unidad_medida, stock, stock_minimo, precio_compra, precio_venta, lote, fecha_vencimiento, proveedor_id, req.params.codigo]
    );
    res.json({ message: "Producto de cuidado personal actualizado" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/cuidado-personal/:id', async (req, res) => {
  try {
    await pool.query('UPDATE cuidado_personal SET activo = false WHERE id=$1', [req.params.id]);
    res.json({ message: "Registro eliminado de cuidado personal" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});





// ================================================
//           MANEJO DE ERRORES GLOBAL
// ================================================
app.use((err, req, res, next) => {
  console.error('Error global:', err);
  res.status(500).json({ message: 'Error interno del servidor' });
});

// ================================================
//           INICIAR SERVIDOR
// ================================================
app.listen(PORT, () => {
  console.log(`🚀 Servidor corriendo en http://localhost:${PORT}`);
  console.log(`📁 Login: http://localhost:${PORT}/Login/Login.html`);
});
