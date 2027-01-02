# Maratón Marvel

Catálogo de películas y series de Marvel con casillas de "visto", fases, universos y cronología.
Proyecto de aprendizaje: frontend → base de datos → API → usuarios.

## Estructura
- `index.html` – estructura de la página (5 vistas)
- `css/styles.css` – aspecto, con modo claro y oscuro
- `js/app.js` – lógica (filtros, vistas, vistos, tema)
- `data/titulos.json` – títulos (incluye `fase`, `universo` y `poster`)
- `scripts/traer-posters.js` – trae los pósters desde TMDB (se ejecuta en tu computador)
- `data/grupos.json` – grupos de colores y sus explicaciones

## Cómo verla en tu computador
Abre la carpeta en VS Code, clic derecho en `index.html` → **Open with Live Server**.

## Pósters
Se traen una sola vez con `node scripts/traer-posters.js`, que lee la clave de un archivo `.env` (no se sube a GitHub; ver `.env.example`).
El script guarda la ruta de cada póster en `data/titulos.json`. Si un título no tiene póster, la página muestra un bloque con el color del grupo.
Imágenes y datos: TMDB.

## Etapas
1. Frontend estático (esta)
2. Base de datos PostgreSQL en Supabase
3. API en Node.js
4. Usuarios y seguridad
5. (Opcional) Grafo en Neo4j
