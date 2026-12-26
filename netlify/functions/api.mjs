// netlify/functions/api.mjs — sustituye al Apps Script. Datos en Netlify Blobs (gratis).
// Mantiene el mismo contrato que usaban las páginas: GET /api y POST /api.
import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual } from "node:crypto";

export const config = { path: "/api" };

const HEAD_PARTIDOS = ["ID", "Local", "Visitante", "Resultado", "Hora", "Victoria Local", "Empate", "Victoria Visit.", "I (Prob. 1X2 / Pronóstico)", "PRONOSTICO", "ELIGE 8"];
const HEAD_PRON = ["Nombre", ...Array.from({ length: 15 }, (_, i) => "P" + (i + 1)), "E8"];
const HEAD_GLOBAL = ["Nombre", "Aciertos"];
const NOMBRES_PREMIO = ["Pleno al 15", "1ª (14 Aciertos)", "2ª (13 Aciertos)", "3ª (12 Aciertos)", "4ª (11 Aciertos)", "5ª (10 Aciertos)"];

const TEMPORADAS = ["2025-2026", "2026-2027"];
const TEMPORADA_ACTIVA = "2026-2027";

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });

/* ---------- Almacén ---------- */
const store = () => getStore({ name: "quiniela", consistency: "strong" });
const vacio = () => ({ partidos: [HEAD_PARTIDOS], pronosticos: [HEAD_PRON], global: [HEAD_GLOBAL], premios: [0, 0, 0, 0, 0, 0], historial: [], config: {} });
async function leer() {
  const d = await store().get("datos", { type: "json" });
  const datos = Object.assign(vacio(), d || {});
  // Limpia filas "Nombre" que se hubieran colado en la clasificación global (la cabecera es la fila 0)
  datos.global = [datos.global[0] || HEAD_GLOBAL, ...datos.global.slice(1).filter(f => str(f && f[0]).toLowerCase() !== "nombre")];
  return datos;
}
const guardar = d => store().setJSON("datos", d);

/* ---------- Utilidades ---------- */
const str = v => (v === null || v === undefined) ? "" : String(v).trim();
const norm = v => str(v).toUpperCase();
const norm15 = v => norm(v).replace(/\s/g, "");
const esPleno = v => /^[0-2M]-[0-2M]$/.test(v);

/* ---------- Elige 8 ----------
   El Elige 8 está SIEMPRE activado, salvo que el admin lo desactive a mano para la jornada (config.e8Off).
   El jugador con la ⭐ debe marcar exactamente 8 de los 14 partidos; se guarda en la columna 17 de su fila ("1,4,5,..."). */
const E8_TOTAL = 8;
const elige8Activo = d => !((d.config || {}).e8Off === true);
function listaE8(v) {
  const arr = Array.isArray(v) ? v : String(v == null ? "" : v).split(/[\s,;]+/);
  return [...new Set(arr.map(x => Math.floor(Number(x))).filter(n => n >= 1 && n <= 14))].sort((a, b) => a - b);
}

function prob(v) {
  if (typeof v === "string") v = v.replace("%", "").replace(",", ".").trim();
  let n = Number(v);
  if (v === "" || v === null || v === undefined || !isFinite(n)) return 0;
  if (n > 1) n = n / 100;
  return Math.round(n * 10000) / 10000;
}

/* ---------- Semana (empieza el martes, hora de Madrid) ---------- */
function claveSemana() {
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const [y, m, d] = hoy.split("-").map(Number);
  const f = new Date(Date.UTC(y, m - 1, d));
  f.setUTCDate(f.getUTCDate() - ((f.getUTCDay() + 5) % 7));
  return f.toISOString().slice(0, 10);
}
const nombres = d => [...new Set(d.pronosticos.slice(1).map(f => str(f[0])).filter(Boolean))].sort();
function especialSemanal(d) {
  const n = nombres(d);
  if (!n.length) return "";
  const hash = claveSemana().split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  return n[hash % n.length];
}
function usuarioEspecial(d) {
  const c = d.config || {};
  return (c.usuarioEspecial && c.semana === claveSemana()) ? c.usuarioEspecial : especialSemanal(d);
}

/* ---------- Abrir / cerrar la quiniela ---------- */
const CIERRE_DIA = 5, CIERRE_HORA = 20, CIERRE_MIN = 0;   // 0=domingo ... 5=viernes

