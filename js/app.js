/* ===========================================================
   app.js = la LÓGICA de la página.
   Flujo general:
     1. Cargar los datos (titulos.json y grupos.json)
     2. Leer de localStorage qué títulos marcaste como vistos
     3. Dibujar la vista activa (Resumen, Fases, Multiverso, Cronología o Mundos)
     4. Cada vez que cambias un filtro o marcas algo, volver a dibujar
   =========================================================== */

"use strict"; // modo estricto: JavaScript avisa de errores comunes

// --- 1. ESTADO: variables que describen "cómo está la página ahora" ---
let titulos = [];                 // lista completa (titulos.json)
let grupos = [];                  // grupos, colores y explicaciones (grupos.json)
let vistos = new Set();           // ids de los títulos vistos (Set = lista sin repetidos)
let vista = "resumen";            // vista activa
const filtros = { texto: "", grupo: "", estado: "", clase: "", orden: "estreno", universo: "" };

// Claves bajo las que guardamos cosas en el navegador.
// Etapa 4: los vistos pasan a la base de datos de cada usuario.
const CLAVE_VISTOS = "maraton-marvel.vistos.v1";
const CLAVE_TEMA = "maraton-marvel.tema";
// Los pósters viven en los servidores de TMDB; en titulos.json solo guardamos la ruta final
// (por ejemplo "/abc123.jpg"). "w342" es el tamaño (342 px de ancho), suficiente para una tarjeta.
const BASE_POSTER = "https://image.tmdb.org/t/p/w342";
const VISTAS = ["resumen", "fases", "multiverso", "cronologia", "mundos"];

// Las fases de Marvel se agrupan en dos sagas
const SAGA = { 1: "Saga del Infinito", 2: "Saga del Infinito", 3: "Saga del Infinito",
               4: "Saga del Multiverso", 5: "Saga del Multiverso", 6: "Saga del Multiverso" };

// Íconos dibujados con SVG (en vez de caracteres de texto): se ven igual en cualquier
// computador. Son constantes nuestras, no datos de usuarios, así que innerHTML es seguro aquí.
const ICONOS = {
  luna: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" fill="currentColor"/>',
  sol: '<circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};

// --- 2. REFERENCIAS al HTML: buscamos cada elemento una sola vez por su id ---
const $ = (id) => document.getElementById(id);
const el = {
  tema: $("tema"), registros: $("cifra-registros"), vistos: $("cifra-vistos"), avance: $("cifra-avance"),
  barra: $("barra-general"), buscador: $("buscador"), grupo: $("filtro-grupo"), universo: $("filtro-universo"),
  limpiar: $("limpiar"), conteo: $("conteo"), tarjetas: $("tarjetas"), vacio: $("vacio"),
  fases: $("fases"), saltos: $("saltos-fases"), multiverso: $("multiverso"), linea: $("linea"), mundos: $("mundos"),
};

// --- 3. INICIO ---
iniciar();

async function iniciar() {
  prepararTema();
  try {
    // fetch pide un archivo; Promise.all espera a que lleguen los dos.
    // Nota: fetch NO funciona abriendo index.html con doble clic (file://);
    // necesita un servidor, por eso usamos Live Server o GitHub Pages.
    const [rT, rG] = await Promise.all([fetch("data/titulos.json"), fetch("data/grupos.json")]);
    if (!rT.ok || !rG.ok) throw new Error("No se encontraron los datos");
    titulos = await rT.json();
    grupos = await rG.json();
  } catch (error) {
    el.conteo.textContent = "No se pudieron cargar los datos. Abre la página con Live Server o GitHub Pages.";
    console.error(error);
    return;
  }
  vistos = leerVistos();
  llenarSelects();
  conectarEventos();
  vista = vistaDesdeHash();
  dibujar();
}

// --- 4. TEMA CLARO / OSCURO ---
// El <script> del <head> ya puso data-tema en <html>. Aquí solo manejamos el botón.
function temaActual() { return document.documentElement.dataset.tema; }
function prepararTema() {
  mostrarTextoTema();
  el.tema.addEventListener("click", () => {
    const nuevo = temaActual() === "oscuro" ? "claro" : "oscuro";
    document.documentElement.dataset.tema = nuevo;   // el CSS reacciona a este atributo
    try { localStorage.setItem(CLAVE_TEMA, nuevo); } catch { /* sin permiso: no se recuerda */ }
    mostrarTextoTema();
  });
}
function crearIcono(nombre) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");   // decorativo: el texto ya dice qué hace el botón
  svg.innerHTML = ICONOS[nombre];
  return svg;
}
function mostrarTextoTema() {
  const oscuro = temaActual() === "oscuro";
  // Si ya es oscuro, el botón ofrece volver al claro (sol), y al revés (luna)
  el.tema.replaceChildren(crearIcono(oscuro ? "sol" : "luna"), oscuro ? "Modo claro" : "Modo oscuro");
}

