/* =====================================================================
   admin.js — Menú admin oculto de "Tu Quiniela"
   Se activa con 5 clicks seguidos sobre el título (h1). Pide contraseña
   (validada en el servidor, Netlify) y permite:
     · abrir / cerrar la quiniela a mano
     · fijar la fecha y hora exactas del cronómetro de la portada
     · rotar al azar el usuario especial ⭐
     · poner los resultados de la jornada a mano
     · importar la jornada desde Excel
     · victorias totales, histórico de jornadas (aciertos + importe) y premios del escrutinio
   Uso: <script src="admin.js"></script> al final del <body>.
   ===================================================================== */
(function () {
  "use strict";

  var API_URL = "/api";
  var ADMIN_PASS = "";   // solo en memoria; nunca se guarda
  var DATA = null;       // última copia de datos leída del servidor

  /* ---------- Estilos (acotados a #qa-overlay para no chocar con la página) ---------- */
  var css = [
    "#qa-overlay{display:none;position:fixed;inset:0;background:rgba(0,20,40,.65);z-index:10000;justify-content:center;align-items:flex-start;overflow-y:auto;padding:16px;font-family:'Segoe UI',Tahoma,sans-serif}",
    "#qa-overlay *{box-sizing:border-box}",
    "#qa-box{background:#fff;border-radius:14px;width:100%;max-width:640px;padding:22px;margin:16px 0;box-shadow:0 15px 40px rgba(0,0,0,.35);color:#222}",
    "#qa-box h2{margin:0 0 14px;text-align:center;color:#003366;border:0;padding:0;text-transform:none;font-size:1.4em}",
    "#qa-box h3{margin:22px 0 10px;color:#003366;border-bottom:2px solid #b3d7ff;padding-bottom:6px;font-size:1.05em}",
    "#qa-box h3:first-child{margin-top:0}",
    "#qa-box input[type=password],#qa-box input[type=text],#qa-box input[type=datetime-local],#qa-box select{width:100%;padding:10px;margin:0;border:2px solid #b3d7ff;border-radius:8px;font-size:16px;background:#f8fbff}",
    "#qa-box button{display:block;width:100%;padding:12px;margin:12px 0 0;border:0;border-radius:8px;background:#0056b3;color:#fff;font-size:16px;font-weight:bold;cursor:pointer;transform:none;box-shadow:none}",
    "#qa-box button:hover{background:#003d80;transform:none;box-shadow:none}",
    "#qa-box button:disabled{opacity:.6;cursor:wait}",
    "#qa-box button.qa-sec{background:#6c757d}#qa-box button.qa-sec:hover{background:#545b62}",
    "#qa-box button.qa-gold{background:#d39e00}#qa-box button.qa-gold:hover{background:#a67c00}",
    "#qa-box button.qa-verde{background:#218838}#qa-box button.qa-verde:hover{background:#19692c}",
    "#qa-box button.qa-rojo{background:#c82333}#qa-box button.qa-rojo:hover{background:#a51b29}",
    ".qa-msg{margin-top:10px;font-size:14px;text-align:center;min-height:18px;color:#555}",
    ".qa-msg.err{color:#c82333}.qa-msg.ok{color:#218838}",
    ".qa-especial{text-align:center;font-size:1.2em;font-weight:bold;background:#fffcf0;border:2px solid #ffd700;border-radius:10px;padding:12px;color:#003366}",
    ".qa-estado{text-align:center;font-size:1.15em;font-weight:bold;border-radius:10px;padding:12px;border:2px solid #b3d7ff;background:#f8fbff;color:#003366}",
    ".qa-estado.abierta{background:#e8f6ec;border-color:#9bd3ac;color:#155724}",
    ".qa-estado.cerrada{background:#fdecee;border-color:#f0aab2;color:#8a1520}",
    /* Boleto de quiniela */
    ".qa-boleto{background:#fff6f4;border:3px solid #d62839;border-radius:12px;overflow:hidden;color:#b01e2c}",
    ".qa-bol-head{background:#d62839;color:#fff;padding:10px 12px;text-align:center}",
    ".qa-bol-head b{display:block;font-size:1.25em;letter-spacing:3px}",
    ".qa-bol-head span{display:block;font-size:11px;opacity:.95;margin-top:2px}",
    ".qa-fila{display:grid;grid-template-columns:30px 1fr auto;gap:8px;align-items:center;padding:7px 10px;border-bottom:1px dashed #f0b3ba}",
    ".qa-fila:nth-child(even){background:#ffeceb}",
    ".qa-num{width:26px;height:26px;border-radius:50%;border:2px solid #d62839;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:12px;color:#d62839;background:#fff}",
    ".qa-eq{font-size:13px;font-weight:bold;color:#7a1420;line-height:1.25;min-width:0}",
    ".qa-eq small{font-weight:normal;color:#b45b64;font-size:11px}",
    ".qa-eq .qa-vs{display:block;font-size:10px;color:#b45b64;font-weight:normal;letter-spacing:1px}",
    ".qa-cas-grp{display:flex;gap:6px}",
    "#qa-box button.qa-cas{width:42px;height:42px;margin:0;padding:0;border:2px solid #d62839;border-radius:6px;background:#fff;color:#d62839;font-size:18px;font-weight:bold;line-height:1}",
    "#qa-box button.qa-cas:hover{background:#ffe1e3;border-color:#a8101f;color:#a8101f}",
    "#qa-box button.qa-cas.on,#qa-box button.qa-cas.on:hover{background:#d62839;color:#fff;border-color:#a8101f}",
    "#qa-pleno{margin:0;padding:10px 12px;background:#fffbe6;border-top:3px double #d62839}",
    ".qa-pl-title{font-weight:bold;color:#856404;letter-spacing:2px;text-align:center}",
    ".qa-pl-match{text-align:center;font-size:13px;font-weight:bold;color:#7a1420;margin:4px 0 8px}",
    ".qa-pl-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}",
    ".qa-pl-eq{text-align:center}",
    ".qa-pl-eq>div{font-size:11px;color:#7a1420;font-weight:bold;margin-bottom:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".qa-pl-eq .qa-cas-grp{justify-content:center}",
    "#qa-box .qa-pl-eq button.qa-cas{width:38px;height:38px}",
    ".qa-pl-res{text-align:center;margin-top:8px;font-weight:bold;color:#856404;font-size:14px;min-height:18px}",
    ".qa-bol-foot{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;background:#ffeceb;border-top:2px solid #d62839;font-size:13px;font-weight:bold}",
    "#qa-box button.qa-link{width:auto;margin:0;padding:4px 8px;background:transparent;color:#d62839;text-decoration:underline;font-size:13px}",
    "#qa-box button.qa-link:hover{background:#ffe1e3;color:#a8101f}",
    "h1[data-qa-trigger]{cursor:default;user-select:none;-webkit-user-select:none}",
    /* Importar Excel */
    ".qa-hint{font-size:13px;color:#555;margin:0 0 8px}",
    "#qa-box textarea{width:100%;padding:10px;margin-top:8px;border:2px dashed #7fb4ea;border-radius:8px;font:12px monospace;background:#f8fbff;resize:vertical}",
    "#qa-box input[type=file]{width:100%;padding:8px;border:2px solid #b3d7ff;border-radius:8px;background:#f8fbff;font-size:14px}",
    ".qa-chk{display:flex;gap:8px;align-items:flex-start;margin-top:10px;font-size:13px;color:#333;font-weight:normal}",
    ".qa-chk input{margin-top:3px}",
    "#qa-imp-preview{margin-top:10px;overflow-x:auto;max-height:260px;overflow-y:auto}",
    "#qa-imp-preview table{border-collapse:collapse;width:100%;font-size:12px}",
    "#qa-imp-preview th,#qa-imp-preview td{border:1px solid #ccd9e8;padding:4px 6px;text-align:left;white-space:nowrap}",
    "#qa-imp-preview th{background:#003366;color:#fff}",
    ".qa-gl{display:grid;grid-template-columns:1fr auto 64px auto;gap:6px;align-items:center;margin-bottom:6px;font-size:14px}",
    "#qa-box button.qa-mas{width:38px;height:38px;margin:0;padding:0;font-size:20px;line-height:1}",
    "#qa-box .qa-gl input[type=text]{text-align:center;padding:8px 4px}",
    ".qa-prem{display:grid;grid-template-columns:1fr 110px;gap:6px 10px;align-items:center;font-size:14px}",
    /* Histórico de jornadas */
    ".qa-hj{display:grid;grid-template-columns:1fr 56px 84px 38px;gap:6px;align-items:center;margin-bottom:6px}",
    "#qa-box .qa-hj input[type=text]{padding:8px 4px;text-align:center}",
    "#qa-box .qa-hj input.qa-hj-j{text-align:left;padding-left:8px}",
    ".qa-hj-cab{font-size:11px;color:#6b7785;text-transform:uppercase;letter-spacing:.5px;text-align:center}",
    ".qa-histtot{margin-top:8px;text-align:center;font-weight:bold;color:#003366;background:#f8fbff;border:2px solid #b3d7ff;border-radius:10px;padding:10px}",
    ".qa-hj-temp{margin:16px 0 6px;font-weight:bold;color:#003366;background:#e8f1fb;border-radius:8px;padding:8px 10px}",
    ".qa-tab{display:none}.qa-tab.on{display:block;animation:qatab .18s ease}",
    "@keyframes qatab{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}",
    "#qa-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:0 0 20px}",
    "#qa-box #qa-tabs button.qa-tabbtn{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;width:auto;margin:0;padding:9px 2px;min-height:62px;background:#f0f6ff;color:#003366;border:2px solid #b3d7ff;border-radius:12px;font-size:11px;font-weight:700;line-height:1.15;text-align:center;word-break:break-word}",
    "#qa-box #qa-tabs button.qa-tabbtn .qa-ti{font-size:22px;line-height:1}",
    "#qa-box #qa-tabs button.qa-tabbtn:hover{background:#dcecff;border-color:#7fb4ea}",
    "#qa-box #qa-tabs button.qa-tabbtn.on{background:#0056b3;border-color:#0056b3;color:#fff;box-shadow:0 4px 12px rgba(0,86,179,.35)}",
    "#qa-box #qa-tabs button.qa-tabbtn:focus-visible{outline:3px solid #ffb703;outline-offset:2px}",
    "@media(max-width:420px){#qa-tabs{gap:6px}#qa-box #qa-tabs button.qa-tabbtn{font-size:10px;padding:8px 1px}}",
    ".qa-eqrow{display:grid;grid-template-columns:30px 1fr 1fr;gap:6px;margin-bottom:6px;align-items:center}",
    "#qa-box .qa-eqrow input[type=text]{padding:8px;font-size:14px}"
  ].join("\n");
  var styleEl = document.createElement("style");
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  /* ---------- Estructura del modal (solo HTML estático) ---------- */
  var overlay = document.createElement("div");
  overlay.id = "qa-overlay";
  overlay.innerHTML =
    '<div id="qa-box">' +
      '<div id="qa-login">' +
        '<h2>🔒 Acceso admin</h2>' +
        '<input type="password" id="qa-pass" placeholder="Contraseña" autocomplete="off" />' +
        '<button type="button" id="qa-entrar">Entrar</button>' +
        '<button type="button" class="qa-sec" id="qa-cancelar">Cancelar</button>' +
        '<div class="qa-msg" id="qa-login-msg"></div>' +
      '</div>' +
      '<div id="qa-panel" style="display:none">' +
        '<h2>⚙️ Panel admin</h2>' +
        '<div class="qa-msg" id="qa-carga-msg"></div>' +
        '<div id="qa-contenido" style="display:none">' +
          '<div id="qa-tabs" role="tablist">' +
            '<button type="button" class="qa-tabbtn" role="tab" data-tab="jornada"><span class="qa-ti">🏁</span><span>Jornada</span></button>' +
            '<button type="button" class="qa-tabbtn" role="tab" data-tab="resultados"><span class="qa-ti">🎟️</span><span>Resultados</span></button>' +
            '<button type="button" class="qa-tabbtn" role="tab" data-tab="equipos"><span class="qa-ti">🏷️</span><span>Equipos</span></button>' +
            '<button type="button" class="qa-tabbtn" role="tab" data-tab="jugadores"><span class="qa-ti">👥</span><span>Jugadores</span></button>' +
            '<button type="button" class="qa-tabbtn" role="tab" data-tab="importar"><span class="qa-ti">📥</span><span>Importar</span></button>' +
            '<button type="button" class="qa-tabbtn" role="tab" data-tab="clasif"><span class="qa-ti">🏆</span><span>Clasificación</span></button>' +
            '<button type="button" class="qa-tabbtn" role="tab" data-tab="dinero"><span class="qa-ti">💶</span><span>Dinero</span></button>' +
            '<button type="button" class="qa-tabbtn" role="tab" data-tab="ajustes"><span class="qa-ti">⚙️</span><span>Ajustes</span></button>' +
          '</div>' +
          '<div class="qa-tab" data-tab="jornada">' +
          '<h3>🔓 Abrir / cerrar la quiniela</h3>' +
          '<div class="qa-estado" id="qa-estado">-</div>' +
          '<button type="button" class="qa-verde" id="qa-abrir">🔓 Abrir quiniela</button>' +
          '<button type="button" class="qa-rojo" id="qa-cerrar-q">🔒 Cerrar quiniela</button>' +
          '<div class="qa-msg" id="qa-cierre-msg"></div>' +
          '<h3>⏱️ Cronómetro (fecha y hora de cierre)</h3>' +
          '<p class="qa-hint">Elige el día y la hora hasta la que cuenta atrás la portada. Si lo dejas sin fecha manual, se usa el viernes a las 20:00.</p>' +
          '<input type="datetime-local" id="qa-cierre-fecha" />' +
          '<button type="button" class="qa-gold" id="qa-cierre-guardar">💾 Guardar fecha del cronómetro</button>' +
          '<button type="button" class="qa-sec" id="qa-cierre-auto">↩️ Volver al viernes 20:00 automático</button>' +
          '<div class="qa-msg" id="qa-crono-msg"></div>' +
          '<h3>⭐ Usuario especial</h3>' +
          '<div class="qa-especial" id="qa-especial">-</div>' +
          '<button type="button" class="qa-gold" id="qa-rotar">🎲 Rotar al azar</button>' +
          '<div class="qa-msg" id="qa-rotar-msg"></div>' +
          '</div>' +
          '<div class="qa-tab" data-tab="resultados">' +
          '<h3>🎟️ Boleto de resultados</h3>' +
          '<div class="qa-boleto">' +
            '<div class="qa-bol-head"><b>LA QUINIELA</b><span>1 gana local · X empate · 2 gana visitante</span></div>' +
            '<div id="qa-lista"></div>' +
            '<div id="qa-pleno" style="display:none">' +
              '<div class="qa-pl-title">🔥 PLENO AL 15</div>' +
              '<div class="qa-pl-match" id="qa-pleno-label"></div>' +
              '<div class="qa-pl-grid"><div class="qa-pl-eq" id="qa-pl-l"></div><div class="qa-pl-eq" id="qa-pl-v"></div></div>' +
              '<div class="qa-pl-res" id="qa-pl-res"></div>' +
            '</div>' +
            '<div class="qa-bol-foot"><span id="qa-contador">Marcados: 0/14</span><button type="button" class="qa-link" id="qa-borrar">Borrar todo</button></div>' +
          '</div>' +
          '<button type="button" id="qa-guardar">💾 Guardar resultados</button>' +
          '<div class="qa-msg" id="qa-res-msg"></div>' +
          '</div>' +
          '<div class="qa-tab" data-tab="equipos">' +
          '<h3>🏷️ Nombres de los equipos</h3>' +
          '<p class="qa-hint">Edita el nombre de local y visitante de cada partido (por ejemplo, añade « (F)»). No cambia resultados ni apuestas.</p>' +
          '<div id="qa-eq-lista"></div>' +
          '<button type="button" id="qa-eq-go">💾 Guardar nombres</button>' +
          '<div class="qa-msg" id="qa-eq-msg"></div>' +
          '</div>' +
          '<div class="qa-tab" data-tab="jugadores">' +
          '<h3>✏️ Editar apuestas de un jugador</h3>' +
          '<p class="qa-hint">Elige quién echó la quiniela para corregir sus pronósticos y su pleno al 15, o crea un jugador nuevo. Funciona aunque la quiniela esté cerrada.</p>' +
          '<label class="qa-chk" style="margin:0 0 10px"><input type="checkbox" id="qa-ej-e8-activo" /> ⭐ «Elige 8» activado (desmárcalo si esta jornada no lo lleva; con cada jornada nueva vuelve a activarse)</label>' +
          '<div class="qa-msg" id="qa-ej-e8-msg" style="margin:0 0 10px"></div>' +
          '<select id="qa-ej-sel"></select>' +
          '<button type="button" class="qa-gold" id="qa-ej-abrir">✏️ Editar jugador</button>' +
          '<div id="qa-ej-editor" style="display:none">' +
            '<h3 style="margin-top:16px">Nombre del jugador</h3>' +
            '<input type="text" id="qa-ej-nombre" placeholder="Nombre" autocomplete="off" />' +
            '<div class="qa-boleto" style="margin-top:12px">' +
              '<div class="qa-bol-head"><b>APUESTAS</b><span>Toca de nuevo una casilla para quitarla</span></div>' +
              '<div id="qa-ej-lista"></div>' +
              '<div id="qa-ej-pleno" style="display:none">' +
                '<div class="qa-pl-title">🔥 PLENO AL 15</div>' +
                '<div class="qa-pl-match" id="qa-ej-pleno-label"></div>' +
                '<div class="qa-pl-grid"><div class="qa-pl-eq" id="qa-ej-pl-l"></div><div class="qa-pl-eq" id="qa-ej-pl-v"></div></div>' +
                '<div class="qa-pl-res" id="qa-ej-pl-res"></div>' +
              '</div>' +
              '<div class="qa-bol-foot"><span id="qa-ej-contador">Marcados: 0/14</span><button type="button" class="qa-link" id="qa-ej-borrar-marcas">Quitar marcas</button></div>' +
            '</div>' +
            '<button type="button" id="qa-ej-guardar">💾 Guardar jugador</button>' +
            '<button type="button" class="qa-rojo" id="qa-ej-eliminar">🗑️ Borrar jugador</button>' +
            '<button type="button" class="qa-sec" id="qa-ej-cancelar">Cancelar</button>' +
          '</div>' +
          '<div class="qa-msg" id="qa-ej-msg"></div>' +
          '</div>' +
          '<div class="qa-tab" data-tab="importar">' +
          '<h3>📥 Importar jornada desde Excel</h3>' +
          '<p class="qa-hint">Sube tu Excel (hoja «Partidos»; opcionalmente «Pronosticos» y «Global») o pega aquí las celdas A:K de Partidos copiadas de Excel.</p>' +
          '<input type="file" id="qa-imp-file" accept=".xlsx,.xls,.csv" />' +
          '<textarea id="qa-imp-text" rows="4" placeholder="…o pega aquí las celdas copiadas de Excel (con o sin la fila de cabecera)"></textarea>' +
          '<label class="qa-chk"><input type="checkbox" id="qa-imp-vaciar" checked /> Nueva jornada: vaciar las apuestas de los jugadores (se mantienen los nombres)</label>' +
          '<button type="button" class="qa-sec" id="qa-imp-prev">👁 Previsualizar</button>' +
          '<div id="qa-imp-preview"></div>' +
          '<button type="button" id="qa-imp-go">📥 Importar a la base de datos</button>' +
          '<div class="qa-msg" id="qa-imp-msg"></div>' +
          '</div>' +
          '<div class="qa-tab" data-tab="clasif">' +
          '<h3>🏆 Victorias totales (clasificación general)</h3>' +
          '<p class="qa-hint">Suma una victoria al ganador de la quiniela con «+» y guarda.</p>' +
          '<div id="qa-glob"></div>' +
          '<button type="button" id="qa-glob-go">Guardar victorias</button>' +
          '<div class="qa-msg" id="qa-glob-msg"></div>' +
          '</div>' +
          '<div class="qa-tab" data-tab="dinero">' +
          '<h3>📒 Histórico de jornadas</h3>' +
          '<p class="qa-hint">Aciertos y lo cobrado en cada jornada. El total acumulado se calcula solo.</p>' +
          '<div id="qa-hist"></div>' +
          '<div class="qa-histtot" id="qa-hist-tot"></div>' +
          '<button type="button" id="qa-hist-go">Guardar histórico</button>' +
          '<div class="qa-msg" id="qa-hist-msg"></div>' +
          '<h3>💶 Premios del escrutinio (€)</h3>' +
          '<div class="qa-prem" id="qa-premios"></div>' +
          '<button type="button" id="qa-premios-go">Guardar premios</button>' +
          '<div class="qa-msg" id="qa-premios-msg"></div>' +
          '</div>' +
          '<div class="qa-tab" data-tab="ajustes">' +
          '<h3>🔊 Icono de voz en la web</h3>' +
          '<label class="qa-chk"><input type="checkbox" id="qa-voz-vis" /> Mostrar el icono flotante del altavoz en la página de pronósticos</label>' +
          '<button type="button" class="qa-sec" id="qa-voz-go">Guardar preferencia de voz</button>' +
          '<div class="qa-msg" id="qa-voz-msg"></div>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="qa-sec" id="qa-cerrar">Cerrar</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(overlay);

  function $(id) { return document.getElementById(id); }
  function setMsg(id, text, tipo) {
    var el = $(id);
    el.textContent = text || "";
    el.className = "qa-msg" + (tipo ? " " + tipo : "");
  }

  /* ---------- Comunicación con la API ---------- */
  async function post(payload) {
    var body = Object.assign({}, payload, { password: ADMIN_PASS });
    var res = await fetch(API_URL, { method: "POST", body: JSON.stringify(body) });
    return res.json();
  }
  async function leerDatos() {
    var res = await fetch(API_URL + "?t=" + Date.now(), { cache: "no-store" });
    return res.json();
  }

  /* ---------- Normalización de lo que hay guardado ---------- */
  function limpiaRes(v) {
    v = (v == null ? "" : String(v)).trim().toUpperCase();
    return (v === "1" || v === "X" || v === "2") ? v : "";
  }
  function limpiaPleno(v) {
    v = (v == null ? "" : String(v)).replace(/\s/g, "").toUpperCase();
    return /^[0-2M]-[0-2M]$/.test(v) ? v : "";
  }

  /* ---------- Apertura / cierre del panel ---------- */
  function abrir() {
    overlay.style.display = "flex";
    if (ADMIN_PASS) { mostrarPanel(); return; }
    $("qa-login").style.display = "block";
    $("qa-panel").style.display = "none";
    $("qa-pass").value = "";
    setMsg("qa-login-msg", "");
    setTimeout(function () { $("qa-pass").focus(); }, 50);
  }
  function cerrar() { overlay.style.display = "none"; }
  window.abrirAdmin = abrir;                       // lo usa el botón Admin de nav.js
  if (location.hash === "#admin") {                // llegada desde el botón Admin de otra página
    history.replaceState(null, "", location.pathname + location.search);
    abrir();
  }
  $("qa-cancelar").onclick = cerrar;
  $("qa-cerrar").onclick = cerrar;
  overlay.addEventListener("mousedown", function (e) { if (e.target === overlay) cerrar(); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && overlay.style.display === "flex") cerrar();
  });
  $("qa-pass").addEventListener("keydown", function (e) {
    if (e.key === "Enter") $("qa-entrar").click();
  });

  /* ---------- 5 clicks sobre el título ---------- */
  var titulo = document.querySelector("h1");
  if (titulo) {
    titulo.setAttribute("data-qa-trigger", "1");
    var clicks = 0, timer = null;
    titulo.addEventListener("click", function () {
      clicks++;
      clearTimeout(timer);
      timer = setTimeout(function () { clicks = 0; }, 1500);
      if (clicks >= 5) { clicks = 0; abrir(); }
    });
  }

  /* ---------- Login ---------- */
  $("qa-entrar").onclick = async function () {
    var pass = $("qa-pass").value;
    if (!pass) return;
    var btn = $("qa-entrar");
    btn.disabled = true;
    setMsg("qa-login-msg", "Comprobando...");
    try {
      ADMIN_PASS = pass;
      var r = await post({ action: "login" });
      if (r.resultado === "ok") { mostrarPanel(); }
      else { ADMIN_PASS = ""; setMsg("qa-login-msg", "Contraseña incorrecta", "err"); }
    } catch (e) {
      ADMIN_PASS = "";
      setMsg("qa-login-msg", "Error de conexión (¿está configurada ADMIN_PASS en Netlify?)", "err");
    }
    btn.disabled = false;
  };

  /* ---------- Panel ---------- */
  /* ---------- Fichas del panel ---------- */
  var TAB_KEY = "qa-tab";
  function mostrarTab(id) {
    var existe = Array.prototype.some.call(document.querySelectorAll("#qa-tabs .qa-tabbtn"), function (b) { return b.getAttribute("data-tab") === id; });
    if (!existe) id = "jornada";
    Array.prototype.forEach.call(document.querySelectorAll("#qa-tabs .qa-tabbtn"), function (b) {
      var on = b.getAttribute("data-tab") === id;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    Array.prototype.forEach.call(document.querySelectorAll("#qa-contenido .qa-tab"), function (t) {
      t.classList.toggle("on", t.getAttribute("data-tab") === id);
    });
    try { sessionStorage.setItem(TAB_KEY, id); } catch (e) {}
  }
  Array.prototype.forEach.call(document.querySelectorAll("#qa-tabs .qa-tabbtn"), function (b) {
    b.onclick = function () { mostrarTab(b.getAttribute("data-tab")); overlay.scrollTop = 0; };
  });

  async function mostrarPanel() {
    $("qa-login").style.display = "none";
    $("qa-panel").style.display = "block";
    $("qa-contenido").style.display = "none";
    setMsg("qa-carga-msg", "Cargando datos...");
    setMsg("qa-rotar-msg", ""); setMsg("qa-res-msg", ""); setMsg("qa-cierre-msg", ""); setMsg("qa-crono-msg", ""); setMsg("qa-voz-msg", ""); setMsg("qa-ej-msg", "");
    try {
      DATA = await leerDatos();
      setMsg("qa-carga-msg", "");
      pintarEstado();
      pintarEspecial();
      pintarPartidos();
      pintarPremios(); pintarGlobal(); pintarHistorial(); pintarJugadores(); pintarEquipos();
      $("qa-voz-vis").checked = DATA.vozVisible !== false;
      $("qa-contenido").style.display = "block";
      var guardada = "jornada";
      try { guardada = sessionStorage.getItem(TAB_KEY) || "jornada"; } catch (e) {}
      mostrarTab(guardada);
    } catch (e) {
      setMsg("qa-carga-msg", "No se pudieron cargar los datos", "err");
    }
  }

  function pintarEspecial() {
    $("qa-especial").textContent = DATA.usuarioEspecial ? "⭐ " + DATA.usuarioEspecial : "Sin usuario especial";
  }

  /* ---------- Guardar preferencia de voz ---------- */
  $("qa-voz-go").onclick = async function () {
    var activo = $("qa-voz-vis").checked;
    var btn = $("qa-voz-go");
    btn.disabled = true;
    setMsg("qa-voz-msg", "Guardando...");
    try {
      var r = await post({ action: "guardarVozConfig", vozVisible: activo });
      if (r.resultado === "ok") {
        DATA.vozVisible = r.vozVisible;
        setMsg("qa-voz-msg", "✅ Preferencia de voz guardada", "ok");
      } else {
        setMsg("qa-voz-msg", r.error || "Error", "err");
      }
    } catch (e) {
      setMsg("qa-voz-msg", "Error de conexión", "err");
    }
    btn.disabled = false;
  };

  /* ---------- Abrir / cerrar la quiniela (manual) ---------- */
  function aInputLocal(ms) {
    var d = new Date(ms), p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function pintarCrono() {
    $("qa-cierre-fecha").value = (DATA && DATA.cierre) ? aInputLocal(DATA.cierre) : "";
  }
  function pintarEstado() {
    var ab = !DATA || DATA.abierta !== false;
    var el = $("qa-estado");
    var t = ab ? "🟢 Quiniela ABIERTA" : "🔒 Quiniela CERRADA";
    if (ab && DATA && DATA.cierre) {
      t += " · cuenta atrás hasta el " + new Date(DATA.cierre).toLocaleString("es-ES", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
    }
    el.textContent = t;
    el.className = "qa-estado " + (ab ? "abierta" : "cerrada");
    pintarCrono();
  }
  async function cambiarEstado(accion, pregunta, okMsg) {
    if (!confirm(pregunta)) return;
    var b1 = $("qa-abrir"), b2 = $("qa-cerrar-q");
    b1.disabled = true; b2.disabled = true;
    setMsg("qa-cierre-msg", "Guardando...");
    try {
      var r = await post({ action: accion });
      if (r.resultado === "ok") {
        DATA.abierta = r.abierta;
        DATA.cierre = r.abierta ? (r.cierre || null) : null;
        pintarEstado();
        setMsg("qa-cierre-msg", okMsg, "ok");
      } else {
        setMsg("qa-cierre-msg", r.error || "Error", "err");
      }
    } catch (e) {
      setMsg("qa-cierre-msg", "Error de conexión", "err");
    }
    b1.disabled = false; b2.disabled = false;
  }
  $("qa-abrir").onclick = function () {
    cambiarEstado("abrirQuiniela", "¿Abrir la quiniela? Los jugadores podrán enviar pronósticos y el cronómetro contará hasta la fecha del cronómetro (por defecto, el viernes a las 20:00).", "✅ Quiniela abierta");
  };
  $("qa-cerrar-q").onclick = function () {
    cambiarEstado("cerrarQuiniela", "¿Cerrar la quiniela? Nadie podrá enviar pronósticos hasta que la abras de nuevo.", "✅ Quiniela cerrada");
  };

  /* ---------- Fecha y hora del cronómetro ---------- */
  async function guardarCierre(ms, okMsg) {
    var b1 = $("qa-cierre-guardar"), b2 = $("qa-cierre-auto");
    b1.disabled = true; b2.disabled = true;
    setMsg("qa-crono-msg", "Guardando...");
    try {
      var r = await post({ action: "guardarCierre", cierre: ms });
      if (r.resultado === "ok") {
        DATA.abierta = r.abierta;
        DATA.cierre = r.abierta ? r.cierre : null;
        pintarEstado();
        setMsg("qa-crono-msg", r.abierta ? okMsg : "✅ Fecha guardada: se aplicará cuando abras la quiniela", "ok");
      } else setMsg("qa-crono-msg", r.error || "Error", "err");
    } catch (e) { setMsg("qa-crono-msg", "Error de conexión", "err"); }
    b1.disabled = false; b2.disabled = false;
  }
  $("qa-cierre-guardar").onclick = function () {
    var v = $("qa-cierre-fecha").value;
    if (!v) { setMsg("qa-crono-msg", "Elige primero una fecha y hora", "err"); return; }
    var ms = new Date(v).getTime();          // hora local del navegador
    if (!isFinite(ms)) { setMsg("qa-crono-msg", "Fecha no válida", "err"); return; }
    guardarCierre(ms, "✅ Cronómetro fijado");
  };
  $("qa-cierre-auto").onclick = function () {
    if (confirm("¿Quitar la fecha manual y volver al viernes 20:00?")) guardarCierre(null, "✅ Vuelve al automático (viernes 20:00)");
  };

  /* ---------- Boleto: casillas 1 X 2 y pleno al 15 ---------- */
  var plL = "", plV = "";   // marcador del pleno al 15 (0, 1, 2, M o "")

  function nombreEquipo(txt) {
    var s = String(txt == null ? "" : txt);
    var m = s.match(/^(.*?)\s*(\(.*)$/);
    var cont = document.createElement("span");
    cont.appendChild(document.createTextNode(m ? m[1] : s));
    if (m && m[2]) { var sm = document.createElement("small"); sm.textContent = " " + m[2]; cont.appendChild(sm); }
    return cont;
  }

  function nuevaCasilla(valor, activa) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "qa-cas" + (activa ? " on" : "");
    b.setAttribute("data-v", valor);
    b.textContent = valor;
    return b;
  }

  function actualizarContador() {
    var n = document.querySelectorAll("#qa-lista .qa-cas.on").length;
    $("qa-contador").textContent = "Marcados: " + n + "/14";
  }

  function actualizarPleno() {
    Array.prototype.forEach.call(document.querySelectorAll("#qa-pl-l .qa-cas"), function (b) {
      b.classList.toggle("on", b.getAttribute("data-v") === plL);
    });
    Array.prototype.forEach.call(document.querySelectorAll("#qa-pl-v .qa-cas"), function (b) {
      b.classList.toggle("on", b.getAttribute("data-v") === plV);
    });
    $("qa-pl-res").textContent = (plL || plV) ? "Resultado: " + (plL || "?") + " - " + (plV || "?") : "";
  }

  function pintarPartidos() {
    var lista = $("qa-lista");
    lista.innerHTML = "";
    var partidos = DATA.partidos || [];

    for (var i = 1; i <= 14; i++) {
      (function (i) {
      var p = partidos[i];
      if (!p) return;
      var fila = document.createElement("div");
      fila.className = "qa-fila";
      fila.setAttribute("data-idx", String(i - 1));

      var num = document.createElement("div");
      num.className = "qa-num";
      num.textContent = String(p[0] || i);

      var eq = document.createElement("div");
      eq.className = "qa-eq";
      eq.appendChild(nombreEquipo(p[1]));
      var vs = document.createElement("span");
      vs.className = "qa-vs"; vs.textContent = "—  VS  —";
      eq.appendChild(vs);
      eq.appendChild(nombreEquipo(p[2]));

      var grp = document.createElement("div");
      grp.className = "qa-cas-grp";
      var actual = limpiaRes(p[3]);
      ["1", "X", "2"].forEach(function (v) {
        var c = nuevaCasilla(v, v === actual);
        c.onclick = function () {
          var yaOn = c.classList.contains("on");
          Array.prototype.forEach.call(grp.querySelectorAll(".qa-cas"), function (x) { x.classList.remove("on"); });
          if (!yaOn) c.classList.add("on");
          actualizarContador();
        };
        grp.appendChild(c);
      });

      fila.appendChild(num);
      fila.appendChild(eq);
      fila.appendChild(grp);
      lista.appendChild(fila);
      })(i);
    }
    actualizarContador();

    var p15 = partidos[15];
    var caja = $("qa-pleno");
    if (p15) {
      caja.style.display = "block";
      $("qa-pleno-label").textContent = p15[1] + " vs " + p15[2];
      var marc = limpiaPleno(p15[3]).split("-");
      plL = marc[0] || ""; plV = marc[1] || "";
      [["qa-pl-l", p15[1], "L"], ["qa-pl-v", p15[2], "V"]].forEach(function (cfg) {
        var cont = $(cfg[0]);
        cont.innerHTML = "";
        var tit = document.createElement("div");
        tit.textContent = String(cfg[1]).replace(/\s*\(.*$/, "");
        cont.appendChild(tit);
        var g = document.createElement("div");
        g.className = "qa-cas-grp";
        ["0", "1", "2", "M"].forEach(function (v) {
          var c = nuevaCasilla(v, false);
          c.onclick = function () {
            if (cfg[2] === "L") plL = (plL === v) ? "" : v; else plV = (plV === v) ? "" : v;
            actualizarPleno();
          };
          g.appendChild(c);
        });
        cont.appendChild(g);
      });
      actualizarPleno();
    } else {
      plL = ""; plV = "";
      caja.style.display = "none";
    }
  }

  $("qa-borrar").onclick = function () {
    Array.prototype.forEach.call(document.querySelectorAll("#qa-lista .qa-cas.on"), function (b) { b.classList.remove("on"); });
    plL = ""; plV = "";
    actualizarPleno(); actualizarContador();
    setMsg("qa-res-msg", "");
  };

  /* ---------- Rotar usuario especial ---------- */
  $("qa-rotar").onclick = async function () {
    if (!confirm("¿Elegir un nuevo usuario especial al azar?")) return;
    var btn = $("qa-rotar");
    btn.disabled = true;
    setMsg("qa-rotar-msg", "Sorteando...");
    try {
      var r = await post({ action: "rotarEspecial" });
      if (r.resultado === "ok") {
        DATA.usuarioEspecial = r.usuarioEspecial;
        pintarEspecial();
        setMsg("qa-rotar-msg", "Nuevo usuario especial: " + r.usuarioEspecial, "ok");
        window.dispatchEvent(new CustomEvent("quiniela:especial", { detail: { usuario: r.usuarioEspecial } }));
      } else {
        setMsg("qa-rotar-msg", r.error || "Error", "err");
      }
    } catch (e) {
      setMsg("qa-rotar-msg", "Error de conexión", "err");
    }
    btn.disabled = false;
  };

  /* ---------- Guardar resultados ---------- */
  $("qa-guardar").onclick = async function () {
    var resultados = [];
    for (var i = 0; i < 14; i++) resultados.push("");
    Array.prototype.forEach.call(document.querySelectorAll("#qa-lista .qa-fila"), function (f) {
      var on = f.querySelector(".qa-cas.on");
      resultados[parseInt(f.getAttribute("data-idx"), 10)] = on ? on.getAttribute("data-v") : "";
    });
    var p15 = "";
    if ($("qa-pleno").style.display !== "none") {
      if (plL && plV) p15 = plL + "-" + plV;
      else if (plL || plV) { setMsg("qa-res-msg", "En el pleno al 15 marca los dos equipos (o ninguno)", "err"); return; }
    }

    var btn = $("qa-guardar");
    btn.disabled = true;
    setMsg("qa-res-msg", "Guardando...");
    try {
      var r = await post({ action: "guardarResultados", resultados: resultados, p15: p15 });
      if (r.resultado === "ok") {
        setMsg("qa-res-msg", "✅ Resultados guardados", "ok");
        leerDatos().then(function (d2) { DATA = d2; }).catch(function () {});
      } else {
        setMsg("qa-res-msg", r.error || "Error", "err");
      }
    } catch (e) {
      setMsg("qa-res-msg", "Error de conexión", "err");
    }
    btn.disabled = false;
  };


  /* ---------- Editar apuestas de un jugador ---------- */
  var EJ = { orig: "", picks: [], e8: [], plL: "", plV: "" };
  var EJ_NUEVO = "__nuevo__";

  function filaJugador(nombre) {
    var f = null;
    ((DATA && DATA.pronosticos) || []).slice(1).forEach(function (x) {
      if (!f && String(x[0]).trim().toLowerCase() === String(nombre).trim().toLowerCase()) f = x;
    });
    return f;
  }
  function pintarJugadores(elegir) {
    var sel = $("qa-ej-sel");
    sel.innerHTML = "";
    function op(v, t) { var o = document.createElement("option"); o.value = v; o.textContent = t; sel.appendChild(o); }
    op("", "— ¿Qué jugador echó la quiniela? —");
    var nombres = [];
    ((DATA && DATA.pronosticos) || []).slice(1).forEach(function (f) {
      var n = String(f[0] == null ? "" : f[0]).trim();
      if (n && n.toLowerCase() !== "nombre") nombres.push(n);
    });
    nombres.sort(function (a, b) { return a.localeCompare(b, "es"); });
    nombres.forEach(function (n) { op(n, n); });
    op(EJ_NUEVO, "➕ Nuevo jugador");
    sel.value = elegir || "";
    $("qa-ej-e8-activo").checked = !!(DATA && DATA.elige8);
  }
  function cerrarEditorJugador() {
    $("qa-ej-editor").style.display = "none";
    $("qa-ej-sel").value = "";
  }
  function contarEJ() {
    var n = 0;
    EJ.picks.forEach(function (v) { if (v) n++; });
    $("qa-ej-contador").textContent = "Marcados: " + n + "/14" + (DATA && DATA.elige8 ? " · E8: " + EJ.e8.length + "/8" : "");
  }
  function pintarPlenoEJ() {
    Array.prototype.forEach.call(document.querySelectorAll("#qa-ej-pl-l .qa-cas"), function (b) { b.classList.toggle("on", b.getAttribute("data-v") === EJ.plL); });
    Array.prototype.forEach.call(document.querySelectorAll("#qa-ej-pl-v .qa-cas"), function (b) { b.classList.toggle("on", b.getAttribute("data-v") === EJ.plV); });
    $("qa-ej-pl-res").textContent = (EJ.plL || EJ.plV) ? "Pleno: " + (EJ.plL || "?") + " - " + (EJ.plV || "?") : "";
  }
  function pintarFilasEJ() {
    var partidos = (DATA && DATA.partidos) || [];
    var lista = $("qa-ej-lista");
    lista.innerHTML = "";
    for (var k = 1; k <= 14; k++) {
      (function (k) {
        var p = partidos[k];
        if (!p) return;
        var f = document.createElement("div"); f.className = "qa-fila";
        var num = document.createElement("div"); num.className = "qa-num"; num.textContent = String(p[0] || k);
        var eq = document.createElement("div"); eq.className = "qa-eq";
        eq.appendChild(nombreEquipo(p[1]));
        var vs = document.createElement("span"); vs.className = "qa-vs"; vs.textContent = "—  VS  —"; eq.appendChild(vs);
        eq.appendChild(nombreEquipo(p[2]));
        var grp = document.createElement("div"); grp.className = "qa-cas-grp";
        ["1", "X", "2"].forEach(function (v) {
          var c = nuevaCasilla(v, EJ.picks[k - 1] === v);
          c.onclick = function () {
            var yaOn = EJ.picks[k - 1] === v;
            EJ.picks[k - 1] = yaOn ? "" : v;
            Array.prototype.forEach.call(grp.querySelectorAll(".qa-cas:not(.qa-e8)"), function (x) { x.classList.toggle("on", x.getAttribute("data-v") === EJ.picks[k - 1]); });
            contarEJ();
          };
          grp.appendChild(c);
        });
        if (DATA && DATA.elige8) {
          var e = nuevaCasilla("E8", EJ.e8.indexOf(k) >= 0);
          e.className += " qa-e8"; e.title = "Elige 8"; e.style.fontSize = "13px";
          e.onclick = function () {
            var ix = EJ.e8.indexOf(k);
            if (ix >= 0) EJ.e8.splice(ix, 1); else EJ.e8.push(k);
            e.classList.toggle("on", ix < 0);
            contarEJ();
          };
          grp.appendChild(e);
        }
        f.appendChild(num); f.appendChild(eq); f.appendChild(grp);
        lista.appendChild(f);
      })(k);
    }
    contarEJ();
  }
  function abrirEditorJugador(nombre) {
    var fila = nombre ? filaJugador(nombre) : null;
    EJ.orig = fila ? String(fila[0]).trim() : "";
    $("qa-ej-nombre").value = EJ.orig;
    EJ.picks = [];
    for (var i = 1; i <= 14; i++) EJ.picks.push(fila ? limpiaRes(fila[i]) : "");
    EJ.e8 = fila ? String(fila[16] == null ? "" : fila[16]).split(/[\s,;]+/).map(Number).filter(function (n) { return n >= 1 && n <= 14; }) : [];
    var pl = (fila ? limpiaPleno(fila[15]) : "").split("-");
    EJ.plL = pl[0] || ""; EJ.plV = pl[1] || "";

    var partidos = (DATA && DATA.partidos) || [];
    pintarFilasEJ();

    var p15 = partidos[15];
    var caja = $("qa-ej-pleno");
    if (p15) {
      caja.style.display = "block";
      $("qa-ej-pleno-label").textContent = p15[1] + " vs " + p15[2];
      [["qa-ej-pl-l", p15[1], "L"], ["qa-ej-pl-v", p15[2], "V"]].forEach(function (cfg) {
        var cont = $(cfg[0]); cont.innerHTML = "";
        var tit = document.createElement("div"); tit.textContent = String(cfg[1]).replace(/\s*\(.*$/, ""); cont.appendChild(tit);
        var g = document.createElement("div"); g.className = "qa-cas-grp";
        ["0", "1", "2", "M"].forEach(function (v) {
          var c = nuevaCasilla(v, false);
          c.onclick = function () {
            if (cfg[2] === "L") EJ.plL = (EJ.plL === v) ? "" : v; else EJ.plV = (EJ.plV === v) ? "" : v;
            pintarPlenoEJ();
          };
          g.appendChild(c);
        });
        cont.appendChild(g);
      });
      pintarPlenoEJ();
    } else {
      caja.style.display = "none";
    }
    $("qa-ej-eliminar").style.display = EJ.orig ? "block" : "none";
    $("qa-ej-editor").style.display = "block";
    setMsg("qa-ej-msg", "");
  }

  $("qa-ej-e8-activo").onchange = async function () {
    var chk = this, activo = chk.checked;
    chk.disabled = true;
    setMsg("qa-ej-e8-msg", "Guardando...");
    try {
      var r = await post({ action: "guardarElige8", activo: activo });
      if (r.resultado === "ok") {
        DATA.elige8 = r.elige8;
        if ($("qa-ej-editor").style.display !== "none") pintarFilasEJ();   // conserva lo que llevas marcado
        setMsg("qa-ej-e8-msg", r.elige8 ? "✅ Elige 8 activado: ya puedes marcar las casillas E8" : "✅ Elige 8 desactivado", "ok");
      } else { chk.checked = !activo; setMsg("qa-ej-e8-msg", r.error || "Error", "err"); }
    } catch (e) { chk.checked = !activo; setMsg("qa-ej-e8-msg", "Error de conexión", "err"); }
    chk.disabled = false;
  };

  $("qa-ej-abrir").onclick = function () {
    var v = $("qa-ej-sel").value;
    if (!v) { setMsg("qa-ej-msg", "Elige primero un jugador (o «Nuevo jugador»)", "err"); return; }
    if (!(DATA && DATA.partidos && DATA.partidos.length > 15)) { setMsg("qa-ej-msg", "Primero importa los partidos", "err"); return; }
    abrirEditorJugador(v === EJ_NUEVO ? "" : v);
  };
  $("qa-ej-sel").onchange = function () { if ($("qa-ej-editor").style.display !== "none") $("qa-ej-abrir").click(); };
  $("qa-ej-cancelar").onclick = function () { cerrarEditorJugador(); setMsg("qa-ej-msg", ""); };
  $("qa-ej-borrar-marcas").onclick = function () {
    EJ.picks = EJ.picks.map(function () { return ""; });
    EJ.e8 = [];
    EJ.plL = ""; EJ.plV = "";
    Array.prototype.forEach.call(document.querySelectorAll("#qa-ej-lista .qa-cas.on"), function (b) { b.classList.remove("on"); });
    pintarPlenoEJ(); contarEJ();
  };

  async function refrescarTrasEditar(elegir) {
    DATA = await leerDatos();
    pintarJugadores(elegir); pintarGlobal();
    if (typeof pintarHistorial === "function") { pintarHistorial(); }
  }

  $("qa-ej-guardar").onclick = async function () {
    var nombre = $("qa-ej-nombre").value.trim();
    if (!nombre) { setMsg("qa-ej-msg", "Escribe el nombre del jugador", "err"); return; }
    var p15 = "";
    if (EJ.plL && EJ.plV) p15 = EJ.plL + "-" + EJ.plV;
    else if (EJ.plL || EJ.plV) { setMsg("qa-ej-msg", "En el pleno al 15 marca los dos equipos (o ninguno)", "err"); return; }
    var btn = $("qa-ej-guardar");
    btn.disabled = true;
    setMsg("qa-ej-msg", "Guardando...");
    try {
      var r = await post({ action: "guardarJugador", original: EJ.orig, nombre: nombre, picks: EJ.picks, p15: p15, e8: (DATA && DATA.elige8) ? EJ.e8 : undefined });
      if (r.resultado === "ok") {
        EJ.orig = nombre;
        await refrescarTrasEditar(nombre);
        $("qa-ej-eliminar").style.display = "block";
        setMsg("qa-ej-msg", "✅ Jugador guardado: " + nombre, "ok");
      } else setMsg("qa-ej-msg", r.error || "Error", "err");
    } catch (e) { setMsg("qa-ej-msg", "Error de conexión", "err"); }
    btn.disabled = false;
  };

  $("qa-ej-eliminar").onclick = async function () {
    if (!EJ.orig) return;
    if (!confirm("¿Borrar a «" + EJ.orig + "» y todas sus apuestas? No se puede deshacer.")) return;
    var btn = $("qa-ej-eliminar");
    btn.disabled = true;
    setMsg("qa-ej-msg", "Borrando...");
    try {
      var r = await post({ action: "borrarJugador", nombre: EJ.orig });
      if (r.resultado === "ok") {
        var borrado = EJ.orig;
        await refrescarTrasEditar("");
        cerrarEditorJugador();
        setMsg("qa-ej-msg", "✅ Jugador borrado: " + borrado, "ok");
      } else setMsg("qa-ej-msg", r.error || "Error", "err");
    } catch (e) { setMsg("qa-ej-msg", "Error de conexión", "err"); }
    btn.disabled = false;
  };

  /* ---------- Importar Excel / texto pegado ---------- */
  var IMP = null;

  function cargarXLSX() {
    return new Promise(function (ok, ko) {
      if (window.XLSX) return ok();
      var s = document.createElement("script");
      s.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
      s.onload = ok;
      s.onerror = function () { ko(new Error("No se pudo cargar el lector de Excel")); };
      document.head.appendChild(s);
    });
  }
  function sinTildes(t) { return String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); }
  // «Nombre» es la cabecera de las hojas, nunca un jugador
  function esCabecera(v) { return sinTildes(v == null ? "" : v) === "nombre"; }
  function filasHoja(wb, nombre) {
    var n = wb.SheetNames.filter(function (x) { return sinTildes(x) === nombre; })[0];
    return n ? XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "" }) : null;
  }
  function filasPartidos(filas) {
    var out = [];
    filas.forEach(function (r) {
      var n = Number(String(r[0]).trim());
      if (!isFinite(n) || n % 1 !== 0 || n < 1 || n > 15 || String(r[0]).trim() === "") return;
      var f = r.slice(0, 11); while (f.length < 11) f.push("");
      out[n] = f;
    });
    var res = [];
    for (var i = 1; i <= 15; i++) {
      if (!out[i]) throw new Error("Falta el partido con ID " + i + " (hacen falta los IDs 1 a 15)");
      res.push(out[i]);
    }
    return res;
  }
  function filasPronosticos(filas) {
    return filas.filter(function (r) { var n = String(r[0] == null ? "" : r[0]).trim(); return n && !esCabecera(n); })
      .map(function (r) { var f = r.slice(0, 17); while (f.length < 17) f.push(""); return f; });
  }
  function filasGlobal(filas) {
    return filas.filter(function (r) { var n = String(r[0] == null ? "" : r[0]).trim(); return n && !esCabecera(n); })
      .map(function (r) { return [r[0], r[1]]; });
  }

  async function leerEntrada() {
    var file = $("qa-imp-file").files && $("qa-imp-file").files[0];
    var texto = $("qa-imp-text").value;
    if (file) {
      await cargarXLSX();
      var buf = await file.arrayBuffer();
      var wb = XLSX.read(buf, { type: "array" });
      var out = {};
      var hp = filasHoja(wb, "partidos");
      if (!hp) {
        hp = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: "" });
      }
      out.partidos = filasPartidos(hp);
      var pr = filasHoja(wb, "pronosticos"); if (pr) out.pronosticos = filasPronosticos(pr);
      var gl = filasHoja(wb, "global");      if (gl) out.global = filasGlobal(gl);
      return out;
    }
    if (texto.trim()) {
      var filas = texto.split(/\r?\n/).filter(function (l) { return l.trim(); }).map(function (l) { return l.split("\t"); });
      return { partidos: filasPartidos(filas) };
    }
    throw new Error("Sube un archivo o pega las celdas de Excel");
  }

  function celda(tag, txt) { var e = document.createElement(tag); e.textContent = txt; return e; }
  function pintarPreview(imp) {
    var cont = $("qa-imp-preview");
    cont.innerHTML = "";
    var t = document.createElement("table");
    var tr = document.createElement("tr");
    ["ID", "Local", "Visitante", "Res.", "Hora", "1", "X", "2", "Análisis / Pronóstico", "E8"].forEach(function (h) { tr.appendChild(celda("th", h)); });
    t.appendChild(tr);
    imp.partidos.forEach(function (r) {
      var row = document.createElement("tr");
      [r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[9] || r[8], r[10]].forEach(function (v) { row.appendChild(celda("td", v == null ? "" : String(v))); });
      t.appendChild(row);
    });
    cont.appendChild(t);
  }
  function resumenImp(imp) {
    var t = "15 partidos";
    if (imp.pronosticos) t += " · " + imp.pronosticos.length + " jugadores con sus apuestas";
    if (imp.global) t += " · clasificación global (" + imp.global.length + ")";
    return t;
  }

  $("qa-imp-prev").onclick = async function () {
    setMsg("qa-imp-msg", "Leyendo...");
    try {
      IMP = await leerEntrada();
      pintarPreview(IMP);
      setMsg("qa-imp-msg", "Listo para importar: " + resumenImp(IMP), "ok");
    } catch (e) { IMP = null; $("qa-imp-preview").innerHTML = ""; setMsg("qa-imp-msg", e.message, "err"); }
  };

  $("qa-imp-go").onclick = async function () {
    var btn = $("qa-imp-go");
    btn.disabled = true;
    setMsg("qa-imp-msg", "Leyendo...");
    try {
      IMP = await leerEntrada();
      pintarPreview(IMP);
      var aviso = "Se van a sustituir los partidos" + (IMP.pronosticos ? ", las apuestas de los jugadores" : "") + (IMP.global ? " y la clasificación global" : "") +
        ($("qa-imp-vaciar").checked && !IMP.pronosticos ? " y se vaciarán las apuestas" : "") + ". ¿Continuar?";
      if (!confirm(aviso)) { setMsg("qa-imp-msg", "Cancelado"); btn.disabled = false; return; }
      setMsg("qa-imp-msg", "Importando...");
      var r = await post({ action: "importar", partidos: IMP.partidos, pronosticos: IMP.pronosticos, global: IMP.global, vaciar: $("qa-imp-vaciar").checked });
      if (r.resultado === "ok") {
        DATA = await leerDatos();
        pintarEstado(); pintarEspecial(); pintarPartidos(); pintarPremios(); pintarGlobal(); pintarHistorial(); pintarJugadores(); pintarEquipos();
        $("qa-imp-file").value = ""; $("qa-imp-text").value = "";
        setMsg("qa-imp-msg", "✅ Importado: " + r.partidos + " partidos y " + r.jugadores + " jugadores. Recuerda pulsar «Abrir quiniela» cuando quieras que se pueda jugar.", "ok");
      } else setMsg("qa-imp-msg", r.error || "Error", "err");
    } catch (e) { setMsg("qa-imp-msg", e.message || "Error", "err"); }
    btn.disabled = false;
  };

  /* ---------- Premios ---------- */
  function pintarPremios() {
    var cont = $("qa-premios");
    cont.innerHTML = "";
    var esc = (DATA && DATA.escrutinio) || [];
    for (var i = 1; i < esc.length; i++) {
      var lab = document.createElement("div"); lab.textContent = esc[i][0] + " (" + esc[i][1] + ")";
      var inp = document.createElement("input");
      inp.type = "text"; inp.setAttribute("data-i", String(i - 1)); inp.value = esc[i][2] || 0;
      cont.appendChild(lab); cont.appendChild(inp);
    }
  }
  $("qa-premios-go").onclick = async function () {
    var vals = [];
    Array.prototype.forEach.call(document.querySelectorAll("#qa-premios input"), function (i) { vals[parseInt(i.getAttribute("data-i"), 10)] = i.value; });
    var btn = $("qa-premios-go");
    btn.disabled = true;
    setMsg("qa-premios-msg", "Guardando...");
    try {
      var r = await post({ action: "guardarPremios", premios: vals });
      setMsg("qa-premios-msg", r.resultado === "ok" ? "✅ Premios guardados" : (r.error || "Error"), r.resultado === "ok" ? "ok" : "err");
    } catch (e) { setMsg("qa-premios-msg", "Error de conexión", "err"); }
    btn.disabled = false;
  };

  /* ---------- Victorias totales (global.html) ---------- */
  function pintarGlobal() {
    var cont = $("qa-glob");
    cont.innerHTML = "";
    var mapa = {}, orden = [];
    function add(n, v) {
      n = String(n == null ? "" : n).trim();
      if (n && !esCabecera(n) && !(n in mapa)) { mapa[n] = v; orden.push(n); }
    }
    ((DATA && DATA.global) || []).slice(1).forEach(function (f) { add(f[0], Math.max(0, Math.floor(Number(f[1]) || 0))); });
    ((DATA && DATA.pronosticos) || []).slice(1).forEach(function (f) { add(f[0], 0); });
    orden.forEach(function (n) {
      var fila = document.createElement("div"); fila.className = "qa-gl";
      var lab = document.createElement("div"); lab.textContent = n;
      var inp = document.createElement("input"); inp.type = "text"; inp.setAttribute("inputmode", "numeric"); inp.value = mapa[n]; inp.setAttribute("data-n", n);
      function cambia(delta) { inp.value = Math.max(0, (parseInt(inp.value, 10) || 0) + delta); }
      var menos = document.createElement("button"); menos.type = "button"; menos.className = "qa-mas qa-sec"; menos.textContent = "−"; menos.onclick = function () { cambia(-1); };
      var mas = document.createElement("button"); mas.type = "button"; mas.className = "qa-mas"; mas.textContent = "+"; mas.onclick = function () { cambia(1); };
      fila.appendChild(lab); fila.appendChild(menos); fila.appendChild(inp); fila.appendChild(mas);
      cont.appendChild(fila);
    });
  }
  $("qa-glob-go").onclick = async function () {
    // Solo jugadores: la cabecera la añade el servidor (antes se enviaba aquí y se guardaba como un jugador «Nombre»)
    var filas = [];
    Array.prototype.forEach.call(document.querySelectorAll("#qa-glob input"), function (i) { filas.push([i.getAttribute("data-n"), Math.max(0, parseInt(i.value, 10) || 0)]); });
    var btn = $("qa-glob-go");
    btn.disabled = true;
    setMsg("qa-glob-msg", "Guardando...");
    try {
      var r = await post({ action: "guardarGlobal", global: filas });
      if (r.resultado === "ok") { DATA.global = [["Nombre", "Aciertos"]].concat(filas); setMsg("qa-glob-msg", "✅ Victorias guardadas", "ok"); }
      else setMsg("qa-glob-msg", r.error || "Error", "err");
    } catch (e) { setMsg("qa-glob-msg", "Error de conexión", "err"); }
    btn.disabled = false;
  };

  /* ---------- Histórico de jornadas (aciertos + importe cobrado) ---------- */
  function aNum(v) { return Number(String(v).replace(",", ".")) || 0; }
  function fmtEur(n) { return n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €"; }

  function mejorAciertos() {
    var m = 0;
    ((DATA && DATA.clasificacion) || []).slice(1).forEach(function (f) { m = Math.max(m, Number(f[1]) || 0); });
    return m;
  }
  function premiosActuales() {
    var s = 0, e = (DATA && DATA.escrutinio) || [];
    for (var i = 1; i < e.length; i++) s += Number(e[i][2]) || 0;
    return s;
  }

  function temporadasLista() {
    return (DATA && DATA.temporadas && DATA.temporadas.length) ? DATA.temporadas : ["2025-2026", "2026-2027"];
  }
  function temporadaActiva() { return (DATA && DATA.temporadaActiva) || "2026-2027"; }
  function totalHistorial() {
    var t = 0, n = 0;
    Array.prototype.forEach.call(document.querySelectorAll("#qa-hist .qa-hj[data-fila]"), function (f) {
      t += aNum(f.querySelector(".qa-hj-i").value); n++;
    });
    $("qa-hist-tot").textContent = "Total acumulado (todas las temporadas): " + fmtEur(t) + " · " + n + (n === 1 ? " jornada" : " jornadas");
  }
  function filaHistorial(h, temp) {
    var f = document.createElement("div");
    f.className = "qa-hj"; f.setAttribute("data-fila", "1"); f.setAttribute("data-temp", temp);
    var j = document.createElement("input"); j.type = "text"; j.className = "qa-hj-j"; j.value = h.j || ""; j.placeholder = "Jornada";
    var a = document.createElement("input"); a.type = "text"; a.className = "qa-hj-a"; a.setAttribute("inputmode", "numeric"); a.value = h.aciertos;
    var i = document.createElement("input"); i.type = "text"; i.className = "qa-hj-i"; i.setAttribute("inputmode", "decimal"); i.value = String(h.importe).replace(".", ",");
    i.oninput = totalHistorial;
    var x = document.createElement("button"); x.type = "button"; x.className = "qa-mas qa-rojo"; x.textContent = "✕";
    x.onclick = function () { f.remove(); totalHistorial(); };
    f.appendChild(j); f.appendChild(a); f.appendChild(i); f.appendChild(x);
    return f;
  }
  function pintarHistorial() {
    var cont = $("qa-hist");
    cont.innerHTML = "";
    var hist = (DATA && DATA.historial) || [];
    var activa = temporadaActiva();
    temporadasLista().forEach(function (t) {
      var tit = document.createElement("div"); tit.className = "qa-hj-temp";
      tit.textContent = "Temporada " + t + (t === activa ? " (activa)" : "");
      cont.appendChild(tit);
      var cab = document.createElement("div"); cab.className = "qa-hj";
      ["Jornada", "Aciert.", "Cobrado €", ""].forEach(function (x) { var d = document.createElement("div"); d.className = "qa-hj-cab"; d.textContent = x; cab.appendChild(d); });
      cont.appendChild(cab);
      var caja = document.createElement("div");
      hist.filter(function (h) { return (h.temp || activa) === t; })
        .forEach(function (h) { caja.appendChild(filaHistorial(h, t)); });
      cont.appendChild(caja);
      var add = document.createElement("button");
      add.type = "button"; add.className = "qa-sec";
      add.textContent = "➕ Añadir jornada a " + t;
      add.onclick = function () {
        var n = caja.children.length + 1;
        var esActiva = t === activa;
        caja.appendChild(filaHistorial({
          j: "Jornada " + n,
          aciertos: esActiva ? mejorAciertos() : 0,
          importe: esActiva ? Math.round(premiosActuales() * 100) / 100 : 0
        }, t));
        totalHistorial();
      };
      cont.appendChild(add);
    });
    totalHistorial();
  }
  $("qa-hist-go").onclick = async function () {
    var filas = [];
    Array.prototype.forEach.call(document.querySelectorAll("#qa-hist .qa-hj[data-fila]"), function (f) {
      filas.push({
        j: f.querySelector(".qa-hj-j").value,
        temp: f.getAttribute("data-temp"),
        aciertos: parseInt(f.querySelector(".qa-hj-a").value, 10) || 0,
        importe: aNum(f.querySelector(".qa-hj-i").value)
      });
    });
    var btn = $("qa-hist-go");
    btn.disabled = true;
    setMsg("qa-hist-msg", "Guardando...");
    try {
      var r = await post({ action: "guardarHistorial", historial: filas });
      if (r.resultado === "ok") { DATA.historial = filas; setMsg("qa-hist-msg", "✅ Histórico guardado", "ok"); }
      else setMsg("qa-hist-msg", r.error || "Error", "err");
    } catch (e) { setMsg("qa-hist-msg", "Error de conexión", "err"); }
    btn.disabled = false;
  };

  /* ---------- Nombres de los equipos ---------- */
  function pintarEquipos() {
    var cont = $("qa-eq-lista");
    cont.innerHTML = "";
    var partidos = (DATA && DATA.partidos) || [];
    for (var i = 1; i <= 15; i++) {
      var p = partidos[i];
      if (!p) continue;
      var fila = document.createElement("div"); fila.className = "qa-eqrow";
      var num = document.createElement("div"); num.className = "qa-num"; num.textContent = String(i);
      var l = document.createElement("input"); l.type = "text"; l.value = p[1] || ""; l.setAttribute("data-i", String(i - 1)); l.setAttribute("data-c", "0"); l.placeholder = "Local";
      var v = document.createElement("input"); v.type = "text"; v.value = p[2] || ""; v.setAttribute("data-i", String(i - 1)); v.setAttribute("data-c", "1"); v.placeholder = "Visitante";
      fila.appendChild(num); fila.appendChild(l); fila.appendChild(v);
      cont.appendChild(fila);
    }
  }
  $("qa-eq-go").onclick = async function () {
    var equipos = [];
    Array.prototype.forEach.call(document.querySelectorAll("#qa-eq-lista input"), function (inp) {
      var i = parseInt(inp.getAttribute("data-i"), 10), c = parseInt(inp.getAttribute("data-c"), 10);
      (equipos[i] = equipos[i] || ["", ""])[c] = inp.value.trim();
    });
    var btn = $("qa-eq-go");
    btn.disabled = true;
    setMsg("qa-eq-msg", "Guardando...");
    try {
      var r = await post({ action: "guardarEquipos", equipos: equipos });
      if (r.resultado === "ok") {
        DATA = await leerDatos();
        pintarPartidos(); pintarJugadores();
        setMsg("qa-eq-msg", "✅ Nombres guardados", "ok");
      } else setMsg("qa-eq-msg", r.error || "Error", "err");
    } catch (e) { setMsg("qa-eq-msg", "Error de conexión", "err"); }
    btn.disabled = false;
  };
})();