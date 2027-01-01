# Maratón Marvel

Catálogo de películas y series de Marvel con casillas de "visto", fases, universos y cronología.
Proyecto de aprendizaje: frontend → base de datos → API → usuarios.

## Estructura
- `index.html` – estructura de la página (5 vistas)
- `css/styles.css` – aspecto, con modo claro y oscuro
- `js/app.js` – lógica (filtros, vistas, vistos, tema)
- `data/titulos.json` – títulos (incluye `fase`, `universo` y `poster`)
- `data/grupos.json` – grupos de colores y sus explicaciones

## Cómo verla en tu computador
Abre la carpeta en VS Code, clic derecho en `index.html` → **Open with Live Server**.

## Pósters
El campo `poster` de cada título está vacío (`null`): la página muestra un bloque con el color del grupo.
En la etapa 3, la API traerá los pósters de TMDB.

## Etapas
1. Frontend estático (esta)
2. Base de datos PostgreSQL en Supabase
3. API en Node.js
4. Usuarios y seguridad
5. (Opcional) Grafo en Neo4j