// --- 5. VISTOS (localStorage) ---
// localStorage guarda texto en el navegador, aunque cierres la pestaña.
// Un Set no se puede guardar directo: lo convertimos a lista y luego a texto JSON.
function leerVistos() {
  try {
    const texto = localStorage.getItem(CLAVE_VISTOS);
    return new Set(texto ? JSON.parse(texto) : []);
  } catch { return new Set(); }
}
function guardarVistos() {
  try { localStorage.setItem(CLAVE_VISTOS, JSON.stringify([...vistos])); }
  catch { console.warn("No se pudo guardar en este navegador"); }
}

// --- 6. UTILIDADES ---
// Quita tildes y mayúsculas para que buscar "kingpin" o "KÍNGPIN" dé lo mismo.
const normalizar = (s) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const estrenados = () => titulos.filter((t) => t.estrenado);
const infoGrupo = (nombre) => grupos.find((g) => g.nombre === nombre);
const rellenar = (n, largo = 2) => String(n).padStart(largo, "0");   // 5 → "05"

// "Clasificación" simple para el filtro: Películas, Series o Especiales
function claseDe(t) {
  if (t.formato.startsWith("Película")) return "Películas";
  if (t.formato.startsWith("Serie")) return "Series";
  return "Especiales";
}

function crear(etiqueta, clase, texto) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (texto !== undefined) nodo.textContent = texto; // textContent (no innerHTML) evita inyectar HTML
  return nodo;
}

// --- 7. EVENTOS ---
function llenarSelects() {
  for (const g of grupos) el.grupo.append(new Option(g.nombre, g.nombre));
  for (const u of universosOrdenados()) el.universo.append(new Option(u.nombre, u.nombre));
}

function conectarEventos() {
  // Pestañas
  document.querySelectorAll("[data-vista]").forEach((b) =>
    b.addEventListener("click", () => cambiarVista(b.dataset.vista)));
  window.addEventListener("hashchange", () => { vista = vistaDesdeHash(); dibujar(); });

  // Filtros ("input" = cada tecla; "change" = al elegir una opción)
  el.buscador.addEventListener("input", () => { filtros.texto = normalizar(el.buscador.value); dibujar(); });
  el.grupo.addEventListener("change", () => { filtros.grupo = el.grupo.value; dibujar(); });
  el.universo.addEventListener("change", () => { filtros.universo = el.universo.value; dibujar(); });
  // Los grupos de botones guardan su valor en data-orden / data-estado / data-clase
  for (const campo of ["orden", "estado", "clase"]) {
    document.querySelectorAll(`[data-${campo}]`).forEach((b) =>
      b.addEventListener("click", () => { filtros[campo] = b.dataset[campo]; dibujar(); }));
  }
  el.limpiar.addEventListener("click", limpiarFiltros);

  // Delegación de eventos: UN solo oyente en toda la página atiende todas las casillas,
  // en vez de poner uno en cada tarjeta (hay más de 100).
  document.addEventListener("change", (e) => {
    if (!e.target.matches("input[type=checkbox][data-id]")) return;
    const id = e.target.dataset.id;
    e.target.checked ? vistos.add(id) : vistos.delete(id);
    guardarVistos();
    dibujar();
  });
}

function limpiarFiltros() {
  Object.assign(filtros, { texto: "", grupo: "", estado: "", clase: "" });
  el.buscador.value = ""; el.grupo.value = "";
  dibujar();
}

