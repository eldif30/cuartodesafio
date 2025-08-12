const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

// === Configuración de la conexión a PostgreSQL ===
const pool = new Pool({
  user: process.env.PGUSER || 'postgres',
  host: process.env.PGHOST || 'localhost',
  database: process.env.PGDATABASE || 'likeme',
  password: process.env.PGPASSWORD || '803803', 
  port: Number(process.env.PGPORT) || 5432,
});

// Utilidad para ejecutar consultas con manejo de errores centralizado
async function runQuery(text, params = []) {
  try {
    const result = await pool.query(text, params);
    return result;
  } catch (error) {
    console.error('🔴 Error en consulta SQL:', { text, params, error: error.message });
    throw error; // relanzamos para que la ruta responda 500
  }
}

// --- RUTAS ---

// Salud
app.get('/', (req, res) => res.send('Like Me API OK'));

// GET: listar todos los posts
app.get('/posts', async (req, res) => {
  try {
    const { rows } = await runQuery('SELECT id, titulo, img, descripcion, likes FROM posts ORDER BY id DESC;');
    res.status(200).json(rows);
  } catch (err) {
    console.error('🔴 ERROR AL OBTENER POSTS:', err);
    res.status(500).json({ error: 'Error al obtener los posts' });
  }
});

// POST: crear un nuevo post
app.post('/posts', async (req, res) => {
  const { titulo, img, descripcion } = req.body;

  if (!titulo || !img || !descripcion) {
    return res.status(400).json({ error: 'Faltan campos: titulo, img, descripcion' });
  }

  try {
    const { rows } = await runQuery(
      'INSERT INTO posts (titulo, img, descripcion, likes) VALUES ($1, $2, $3, 0) RETURNING *;',
      [titulo, img, descripcion]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error('🔴 ERROR AL GUARDAR POST:', err);
    res.status(500).json({ error: 'Error al guardar el post' });
  }
});

// PUT: actualizar (parcial/total) un post existente
app.put('/posts/:id', async (req, res) => {
  const { id } = req.params;
  const { titulo, img, descripcion } = req.body;

  // Debe venir al menos un campo
  if (titulo === undefined && img === undefined && descripcion === undefined) {
    return res.status(400).json({ error: 'Debe enviar al menos un campo para actualizar (titulo, img o descripcion).' });
  }

  try {
    // Construimos dinámicamente la sentencia UPDATE de forma segura
    const fields = [];
    const values = [];
    let idx = 1;

    if (titulo !== undefined) { fields.push(`titulo = $${idx++}`); values.push(titulo); }
    if (img !== undefined)    { fields.push(`img = $${idx++}`);    values.push(img); }
    if (descripcion !== undefined) { fields.push(`descripcion = $${idx++}`); values.push(descripcion); }

    values.push(id); // último parámetro es el id

    const { rowCount, rows } = await runQuery(
      `UPDATE posts SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *;`,
      values
    );

    if (rowCount === 0) return res.status(404).json({ error: 'Post no encontrado' });

    res.status(200).json(rows[0]);
  } catch (err) {
    console.error('🔴 ERROR AL ACTUALIZAR POST:', err);
    res.status(500).json({ error: 'Error al actualizar el post' });
  }
});

// DELETE: eliminar un post por ID
app.delete('/posts/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const { rowCount } = await runQuery('DELETE FROM posts WHERE id = $1;', [id]);
    if (rowCount === 0) {
      return res.status(404).json({ error: 'Post no encontrado' });
    }
    res.status(204).send(); // sin contenido
  } catch (err) {
    console.error('🔴 ERROR AL ELIMINAR POST:', err);
    res.status(500).json({ error: 'Error al eliminar el post' });
  }
});

// PUT: dar "like" a un post
app.put('/posts/like/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const { rows } = await runQuery(
      'UPDATE posts SET likes = COALESCE(likes, 0) + 1 WHERE id = $1 RETURNING *;',
      [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Post no encontrado' });

    res.status(200).json(rows[0]);
  } catch (err) {
    console.error('🔴 ERROR AL DAR LIKE:', err);
    res.status(500).json({ error: 'Error al dar like al post' });
  }
});

// --- INICIO DEL SERVIDOR ---
const PORT = Number(process.env.PORT) || 3001;
app.listen(PORT, () => {
  console.log(`✅ Servidor corriendo en http://localhost:${PORT}`);
});
