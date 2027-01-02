/* ===========================================================
   traer-posters.js: script que se ejecuta UNA VEZ en tu computador (no en la página).
   Qué hace:
     1. Lee data/titulos.json
     2. Para cada título le pregunta a TMDB cuál es su póster
     3. Guarda solo la RUTA de la imagen (campo "poster") en el mismo JSON
   La clave de TMDB se lee de un archivo .env que Git NO sube (está en .gitignore).
   Uso:   node scripts/traer-posters.js          (solo los que no tienen póster)
          node scripts/traer-posters.js --todos  (vuelve a buscar todos)
   =========================================================== */

"use strict";
const fs = require("fs");
const path = require("path");

const RUTA_DATOS = path.join(__dirname, "..", "data", "titulos.json");
const RUTA_ENV = path.join(__dirname, "..", ".env");
const API = "https://api.themoviedb.org/3";
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

// Títulos que TMDB conoce con otro nombre (clave: nombre en tu lista, ya sin "Temporada N")
const ALIAS = {
  "Doctor Strange in the MoM": "Doctor Strange in the Multiverse of Madness",
  "Shang-Chi": "Shang-Chi and the Legend of the Ten Rings",
  "Ant-Man: Quantumania": "Ant-Man and the Wasp: Quantumania",
  "Thunderbolts*": "Thunderbolts",
};

// Quita " - Temporada 2" o " - T2" del título y devuelve el número de temporada
function limpiar(titulo) {
  let nombre = titulo;
  let temporada = null;
  const m = nombre.match(/ - Temporada (\d+)$/i) || nombre.match(/ - T(\d+)$/i);
  if (m) { temporada = Number(m[1]); nombre = nombre.slice(0, -m[0].length); }
  return { nombre, temporada };
}

const normalizar = (s) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
  .replace(/^marvel s /, "");   // "Marvel's Daredevil" y "Daredevil" cuentan como el mismo nombre

// Qué tipo buscar primero según el formato de tu lista
function tiposAProbar(formato) {
  if (formato.startsWith("Película")) return ["movie", "tv"];
  if (formato === "Especial") return ["movie", "tv"];
  return ["tv", "movie"];   // Serie, Serie animada, Cortos animados
}

// Lee el token del .env sin instalar nada (process.loadEnvFile existe en Node 20.12+)
function cargarToken() {
  if (fs.existsSync(RUTA_ENV)) process.loadEnvFile(RUTA_ENV);
  const token = process.env.TMDB_TOKEN;
  if (!token) {
    console.error("Falta TMDB_TOKEN. Crea un archivo .env en la raíz del proyecto con una línea:\n  TMDB_TOKEN=tu-token-aqui");
    process.exit(1);
  }
  return token;
}

// Llama a TMDB. La clave va en una cabecera (no en la URL, para que no quede en ningún registro)
async function pedir(ruta, token) {
  for (let intento = 0; intento < 2; intento++) {
    const r = await fetch(API + ruta, { headers: { Authorization: `Bearer ${token}`, accept: "application/json" } });
    if (r.status === 401) throw new Error("TMDB rechazó la clave (401). Revisa que pegaste el 'API Read Access Token'.");
    if (r.status === 429) { await pausa(2000); continue; }   // demasiadas peticiones: esperar y reintentar
    if (!r.ok) throw new Error(`TMDB respondió ${r.status} en ${ruta}`);
    return r.json();
  }
  throw new Error("TMDB sigue limitando las peticiones; intenta de nuevo en unos minutos.");
}

// Busca un título. Devuelve { ruta, nombre, anio, tipo, aproximado } o null
async function buscar(t, token) {
  const { nombre: limpio, temporada } = limpiar(t.titulo);
  const nombre = ALIAS[limpio] ?? limpio;
  const objetivo = normalizar(nombre);

  for (const tipo of tiposAProbar(t.formato)) {
    const datos = await pedir(`/search/${tipo}?query=${encodeURIComponent(nombre)}&language=es-ES&include_adult=false`, token);
    const resultados = datos.results ?? [];
    const nombreDe = (x) => [x.title, x.original_title, x.name, x.original_name].filter(Boolean).map(normalizar);
    const anioDe = (x) => Number((x.release_date || x.first_air_date || "0").slice(0, 4));
    const cercano = (x) => Math.abs(anioDe(x) - t.anio) <= 1;

    // Las series con temporada pueden haber empezado años antes: ahí no exigimos el año
    const exigirAnio = !(tipo === "tv" && temporada);
    const iguales = resultados.filter((x) => nombreDe(x).includes(objetivo));
    let elegido = iguales.find((x) => !exigirAnio || cercano(x));
    let aproximado = false;
    if (!elegido) {                               // sin coincidencia exacta: primero con año cercano
      elegido = resultados.find((x) => cercano(x) && x.poster_path);
      aproximado = Boolean(elegido);
    }
    if (!elegido) continue;

    let ruta = elegido.poster_path;
    if (tipo === "tv" && temporada) {             // póster de la temporada, si existe
      try {
        const s = await pedir(`/tv/${elegido.id}/season/${temporada}?language=es-ES`, token);
        ruta = s.poster_path || ruta;
      } catch { /* si falla, usamos el póster de la serie */ }
    }
    if (!ruta) continue;
    return { ruta, nombre: elegido.title || elegido.name, anio: anioDe(elegido), tipo, aproximado };
  }
  return null;
}

async function main({ todos = process.argv.includes("--todos"), esperar = 150 } = {}) {
  const token = cargarToken();
  const titulos = JSON.parse(fs.readFileSync(RUTA_DATOS, "utf-8"));
  let nuevos = 0, sinResultado = [], aprox = [];

  for (const t of titulos) {
    if (t.poster && !todos) continue;
    const r = await buscar(t, token);
    await pausa(esperar);                          // pausa cortés entre peticiones
    if (!r) { console.log(`⚠  ${t.titulo} (${t.anio}) → sin resultado`); sinResultado.push(t.titulo); continue; }
    t.poster = r.ruta;
    nuevos++;
    if (r.aproximado) aprox.push(t.titulo);
    console.log(`${r.aproximado ? "?" : "✓"}  ${t.titulo} (${t.anio}) → "${r.nombre}" (${r.anio}) [${r.tipo}]`);
  }

  fs.writeFileSync(RUTA_DATOS, JSON.stringify(titulos, null, 1) + "\n", "utf-8");
  console.log(`\nListo: ${nuevos} pósters nuevos. Sin resultado: ${sinResultado.length}. Coincidencias aproximadas (?): ${aprox.length}.`);
  if (sinResultado.length) console.log("Sin resultado:", sinResultado.join(" | "));
  if (aprox.length) console.log("Revisar (?):", aprox.join(" | "));
}

module.exports = { main, limpiar, buscar };
if (require.main === module) main().catch((e) => { console.error("Error:", e.message); process.exit(1); });