// Las vistas se guardan en la URL (#resumen, #fases...): así el botón "atrás"
// funciona y puedes compartir un enlace directo a una vista.
function vistaDesdeHash() {
  const v = location.hash.replace("#", "");
  return VISTAS.includes(v) ? v : "resumen";
}
function cambiarVista(v) {
  if (location.hash === "#" + v) { vista = v; dibujar(); } // misma vista: solo redibuja
  else location.hash = v;                                  // cambia el hash → dispara "hashchange"
}

// --- 8. DIBUJAR ---
function dibujar() {
  dibujarCifras();
  // Muestra solo la vista activa y marca la pestaña seleccionada
  for (const v of VISTAS) {
    $("vista-" + v).hidden = v !== vista;
    $("tab-" + v).setAttribute("aria-selected", v === vista);
  }
  if (vista === "resumen") dibujarResumen();
  if (vista === "fases") dibujarFases();
  if (vista === "multiverso") dibujarMultiverso();
  if (vista === "cronologia") dibujarCronologia();
  if (vista === "mundos") dibujarMundos();
}

function dibujarCifras() {
  const total = estrenados();
  const n = total.filter((t) => vistos.has(t.id)).length;
  const pct = total.length ? Math.round((n / total.length) * 100) : 0;
  el.registros.textContent = titulos.length;
  el.vistos.textContent = `${n} de ${total.length}`;
  el.avance.textContent = pct + "%";
  el.barra.style.width = pct + "%";
}

// Convierte "Villano: X · Clave: Y" en texto con las etiquetas en negrita
function notasConNegrita(texto) {
  const p = crear("p", "notas");
  // split con paréntesis en la regex conserva las etiquetas en el resultado
  for (const trozo of texto.split(/(Villano:|Clave:)/)) {
    if (trozo === "Villano:" || trozo === "Clave:") p.append(crear("strong", "", trozo));
    else p.append(trozo);
  }
  return p;
}

// La TARJETA: se usa en todas las vistas. "etiquetaNumero" es el texto de la esquina (001, 01.03...)
function crearTarjeta(t, etiquetaNumero) {
  const g = infoGrupo(t.grupo);
  const tarjeta = crear("li", "tarjeta" + (vistos.has(t.id) ? " visto" : ""));
  tarjeta.style.setProperty("--c", g.color);   // pasamos los colores del grupo al CSS
  tarjeta.style.setProperty("--t", g.texto);

  // Cabecera: número y, si aún no se estrena, una etiqueta
  const cab = crear("div", "tarjeta-cabecera");
  cab.append(crear("span", "", etiquetaNumero));
  if (!t.estrenado) cab.append(crear("span", "etiqueta-proximo", "Próximamente"));

  // Póster: si el dato trae imagen la usamos; si no, un bloque de color con el título
  const poster = crear("div", "poster");
  const sinImagen = () => crear("span", "sin-imagen", t.titulo);
  if (t.poster) {
    const img = crear("img");
    img.src = BASE_POSTER + t.poster;
    img.alt = `Póster de ${t.titulo}`;
    img.loading = "lazy";                       // descarga la imagen solo cuando se acerca a la pantalla
    // Si la imagen no carga (sin internet, ruta rota), volvemos al bloque de color
    img.addEventListener("error", () => img.replaceWith(sinImagen()));
    poster.append(img);
  } else {
    poster.append(sinImagen());
  }

  const cuerpo = crear("div", "tarjeta-cuerpo");
  const etiquetas = crear("div", "etiquetas");
  const etqGrupo = crear("span", "grupo-etiqueta");
  etqGrupo.append(crear("i", "punto"), t.grupo);
  etiquetas.append(crear("span", "", t.anio), crear("span", "", t.formato), etqGrupo);
  cuerpo.append(crear("h3", "", t.titulo), etiquetas);
  if (t.notas) cuerpo.append(notasConNegrita(t.notas));

  // Botón "Marcar como visto" (un checkbox dentro de una etiqueta)
  const marca = crear("label", "marca-boton");
  const casilla = crear("input");
  casilla.type = "checkbox";
  casilla.dataset.id = t.id;
  casilla.checked = vistos.has(t.id);
  casilla.disabled = !t.estrenado;
  marca.append(casilla, crear("span", "", vistos.has(t.id) ? "✓ Visto" : "Marcar como visto"));
  cuerpo.append(marca);

  tarjeta.append(cab, poster, cuerpo);
  return tarjeta;
}