function partesMadrid(ms) {
  const p = {};
  new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Madrid", hourCycle: "h23",
    year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric"
  }).formatToParts(new Date(ms)).forEach(x => { p[x.type] = x.value; });
  return p;
}
function offsetMadrid(ms) {
  const p = partesMadrid(ms);
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
}
function madridAUtc(y, m, d, h, mi) {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let t = guess - offsetMadrid(guess);
  t = guess - offsetMadrid(t);
  return t;
}
function proximoCierre(desde) {
  const p = partesMadrid(desde);
  for (let k = 0; k < 8; k++) {
    const f = new Date(Date.UTC(+p.year, +p.month - 1, +p.day + k));
    if (f.getUTCDay() !== CIERRE_DIA) continue;
    const t = madridAUtc(f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate(), CIERRE_HORA, CIERRE_MIN);
    if (t > desde) return t;
  }
  return null;
}
const cerrada = d => {
  const c = d.config || {};
  if (c.abierta === true) return false;
  if (c.abierta === false) return true;
  const t = Number(c.cierre);
  return !!t && Date.now() >= t;
};

/* ---------- Cálculos ---------- */
function aciertos(d, fila) {
  let n = 0;
  for (let i = 1; i <= 14; i++) {
    const r = norm(d.partidos[i] && d.partidos[i][3]);
    if ((r === "1" || r === "X" || r === "2") && norm(fila[i]) === r) n++;
  }
  return n;
}
function clasificacion(d) {
  return [["Nombre", "Aciertos"], ...d.pronosticos.slice(1).filter(f => str(f[0])).map(f => [str(f[0]), aciertos(d, f)])];
}

// Obtiene el mejor jugador de la jornada actual en función de sus aciertos
function mejorJugadorJornada(d) {
  const cls = clasificacion(d).slice(1);
  if (!cls.length) return { nombre: "", aciertos: 0 };
  cls.sort((a, b) => b[1] - a[1]);
  return { nombre: cls[0][0], aciertos: cls[0][1] };
}

function escrutinio(d) {
  const res15 = norm15(d.partidos[15] && d.partidos[15][3]);
  const jug = d.pronosticos.slice(1).filter(f => str(f[0])).map(f => ({ n: aciertos(d, f), p15: norm15(f[15]) }));
  const pleno = jug.filter(j => j.n === 14 && esPleno(res15) && j.p15 === res15).length;
  const cat = k => jug.filter(j => j.n === k).length;
  const cuenta = [pleno, cat(14), cat(13), cat(12), cat(11), cat(10)];
  return [["Aciertos", "Acertantes", "Premio"], ...NOMBRES_PREMIO.map((n, i) => [n, cuenta[i], Number(d.premios[i]) || 0])];
}

function respuestaGET(d) {
  const p15 = d.partidos[15] || [];
  const cfg = d.config || {};
  const mejorJ = mejorJugadorJornada(d);
  return {
    partidos: d.partidos,
    pronosticos: d.pronosticos.map(f => f.map(c => str(c))),
    clasificacion: clasificacion(d),
    escrutinio: escrutinio(d),
    historial: (d.historial || []).map(h => ({ ...h, temp: h.temp || TEMPORADA_ACTIVA })),
    temporadas: TEMPORADAS,
    temporadaActiva: TEMPORADA_ACTIVA,
    mejorJugadorActual: mejorJ,
    global: d.global, Global: d.global,
    usuarioEspecial: usuarioEspecial(d),
    datosPartido15: { local: p15[1] || "", visitante: p15[2] || "" },
    abierta: !cerrada(d),
    elige8: elige8Activo(d),
    cierre: (!cerrada(d) && Number(cfg.cierre)) || null,
    vozVisible: cfg.vozVisible !== false,
    ahora: Date.now()
  };
}