// ---------- Vista: RESUMEN ----------
// Devuelve TODOS los títulos en el orden elegido (sin filtrar)
function ordenados() {
  const lista = [...titulos];
  if (filtros.orden === "cronologia") {
    // Primero los que tienen orden en la línea de tiempo; el resto al final por año
    lista.sort((a, b) => (a.ordenCronologico ?? Infinity) - (b.ordenCronologico ?? Infinity) || a.anio - b.anio);
  } else {
    lista.sort((a, b) => a.anio - b.anio); // sort es estable: mismo año conserva su orden
  }
  return lista;
}

// Marca el botón activo de cada grupo de botones (orden, estado, clase)
function marcarBotones() {
  for (const campo of ["orden", "estado", "clase"]) {
    document.querySelectorAll(`[data-${campo}]`).forEach((b) =>
      b.setAttribute("aria-pressed", b.dataset[campo] === filtros[campo]));
  }
}

function dibujarResumen() {
  marcarBotones();
  const todos = ordenados();
  // El número se calcula ANTES de filtrar, para que "040" siempre sea el mismo título
  const numeroDe = new Map(todos.map((t, i) => [t.id, i + 1]));

  const lista = todos.filter((t) => {
    if (filtros.grupo && t.grupo !== filtros.grupo) return false;
    if (filtros.clase && claseDe(t) !== filtros.clase) return false;
    if (filtros.estado === "vistos" && !vistos.has(t.id)) return false;
    if (filtros.estado === "pendientes" && vistos.has(t.id)) return false;
    if (filtros.texto && !normalizar(`${t.titulo} ${t.notas} ${t.categoria}`).includes(filtros.texto)) return false;
    return true;
  });

  el.conteo.textContent = `Mostrando ${lista.length} de ${titulos.length} títulos`;
  el.vacio.hidden = lista.length > 0;
  el.tarjetas.replaceChildren(...lista.map((t) => crearTarjeta(t, rellenar(numeroDe.get(t.id), 3))));
}

// ---------- Vista: FASES ----------
function dibujarFases() {
  const conFase = titulos.filter((t) => t.fase).sort((a, b) => a.anio - b.anio);
  const bloques = [];
  el.saltos.replaceChildren();

  for (let f = 1; f <= 6; f++) {
    const items = conFase.filter((t) => t.fase === f);
    if (!items.length) continue;
    const vistosFase = items.filter((t) => t.estrenado && vistos.has(t.id)).length;
    const estrenadosFase = items.filter((t) => t.estrenado).length;
    const anios = items.map((t) => t.anio);
    const ventana = Math.min(...anios) === Math.max(...anios) ? `${anios[0]}` : `${Math.min(...anios)}–${Math.max(...anios)}`;

    // Botón de salto a la fase (scrollIntoView desplaza la página hasta ese elemento)
    const salto = crear("button", "boton-texto", `Fase ${f}`);
    salto.type = "button";
    salto.addEventListener("click", () => $("fase-" + f).scrollIntoView({ behavior: "smooth", block: "start" }));
    el.saltos.append(salto);

    const seccion = crear("section", "fase");
    seccion.id = "fase-" + f;

    const info = crear("div", "fase-info");
    const datos = crear("dl");
    for (const [clave, valor] of [["Estrenos", ventana], ["Títulos", items.length],
        ["Series", items.filter((t) => claseDe(t) === "Series").length], ["Vistos", `${vistosFase} de ${estrenadosFase}`]]) {
      const fila = crear("div");
      fila.append(crear("dt", "", clave), crear("dd", "", valor));
      datos.append(fila);
    }
    info.append(crear("p", "saga", SAGA[f]), crear("h3", "", `Fase ${f}`), datos);

    const grid = crear("ul", "tarjetas");
    grid.append(...items.map((t, i) => crearTarjeta(t, `${rellenar(f)}.${rellenar(i + 1)}`)));
    seccion.append(info, grid);
    bloques.push(seccion);
  }
  el.fases.replaceChildren(...bloques);
}

// ---------- Vista: MULTIVERSO ----------
// Agrupa los títulos por universo; el MCU va primero y luego los más grandes
function universosOrdenados() {
  const mapa = new Map();
  for (const t of titulos) {
    if (!mapa.has(t.universo)) mapa.set(t.universo, []);
    mapa.get(t.universo).push(t);
  }
  return [...mapa.entries()]
    .map(([nombre, items]) => ({ nombre, items }))
    .sort((a, b) => (b.nombre.startsWith("MCU") - a.nombre.startsWith("MCU")) ||
                    b.items.length - a.items.length || a.nombre.localeCompare(b.nombre));
}

function dibujarMultiverso() {
  const lista = universosOrdenados().filter((u) => !filtros.universo || u.nombre === filtros.universo);
  el.multiverso.replaceChildren(...lista.map((u) => {
    const seccion = crear("section", "seccion");
    const cab = crear("div", "seccion-cabecera");
    cab.append(crear("h3", "", u.nombre), crear("span", "", `${u.items.length} títulos`));
    const grid = crear("ul", "tarjetas");
    const items = [...u.items].sort((a, b) => a.anio - b.anio);
    grid.append(...items.map((t, i) => crearTarjeta(t, `VAR-${rellenar(i + 1)}`)));
    seccion.append(cab, grid);
    return seccion;
  }));
}

// ---------- Vista: CRONOLOGÍA ----------
function dibujarCronologia() {
  // Solo los títulos con orden cronológico, de menor a mayor
  const enLinea = titulos.filter((t) => t.ordenCronologico).sort((a, b) => a.ordenCronologico - b.ordenCronologico);

  // Agrupamos títulos consecutivos con el mismo "año en la historia"
  const bloques = [];
  for (const t of enLinea) {
    const ultimo = bloques[bloques.length - 1];
    if (ultimo && ultimo.anio === t.anioHistoria) ultimo.items.push(t);
    else bloques.push({ anio: t.anioHistoria, items: [t] });
  }

  el.linea.replaceChildren(...bloques.map((b) => {
    const seccion = crear("section", "bloque");
    seccion.append(crear("h3", "", b.anio));
    const grid = crear("ul", "tarjetas");
    grid.append(...b.items.map((t) => crearTarjeta(t, `#${rellenar(t.ordenCronologico)}`)));
    seccion.append(grid);
    return seccion;
  }));
}

// ---------- Vista: MUNDOS ----------
function dibujarMundos() {
  el.mundos.replaceChildren(...grupos.map((g) => {
    const delGrupo = estrenados().filter((t) => t.grupo === g.nombre);
    const n = delGrupo.filter((t) => vistos.has(t.id)).length;
    const pct = delGrupo.length ? (n / delGrupo.length) * 100 : 0;

    const tarjeta = crear("article", "mundo");
    tarjeta.style.setProperty("--c", g.color);
    tarjeta.style.setProperty("--t", g.texto);

    const cabecera = crear("header");
    const barra = crear("div", "barra");
    const relleno = crear("span");
    relleno.style.width = pct + "%";
    barra.append(relleno);
    cabecera.append(crear("h3", "", g.nombre), crear("p", "cifra", `${n} de ${delGrupo.length} vistos`), barra);

    const cuerpo = crear("div", "cuerpo");
    const detalle = crear("dl");
    detalle.append(
      crear("dt", "", "Cómo se conecta"), crear("dd", "", g.conexion),
      crear("dt", "", "Por dónde empezar"), crear("dd", "", g.empezar));
    const ver = crear("button", "ver", "Ver en el resumen");
    ver.type = "button";
    ver.addEventListener("click", () => {
      limpiarFiltros();                 // empezamos de cero
      filtros.grupo = g.nombre;
      el.grupo.value = g.nombre;        // sincroniza el <select> con el filtro
      cambiarVista("resumen");
    });
    cuerpo.append(crear("p", "", g.que), detalle, ver);

    tarjeta.append(cabecera, cuerpo);
    return tarjeta;
  }));
}