/* ---------- Normalización ---------- */
function normPartidos(rows) {
  if (!Array.isArray(rows) || rows.length !== 15) throw new Error("Hacen falta exactamente 15 partidos (14 + pleno al 15). Recibidos: " + (Array.isArray(rows) ? rows.length : 0));
  return [HEAD_PARTIDOS, ...rows.map((r, i) => {
    r = Array.isArray(r) ? r : [];
    let res = i < 14 ? norm(r[3]) : norm15(r[3]);
    res = i < 14 ? ((res === "1" || res === "X" || res === "2") ? res : "-") : (esPleno(res) ? res : "");
    return [i + 1, str(r[1]), str(r[2]), res, str(r[4]), prob(r[5]), prob(r[6]), prob(r[7]), str(r[8]), str(r[9]), norm(r[10]) === "X" ? "X" : ""];
  })];
}
function normPronosticos(rows) {
  if (!Array.isArray(rows) || rows.length > 500) throw new Error("Pronósticos no válidos");
  const vistos = new Set(), out = [];
  rows.forEach(r => {
    const nombre = str(r && r[0]);
    if (!nombre || vistos.has(nombre.toLowerCase())) return;
    vistos.add(nombre.toLowerCase());
    const fila = [nombre];
    for (let i = 1; i <= 14; i++) { const v = norm(r[i]); fila.push(v === "1" || v === "X" || v === "2" ? v : ""); }
    const p = norm15(r[15]);
    fila.push(esPleno(p) ? p : "");
    fila.push(listaE8(r[16]).join(","));
    out.push(fila);
  });
  return [HEAD_PRON, ...out];
}
function normGlobal(rows) {
  if (!Array.isArray(rows) || rows.length > 500) throw new Error("Datos globales no válidos");
  // Se descarta la fila de cabecera ("Nombre") para que no se guarde como si fuera un jugador
  return [HEAD_GLOBAL, ...rows.filter(r => r && str(r[0]) && str(r[0]).toLowerCase() !== "nombre").map(r => [str(r[0]), Math.max(0, Math.floor(Number(r[1]) || 0))])];
}
function normHistorial(rows) {
  if (!Array.isArray(rows) || rows.length > 300) throw new Error("Histórico no válido");
  return rows.filter(r => r && typeof r === "object").map((r, i) => ({
    j: str(r.j) || "Jornada " + (i + 1),
    temp: TEMPORADAS.includes(str(r.temp)) ? str(r.temp) : TEMPORADA_ACTIVA,
    aciertos: Math.min(15, Math.max(0, Math.floor(Number(r.aciertos) || 0))),
    importe: Math.round(Math.max(0, Number(String(r.importe).replace(",", ".")) || 0) * 100) / 100
  }));
}

function passOK(p) {
  const real = process.env.ADMIN_PASS || "";
  if (!real || typeof p !== "string") return false;
  const h = s => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(p), h(real));
}

async function admin(data) {
  if (!passOK(data.password)) {
    await new Promise(r => setTimeout(r, 1000));
    return json({ resultado: "error", error: "No autorizado" });
  }
  if (data.action === "login") return json({ resultado: "ok" });
  const d = await leer();

  switch (data.action) {
    case "rotarEspecial": {
      let n = nombres(d);
      if (!n.length) return json({ resultado: "error", error: "No hay usuarios" });
      const otros = n.filter(x => x !== usuarioEspecial(d));
      if (otros.length) n = otros;
      const elegido = n[Math.floor(Math.random() * n.length)];
      d.config = { ...(d.config || {}), usuarioEspecial: elegido, semana: claveSemana() };
      await guardar(d);
      return json({ resultado: "ok", usuarioEspecial: elegido });
    }
    case "guardarResultados": {
      if (d.partidos.length < 16) return json({ resultado: "error", error: "Primero importa los partidos" });
      const res = Array.isArray(data.resultados) ? data.resultados.slice(0, 14) : [];
      while (res.length < 14) res.push("");
      const limpios = res.map(norm);
      const p15 = norm15(data.p15);
      if (!limpios.every(v => v === "" || v === "1" || v === "X" || v === "2") || !(p15 === "" || esPleno(p15)))
        return json({ resultado: "error", error: "Resultado no válido" });
      limpios.forEach((v, i) => { d.partidos[i + 1][3] = v || "-"; });
      d.partidos[15][3] = p15;
      await guardar(d);
      return json({ resultado: "ok" });
    }
    case "importar": {
      try {
        if (data.partidos) { d.partidos = normPartidos(data.partidos); d.config = { ...(d.config || {}), e8Off: false }; }   // jornada nueva: el Elige 8 vuelve a estar activado
        if (data.vaciar && !data.pronosticos) d.pronosticos = [HEAD_PRON, ...d.pronosticos.slice(1).map(f => [f[0], ...Array(15).fill("")])];
        if (data.pronosticos) d.pronosticos = normPronosticos(data.pronosticos);
        if (data.global) d.global = normGlobal(data.global);
      } catch (e) { return json({ resultado: "error", error: e.message }); }
      await guardar(d);
      return json({ resultado: "ok", partidos: d.partidos.length - 1, jugadores: d.pronosticos.length - 1 });
    }
    case "guardarElige8": {
      d.config = { ...(d.config || {}), e8Off: data.activo !== true };
      await guardar(d);
      return json({ resultado: "ok", elige8: elige8Activo(d) });
    }
    case "guardarJugador": {
      // Edición manual desde el admin: sirve aunque la quiniela esté cerrada. Permite crear, corregir y renombrar.
      const nombre = str(data.nombre);
      if (!nombre) return json({ resultado: "error", error: "Falta el nombre" });
      if (nombre.toLowerCase() === "nombre") return json({ resultado: "error", error: "Ese nombre no es válido" });
      const orig = str(data.original);
      const picks = Array.isArray(data.picks) ? data.picks : [];
      const fila = [nombre];
      for (let i = 0; i < 14; i++) { const v = norm(picks[i]); fila.push(v === "1" || v === "X" || v === "2" ? v : ""); }
      const p15 = norm15(data.p15);
      if (!(p15 === "" || esPleno(p15))) return json({ resultado: "error", error: "Pleno al 15 no válido" });
      fila.push(p15);
      const mismo = (f, n) => str(f[0]).toLowerCase() === n.toLowerCase();
      const idxOrig = orig ? d.pronosticos.findIndex((f, i) => i > 0 && mismo(f, orig)) : -1;
      const idxDup = d.pronosticos.findIndex((f, i) => i > 0 && i !== idxOrig && mismo(f, nombre));
      if (idxDup > 0) return json({ resultado: "error", error: "Ya existe un jugador con ese nombre" });
      // E8: si el panel lo envía se usa tal cual (el admin puede corregirlo); si no, se conserva el que ya tenía
      fila.push(data.e8 !== undefined ? listaE8(data.e8).join(",") : (idxOrig > 0 ? str(d.pronosticos[idxOrig][16]) : ""));
      if (idxOrig > 0) {
        d.pronosticos[idxOrig] = fila;
        if (orig.toLowerCase() !== nombre.toLowerCase() || orig !== nombre) {
          d.global = d.global.map((g, i) => (i > 0 && mismo(g, orig)) ? [nombre, g[1]] : g);   // conserva sus victorias
        }
      } else d.pronosticos.push(fila);
      await guardar(d);
      return json({ resultado: "ok" });
    }
    case "borrarJugador": {
      const nombre = str(data.nombre);
      const idx = d.pronosticos.findIndex((f, i) => i > 0 && str(f[0]).toLowerCase() === nombre.toLowerCase());
      if (!nombre || idx < 1) return json({ resultado: "error", error: "Jugador no encontrado" });
      d.pronosticos.splice(idx, 1);
      await guardar(d);
      return json({ resultado: "ok" });
    }
    case "abrirQuiniela": {
      // Si el admin fijó una fecha manual que sigue en el futuro, se respeta; si no, viernes 20:00
      const cfg = d.config || {};
      const manual = cfg.cierreManual === true && Number(cfg.cierre) > Date.now();
      const cierre = manual ? Number(cfg.cierre) : proximoCierre(Date.now());
      d.config = { ...cfg, abierta: true, cierre, cierreManual: manual };
      await guardar(d);
      return json({ resultado: "ok", abierta: true, cierre });
    }
    case "cerrarQuiniela": {
      d.config = { ...(d.config || {}), abierta: false };
      await guardar(d);
      return json({ resultado: "ok", abierta: false });
    }
    case "guardarCierre": {
      // Fecha y hora exactas del cronómetro (milisegundos UTC). null = volver al viernes 20:00 automático.
      const cfg = d.config || {};
      if (data.cierre === null || data.cierre === undefined || data.cierre === "") {
        d.config = { ...cfg, cierreManual: false, cierre: cfg.abierta === false ? null : proximoCierre(Date.now()) };
      } else {
        const ms = Math.round(Number(data.cierre));
        if (!isFinite(ms) || ms <= Date.now()) return json({ resultado: "error", error: "La fecha tiene que ser futura" });
        if (ms > Date.now() + 400 * 86400000) return json({ resultado: "error", error: "Fecha demasiado lejana" });
        d.config = { ...cfg, cierre: ms, cierreManual: true };
      }
      await guardar(d);
      return json({ resultado: "ok", abierta: !cerrada(d), cierre: Number(d.config.cierre) || null });
    }
    case "guardarVozConfig": {
      d.config = { ...(d.config || {}), vozVisible: data.vozVisible === true };
      await guardar(d);
      return json({ resultado: "ok", vozVisible: d.config.vozVisible });
    }
    case "guardarGlobal": {
      try { d.global = normGlobal(data.global); } catch (e) { return json({ resultado: "error", error: e.message }); }
      await guardar(d);
      return json({ resultado: "ok" });
    }
    case "guardarPremios": {
      const p = Array.isArray(data.premios) ? data.premios.slice(0, 6).map(v => Math.max(0, Number(String(v).replace(",", ".")) || 0)) : [];
      while (p.length < 6) p.push(0);
      d.premios = p;
      await guardar(d);
      return json({ resultado: "ok" });
    }
    case "guardarHistorial": {
      try { d.historial = normHistorial(data.historial); } catch (e) { return json({ resultado: "error", error: e.message }); }
      await guardar(d);
      return json({ resultado: "ok" });
    }
    case "guardarEquipos": {
      // data.equipos: [[local, visitante], ...] con los 15 partidos (índice 0 = partido 1). Solo cambia los nombres.
      if (d.partidos.length < 16) return json({ resultado: "error", error: "Primero importa los partidos" });
      const eq = Array.isArray(data.equipos) ? data.equipos : [];
      for (let i = 0; i < 15; i++) {
        const r = Array.isArray(eq[i]) ? eq[i] : null;
        if (!r) continue;
        const local = str(r[0]).slice(0, 80), visit = str(r[1]).slice(0, 80);
        if (!local || !visit) return json({ resultado: "error", error: "El partido " + (i + 1) + " tiene un nombre vacío" });
        d.partidos[i + 1][1] = local;
        d.partidos[i + 1][2] = visit;
      }
      await guardar(d);
      return json({ resultado: "ok" });
    }
    default:
      return json({ resultado: "error", error: "Acción desconocida" });
  }
}

async function guardarPronostico(data) {
  const d = await leer();
  if (cerrada(d)) return json({ resultado: "cerrado", detalle: "La quiniela está cerrada" });

  const nombre = str(data.nombre);
  if (!nombre) return json({ resultado: "error", detalle: "Falta el nombre" });
  const fila = [nombre];
  for (let i = 1; i <= 14; i++) {
    const v = norm(data["p" + i]);
    if (!(v === "1" || v === "X" || v === "2")) return json({ resultado: "error", detalle: "Pronóstico " + i + " no válido" });
    fila.push(v);
  }
  const p15 = norm15(data.p15);
  if (!(p15 === "" || esPleno(p15))) return json({ resultado: "error", detalle: "Pleno al 15 no válido" });
  fila.push(p15);

  // Elige 8: solo lo rellena el jugador con la ⭐ y es obligatorio marcar exactamente 8
  let e8 = "";
  if (elige8Activo(d) && nombre.toLowerCase() === usuarioEspecial(d).toLowerCase()) {
    const lista = listaE8(data.e8);
    if (lista.length !== E8_TOTAL) return json({ resultado: "e8", detalle: "Tienes que elegir exactamente " + E8_TOTAL + " partidos (E8). Has marcado " + lista.length, marcados: lista.length });
    e8 = lista.join(",");
  }
  fila.push(e8);

  const idx = d.pronosticos.findIndex((f, i) => i > 0 && str(f[0]).toLowerCase() === nombre.toLowerCase());
  // Una vez enviada, la quiniela solo la puede cambiar el admin (guardarJugador)
  if (idx > 0) {
    const picks = d.pronosticos[idx].slice(1, 15).map(norm);
    if (picks.some(v => v === "1" || v === "X" || v === "2"))
      return json({ resultado: "enviada", detalle: "Este jugador ya ha enviado su quiniela", picks });
  }
  if (idx > 0) { fila[0] = d.pronosticos[idx][0]; d.pronosticos[idx] = fila; } else d.pronosticos.push(fila);
  await guardar(d);
  return json({ resultado: "ok" });
}

export default async (req) => {
  try {
    if (req.method === "GET") return json(respuestaGET(await leer()));
    if (req.method === "POST") {
      const data = JSON.parse((await req.text()) || "{}");
      return data.action ? await admin(data) : await guardarPronostico(data);
    }
    return json({ resultado: "error", error: "Método no permitido" }, 405);
  } catch (err) {
    return json({ resultado: "error", error: String(err && err.message || err) }, 500);
  }
};