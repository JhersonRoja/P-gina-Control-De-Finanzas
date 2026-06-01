// ===================== ESTADO =====================
let datos = {
  movimientos: [],
  meta: 0,
  reportes: {}
};

let tipoModal = "ingreso";
let filtroActivo = "todos";
let myChart = null;
let chartCat = null;
let searchTerm = "";
let modalIdEditar = null;
let confirmAccionPendiente = null;
let confirmIdMovimiento = null;

// ===================== INIT =====================
document.addEventListener("DOMContentLoaded", () => {
  cargarDatos();
  mostrarFecha();
  setupNav();
  setupFiltros();
  setupSearch();
  actualizarTodo();
});

function mostrarFecha() {
  const f = new Date().toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
  document.getElementById("fecha-hoy").textContent = f.charAt(0).toUpperCase() + f.slice(1);
}

// ===================== LOCAL STORAGE =====================
function cargarDatos() {
  const raw = localStorage.getItem("misfinanzas_v2");
  if (raw) {
    try { datos = JSON.parse(raw); } catch(e) {}
  }
  if (!datos.movimientos) datos.movimientos = [];
  if (!datos.meta) datos.meta = 0;
  if (!datos.reportes) datos.reportes = {};
}

function guardarDatos() {
  localStorage.setItem("misfinanzas_v2", JSON.stringify(datos));
}

// ===================== NAVEGACIÓN =====================
function setupNav() {
  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      switchTab(btn.dataset.tab);
    });
  });
}

function switchTab(tab) {
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
  document.querySelectorAll(".tab-content").forEach(t => t.classList.remove("active"));

  const btn = document.querySelector(`.nav-btn[data-tab="${tab}"]`);
  const content = document.getElementById(`tab-${tab}`);
  if (btn) btn.classList.add("active");
  if (content) content.classList.add("active");

  const titles = {
    dashboard: "Panel Principal",
    movimientos: "Movimientos",
    meta: "Meta de Ahorro",
    grafica: "Gráficas",
    reportes: "Panel de Reportes"
  };
  document.querySelector(".topbar-title").textContent = titles[tab] || "Panel";

  if (tab === "grafica") renderGraficas();
  if (tab === "reportes") inicializarReportes();
}

// ===================== FILTROS =====================
function setupFiltros() {
  document.querySelectorAll(".filtro-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filtro-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      filtroActivo = btn.dataset.filtro;
      renderListaTodos();
    });
  });
}

// ===================== BÚSQUEDA =====================
function setupSearch() {
  const searchInput = document.getElementById("search-input");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      searchTerm = e.target.value.toLowerCase();
      renderListaTodos();
    });
  }
}

// ===================== CALCULOS =====================
function getSaldo() {
  return datos.movimientos.reduce((acc, m) => m.tipo === "ingreso" ? acc + m.valor : acc - m.valor, 0);
}

function getTotalIngresos() {
  return datos.movimientos.filter(m => m.tipo === "ingreso").reduce((a, b) => a + b.valor, 0);
}

function getTotalGastos() {
  return datos.movimientos.filter(m => m.tipo === "gasto").reduce((a, b) => a + b.valor, 0);
}

function getSemanaNeta() {
  const ahora = new Date();
  const inicioSemana = new Date(ahora);
  inicioSemana.setDate(ahora.getDate() - ahora.getDay());
  inicioSemana.setHours(0, 0, 0, 0);

  return datos.movimientos
    .filter(m => new Date(m.timestamp) >= inicioSemana)
    .reduce((acc, m) => m.tipo === "ingreso" ? acc + m.valor : acc - m.valor, 0);
}

// ===================== FORMATO =====================
function formatCOP(valor) {
  return new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(valor);
}

function formatNumero(valor) {
  return new Intl.NumberFormat("es-CO").format(valor);
}

// ===================== ACTUALIZAR UI =====================
function actualizarTodo() {
  const saldo = getSaldo();
  const ingresos = getTotalIngresos();
  const gastos = getTotalGastos();
  const semana = getSemanaNeta();

  // Cards
  document.getElementById("card-saldo").textContent = formatCOP(saldo);
  document.getElementById("card-saldo").className = "card-value " + (saldo >= 0 ? "green" : "red");
  document.getElementById("card-saldo-sub").textContent = datos.movimientos.length > 0
    ? `${datos.movimientos.length} movimiento${datos.movimientos.length !== 1 ? "s" : ""}`
    : "Sin movimientos aún";

  document.getElementById("card-ingresos").textContent = formatCOP(ingresos);
  document.getElementById("card-ing-count").textContent = `${datos.movimientos.filter(m => m.tipo === "ingreso").length} registros`;

  document.getElementById("card-gastos").textContent = formatCOP(gastos);
  document.getElementById("card-gas-count").textContent = `${datos.movimientos.filter(m => m.tipo === "gasto").length} registros`;

  document.getElementById("card-semana").textContent = formatCOP(semana);
  document.getElementById("card-semana").className = "card-value " + (semana >= 0 ? "cyan" : "red");

  // Alerta
  const alerta = document.getElementById("alerta-gasto");
  if (ingresos > 0 && gastos / ingresos > 0.8) {
    alerta.style.display = "block";
  } else {
    alerta.style.display = "none";
  }

  // Barras
  const total = ingresos + gastos;
  const pctIng = total > 0 ? Math.round((ingresos / total) * 100) : 0;
  const pctGas = total > 0 ? Math.round((gastos / total) * 100) : 0;
  document.getElementById("bar-ingresos").style.width = pctIng + "%";
  document.getElementById("bar-gastos").style.width = pctGas + "%";
  document.getElementById("pct-ingresos").textContent = pctIng + "%";
  document.getElementById("pct-gastos").textContent = pctGas + "%";

  // Listas
  renderListaReciente();
  renderListaTodos();

  // Meta
  actualizarMeta();
}

// ===================== RENDER LISTAS =====================
const catEmojis = {
  comida: "🍔", transporte: "🚌", entretenimiento: "🎮",
  salud: "💊", ropa: "👕", servicios: "💡", otros: "📦", ingreso: "💵"
};

function crearMovItem(m) {
  const div = document.createElement("div");
  div.className = "mov-item";
  const emoji = m.tipo === "ingreso" ? "💵" : (catEmojis[m.categoria] || "📦");
  const valorStr = (m.tipo === "ingreso" ? "+" : "−") + formatCOP(m.valor);
  const claseValor = m.tipo === "ingreso" ? "green" : "red";
  
  let catLabel = "";
  if (m.tipo === "gasto") {
    const catName = m.categoria === "otros" ? (m.subcategoria || "Otros") : m.categoria;
    catLabel = `<span class="mov-cat">${catEmojis[m.categoria] || "📦"} ${catName}</span>`;
  }
  
  const notaHtml = m.nota ? `<div class="mov-nota">📌 ${m.nota}</div>` : "";
  const editBtn = m.tipo === "gasto" ? `<button class="mov-del" style="color: var(--cyan);" onclick="editarMovimiento('${m.id}')">✏ editar</button>` : "";

  div.innerHTML = `
    <div class="mov-emoji">${emoji}</div>
    <div class="mov-info">
      <div class="mov-desc">${m.descripcion}</div>
      <div class="mov-meta">${m.fecha}</div>
      ${notaHtml}
    </div>
    <div class="mov-right">
      <div class="mov-valor ${claseValor}">${valorStr}</div>
      ${catLabel}
      <button class="mov-del" onclick="abrirConfirmar('${m.id}')">✕ eliminar</button>
      ${editBtn}
    </div>
  `;
  return div;
}

function renderListaReciente() {
  const lista = document.getElementById("lista-reciente");
  lista.innerHTML = "";
  const recientes = [...datos.movimientos].reverse().slice(0, 5);

  if (recientes.length === 0) {
    lista.innerHTML = `<div class="empty-state"><div class="empty-icon">🪙</div><p>Aún no hay movimientos.<br>¡Registra tu primer sueldo!</p></div>`;
    return;
  }
  recientes.forEach(m => lista.appendChild(crearMovItem(m)));
}

function renderListaTodos() {
  const lista = document.getElementById("lista-todos");
  lista.innerHTML = "";
  let movs = [...datos.movimientos].reverse();

  if (filtroActivo !== "todos") {
    movs = movs.filter(m => m.tipo === filtroActivo);
  }

  if (searchTerm) {
    movs = movs.filter(m => m.descripcion.toLowerCase().includes(searchTerm) || (m.nota && m.nota.toLowerCase().includes(searchTerm)));
  }

  if (movs.length === 0) {
    lista.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div><p>Sin movimientos para mostrar.</p></div>`;
    return;
  }
  movs.forEach(m => lista.appendChild(crearMovItem(m)));
}

// ===================== CONFIRMAR ELIMINAR =====================
function abrirConfirmar(id) {
  confirmIdMovimiento = id;
  confirmAccionPendiente = "eliminar";
  document.getElementById("confirma-titulo").textContent = "Eliminar Movimiento";
  document.getElementById("confirma-msg").textContent = "¿Estás seguro de que deseas eliminar este movimiento? No se puede deshacer.";
  document.getElementById("confirma-btn").textContent = "Eliminar";
  document.getElementById("confirma-overlay").classList.add("open");
}

function cerrarConfirma() {
  document.getElementById("confirma-overlay").classList.remove("open");
  confirmIdMovimiento = null;
  confirmAccionPendiente = null;
}

function confirmarAccion() {
  if (confirmAccionPendiente === "eliminar" && confirmIdMovimiento) {
    datos.movimientos = datos.movimientos.filter(m => m.id !== confirmIdMovimiento);
    guardarDatos();
    actualizarTodo();
  } else if (confirmAccionPendiente === "limpiar") {
    datos.movimientos = [];
    datos.meta = 0;
    guardarDatos();
    actualizarTodo();
    document.getElementById("meta-valor").value = "";
  }
  cerrarConfirma();
}

function limpiarConfirmar() {
  confirmAccionPendiente = "limpiar";
  document.getElementById("confirma-titulo").textContent = "Limpiar Todos los Datos";
  document.getElementById("confirma-msg").textContent = "Esto eliminará TODOS tus movimientos y metas. ¿Estás completamente seguro?";
  document.getElementById("confirma-btn").textContent = "Sí, Limpiar Todo";
  document.getElementById("confirma-overlay").classList.add("open");
}

// ===================== ELIMINAR =====================
function eliminarMovimiento(id) {
  // Esta función ya no se usa directamente, ahora usa abrirConfirmar
  abrirConfirmar(id);
}

// ===================== META =====================
function guardarMeta() {
  const val = parseFloat(document.getElementById("meta-valor").value);
  if (!val || val <= 0) return;
  datos.meta = val;
  guardarDatos();
  actualizarMeta();
}

function actualizarMeta() {
  if (!datos.meta || datos.meta === 0) return;
  const saldo = getSaldo();
  const pct = Math.min(Math.round((saldo / datos.meta) * 100), 100);

  document.getElementById("meta-fill").style.width = pct + "%";
  document.getElementById("meta-pct-text").textContent = pct + "%";
  document.getElementById("meta-actual").textContent = formatCOP(Math.max(saldo, 0)) + " ahorrado";
  document.getElementById("meta-objetivo").textContent = "Meta: " + formatCOP(datos.meta);
  document.getElementById("meta-valor").value = datos.meta;

  let msg = "";
  if (pct >= 100) msg = "🎉 ¡Felicitaciones! Alcanzaste tu meta de ahorro. ¡Excelente disciplina!";
  else if (pct >= 75) msg = `🔥 ¡Casi llegas! Te faltan ${formatCOP(datos.meta - saldo)} para tu meta.`;
  else if (pct >= 50) msg = `💪 Vas a mitad de camino. Sigue así, te faltan ${formatCOP(datos.meta - saldo)}.`;
  else if (pct > 0) msg = `🚀 Recién arrancando. Tienes ${formatCOP(datos.meta - saldo)} por ahorrar todavía.`;
  else msg = `⚠️ Tu saldo actual no contribuye a la meta. Controla los gastos.`;

  document.getElementById("meta-mensaje").textContent = msg;
}

// ===================== GRAFICAS =====================
function renderGraficas() {
  const ingresos = getTotalIngresos();
  const gastos = getTotalGastos();
  const saldo = getSaldo();

  // Gráfica principal: barras
  const ctxMain = document.getElementById("myChart").getContext("2d");
  if (myChart) myChart.destroy();
  myChart = new Chart(ctxMain, {
    type: "bar",
    data: {
      labels: ["Ingresos Totales", "Gastos Totales", "Saldo Actual"],
      datasets: [{
        label: "COP",
        data: [ingresos, gastos, Math.max(saldo, 0)],
        backgroundColor: ["rgba(0,245,160,0.7)", "rgba(255,77,109,0.7)", "rgba(56,189,248,0.7)"],
        borderColor: ["#00f5a0", "#ff4d6d", "#38bdf8"],
        borderWidth: 2,
        borderRadius: 8,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => " " + formatCOP(ctx.raw)
          }
        }
      },
      scales: {
        x: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.04)" } },
        y: { ticks: { color: "#94a3b8", callback: v => "$" + formatNumero(v) }, grid: { color: "rgba(255,255,255,0.04)" } }
      }
    }
  });

  // Gráfica por categoría (donut)
  const gastosMov = datos.movimientos.filter(m => m.tipo === "gasto");
  const catTotals = {};
  gastosMov.forEach(m => {
    const cat = m.categoria || "otros";
    catTotals[cat] = (catTotals[cat] || 0) + m.valor;
  });
  const catLabels = Object.keys(catTotals);
  const catValues = Object.values(catTotals);
  const catColors = ["#00f5a0","#ff4d6d","#38bdf8","#fbbf24","#a78bfa","#f97316","#ec4899"];

  const ctxCat = document.getElementById("chartCat").getContext("2d");
  if (chartCat) chartCat.destroy();

  if (catLabels.length === 0) {
    ctxCat.font = "14px Space Grotesk";
    ctxCat.fillStyle = "#475569";
    ctxCat.textAlign = "center";
    ctxCat.fillText("Sin gastos registrados aún", ctxCat.canvas.width / 2, 80);
    return;
  }

  chartCat = new Chart(ctxCat, {
    type: "doughnut",
    data: {
      labels: catLabels.map(c => catEmojis[c] + " " + c),
      datasets: [{
        data: catValues,
        backgroundColor: catColors.slice(0, catLabels.length),
        borderColor: "#0d1220",
        borderWidth: 3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: { position: "bottom", labels: { color: "#94a3b8", padding: 16, font: { family: "Space Grotesk", size: 13 } } },
        tooltip: { callbacks: { label: (ctx) => " " + formatCOP(ctx.raw) } }
      }
    }
  });
}

// ===================== MODAL =====================
function abrirModal(tipo) {
  modalIdEditar = null;
  tipoModal = tipo;
  document.getElementById("modal-titulo").textContent = tipo === "ingreso" ? "💵 Ingresar Sueldo" : "🛒 Registrar Gasto";
  document.getElementById("modal-valor").value = "";
  document.getElementById("modal-desc").value = "";
  document.getElementById("modal-nota").value = "";
  document.getElementById("modal-id").value = "";
  
  if (tipo === "gasto") {
    document.getElementById("modal-valor").placeholder = "Ej: 15000";
    document.getElementById("modal-desc").placeholder = "Ej: Almuerzo, bus, recarga...";
    document.getElementById("modal-nota").placeholder = "Ej: Lo pagué en efectivo";
  } else {
    document.getElementById("modal-valor").placeholder = "Ej: 80000";
    document.getElementById("modal-desc").placeholder = "Ej: Sueldo del martes";
    document.getElementById("modal-nota").placeholder = "Ej: Me lo pagaron en efectivo";
  }

  const catSelect = document.getElementById("modal-cat");
  const catLabel = document.getElementById("label-categoria");
  const otrosInput = document.getElementById("modal-otros");
  const otrosLabel = document.getElementById("label-otros");
  if (tipo === "gasto") {
    catSelect.style.display = "block";
    catLabel.style.display = "block";
    catSelect.value = "otros";
    otrosInput.style.display = "none";
    otrosLabel.style.display = "none";
    otrosInput.value = "";
  } else {
    catSelect.style.display = "none";
    catLabel.style.display = "none";
    otrosInput.style.display = "none";
    otrosLabel.style.display = "none";
  }
  
  catSelect.addEventListener("change", () => {
    if (catSelect.value === "otros") {
      otrosInput.style.display = "block";
      otrosLabel.style.display = "block";
      otrosInput.focus();
    } else {
      otrosInput.style.display = "none";
      otrosLabel.style.display = "none";
    }
  });

  const btnConfirm = document.getElementById("btn-confirm");
  btnConfirm.className = "btn-confirm " + tipo;
  btnConfirm.textContent = tipo === "ingreso" ? "Confirmar Ingreso" : "Confirmar Gasto";

  document.getElementById("modal-overlay").classList.add("open");
  setTimeout(() => document.getElementById("modal-valor").focus(), 100);
}

function editarMovimiento(id) {
  const mov = datos.movimientos.find(m => m.id === id);
  if (!mov || mov.tipo === "ingreso") return;

  modalIdEditar = id;
  tipoModal = "gasto";
  document.getElementById("modal-titulo").textContent = "✏️ Editar Gasto";
  document.getElementById("modal-valor").value = mov.valor;
  document.getElementById("modal-desc").value = mov.descripcion;
  document.getElementById("modal-nota").value = mov.nota || "";
  document.getElementById("modal-id").value = id;

  const catSelect = document.getElementById("modal-cat");
  const catLabel = document.getElementById("label-categoria");
  const otrosInput = document.getElementById("modal-otros");
  const otrosLabel = document.getElementById("label-otros");
  catSelect.style.display = "block";
  catLabel.style.display = "block";
  catSelect.value = mov.categoria || "otros";
  
  if (mov.categoria === "otros") {
    otrosInput.style.display = "block";
    otrosLabel.style.display = "block";
    otrosInput.value = mov.subcategoria || "";
  } else {
    otrosInput.style.display = "none";
    otrosLabel.style.display = "none";
  }
  
  catSelect.addEventListener("change", () => {
    if (catSelect.value === "otros") {
      otrosInput.style.display = "block";
      otrosLabel.style.display = "block";
      otrosInput.focus();
    } else {
      otrosInput.style.display = "none";
      otrosLabel.style.display = "none";
    }
  });

  const btnConfirm = document.getElementById("btn-confirm");
  btnConfirm.className = "btn-confirm gasto";
  btnConfirm.textContent = "Guardar Cambios";

  document.getElementById("modal-overlay").classList.add("open");
  setTimeout(() => document.getElementById("modal-valor").focus(), 100);
}

function cerrarModal(event) {
  if (event && event.target !== document.getElementById("modal-overlay")) return;
  document.getElementById("modal-overlay").classList.remove("open");
}

function confirmarModal() {
  const valorRaw = document.getElementById("modal-valor").value;
  const valor = parseFloat(valorRaw);
  if (!valor || valor <= 0) {
    document.getElementById("modal-valor").style.borderColor = "#ff4d6d";
    setTimeout(() => document.getElementById("modal-valor").style.borderColor = "", 1500);
    return;
  }

  const desc = document.getElementById("modal-desc").value.trim() || (tipoModal === "ingreso" ? "Sueldo del día" : "Gasto");
  const nota = document.getElementById("modal-nota").value.trim();
  const cat = tipoModal === "gasto" ? document.getElementById("modal-cat").value : null;
  const subcat = document.getElementById("modal-otros").value.trim() || "";
  const idEditar = document.getElementById("modal-id").value;

  if (idEditar && modalIdEditar) {
    // Editar movimiento existente
    const idx = datos.movimientos.findIndex(m => m.id === idEditar);
    if (idx !== -1) {
      datos.movimientos[idx].valor = valor;
      datos.movimientos[idx].descripcion = desc;
      datos.movimientos[idx].nota = nota;
      datos.movimientos[idx].categoria = cat;
      datos.movimientos[idx].subcategoria = subcat;
    }
  } else {
    // Crear nuevo movimiento
    const mov = {
      id: Date.now().toString(),
      tipo: tipoModal,
      valor,
      descripcion: desc,
      nota,
      categoria: cat,
      subcategoria: subcat,
      fecha: new Date().toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" }),
      timestamp: new Date().toISOString()
    };
    datos.movimientos.push(mov);
  }

  guardarDatos();
  actualizarTodo();

  document.getElementById("modal-overlay").classList.remove("open");
  modalIdEditar = null;
}

// Enter para confirmar en modal
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && document.getElementById("modal-overlay").classList.contains("open")) {
    confirmarModal();
  }
  if (e.key === "Escape") {
    document.getElementById("modal-overlay").classList.remove("open");
  }
});

// ===================== REPORTES =====================
function inicializarReportes() {
  const select = document.getElementById("report-mes");
  select.innerHTML = "";
  
  // Obtener todos los meses con movimientos
  const meses = new Set();
  datos.movimientos.forEach(m => {
    const date = new Date(m.timestamp);
    const key = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
    meses.add(key);
  });
  
  // Agregar mes actual si hay movimientos
  const ahora = new Date();
  const mesActual = ahora.getFullYear() + "-" + String(ahora.getMonth() + 1).padStart(2, "0");
  meses.add(mesActual);
  
  // Ordenar descendente
  const mesesOrdenados = Array.from(meses).sort().reverse();
  
  if (mesesOrdenados.length === 0) {
    select.innerHTML = "<option>Sin datos</option>";
    return;
  }
  
  mesesOrdenados.forEach(mes => {
    const [year, month] = mes.split("-");
    const fecha = new Date(year, parseInt(month) - 1);
    const label = fecha.toLocaleDateString("es-CO", { month: "long", year: "numeric" });
    const option = document.createElement("option");
    option.value = mes;
    option.textContent = label.charAt(0).toUpperCase() + label.slice(1);
    select.appendChild(option);
  });
  
  if (mesesOrdenados.length > 0) {
    select.value = mesesOrdenados[0];
    cambiarReporte();
  }
}

function cambiarReporte() {
  const mesSel = document.getElementById("report-mes").value;
  if (!mesSel) return;
  
  const [año, mes] = mesSel.split("-");
  const movsMes = datos.movimientos.filter(m => {
    const date = new Date(m.timestamp);
    return date.getFullYear() === parseInt(año) && (date.getMonth() + 1) === parseInt(mes);
  });
  
  const ingresos = movsMes.filter(m => m.tipo === "ingreso").reduce((a, b) => a + b.valor, 0);
  const gastos = movsMes.filter(m => m.tipo === "gasto").reduce((a, b) => a + b.valor, 0);
  const neto = ingresos - gastos;
  
  // Calcular promedio diario
  const días = new Set(movsMes.map(m => new Date(m.timestamp).toDateString()));
  const promedioDiario = días.size > 0 ? Math.round(gastos / días.size) : 0;
  
  // Día con más gasto
  const gastosPorDía = {};
  movsMes.filter(m => m.tipo === "gasto").forEach(m => {
    const día = new Date(m.timestamp).toLocaleDateString("es-CO");
    gastosPorDía[día] = (gastosPorDía[día] || 0) + m.valor;
  });
  const díaMásGasto = Object.entries(gastosPorDía).sort((a, b) => b[1] - a[1])[0];
  
  // Categoría con más gasto
  const gastosPorCat = {};
  movsMes.filter(m => m.tipo === "gasto").forEach(m => {
    const cat = m.categoria === "otros" ? (m.subcategoria || "Otros") : m.categoria;
    gastosPorCat[cat] = (gastosPorCat[cat] || 0) + m.valor;
  });
  const catMásGasto = Object.entries(gastosPorCat).sort((a, b) => b[1] - a[1])[0];
  
  // Proyección mensual
  const hoy = new Date();
  const esMesActual = hoy.getFullYear() === parseInt(año) && (hoy.getMonth() + 1) === parseInt(mes);
  let proyección = 0;
  if (esMesActual) {
    const díaDelMes = hoy.getDate();
    const diasDelMes = new Date(parseInt(año), parseInt(mes), 0).getDate();
    proyección = Math.round((gastos / díaDelMes) * diasDelMes);
  }
  
  // Mensaje motivador
  const mensajeMotivador = generarMensajeMotivador(ingresos, gastos, neto);
  
  // Render
  const contenido = document.getElementById("reporte-contenido");
  contenido.innerHTML = `
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px;">
      <div style="background: rgba(0,245,160,0.1); border: 1px solid rgba(0,245,160,0.2); border-radius: 10px; padding: 16px;">
        <div style="font-size: 12px; color: #94a3b8; margin-bottom: 4px;">INGRESOS</div>
        <div style="font-size: 22px; font-weight: 600; color: #00f5a0;">${formatCOP(ingresos)}</div>
      </div>
      <div style="background: rgba(255,77,109,0.1); border: 1px solid rgba(255,77,109,0.2); border-radius: 10px; padding: 16px;">
        <div style="font-size: 12px; color: #94a3b8; margin-bottom: 4px;">GASTOS</div>
        <div style="font-size: 22px; font-weight: 600; color: #ff4d6d;">${formatCOP(gastos)}</div>
      </div>
      <div style="background: rgba(56,189,248,0.1); border: 1px solid rgba(56,189,248,0.2); border-radius: 10px; padding: 16px;">
        <div style="font-size: 12px; color: #94a3b8; margin-bottom: 4px;">NETO</div>
        <div style="font-size: 22px; font-weight: 600; color: #38bdf8;">${formatCOP(neto)}</div>
      </div>
      <div style="background: rgba(251,191,36,0.1); border: 1px solid rgba(251,191,36,0.2); border-radius: 10px; padding: 16px;">
        <div style="font-size: 12px; color: #94a3b8; margin-bottom: 4px;">PROMEDIO/DÍA</div>
        <div style="font-size: 22px; font-weight: 600; color: #fbbf24;">${formatCOP(promedioDiario)}</div>
      </div>
    </div>
    
    <div style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.07); border-radius: 10px; padding: 16px; margin-bottom: 16px;">
      <div style="font-size: 13px; color: #e2e8f0; margin-bottom: 8px;"><strong>📊 Estadísticas</strong></div>
      <div style="font-size: 13px; color: #94a3b8; line-height: 1.8;">
        <div>📅 Días con gasto: ${días.size}</div>
        ${díaMásGasto ? `<div>🔴 Día más gastador: ${díaMásGasto[0]} (${formatCOP(díaMásGasto[1])})</div>` : ""}
        ${catMásGasto ? `<div>📂 Categoría donde más gastaste: ${catMásGasto[0]} (${formatCOP(catMásGasto[1])})</div>` : ""}
        ${esMesActual ? `<div>📈 Proyección mensual: ${formatCOP(proyección)}</div>` : ""}
      </div>
    </div>
    
    <div style="background: rgba(0,245,160,0.05); border-left: 3px solid #00f5a0; padding: 16px; border-radius: 6px; margin-bottom: 20px;">
      <div style="font-size: 14px; color: #94a3b8; line-height: 1.6;">${mensajeMotivador}</div>
    </div>
    
    <div style="border-top: 1px solid rgba(255,255,255,0.07); padding-top: 16px;">
      <div style="font-size: 12px; color: #94a3b8; margin-bottom: 8px;"><strong>📋 Movimientos del mes</strong></div>
      <div id="movimientos-mes-list" style="display: flex; flex-direction: column; gap: 8px; max-height: 300px; overflow-y: auto;"></div>
    </div>
  `;
  
  // Render movimientos del mes
  const lista = document.getElementById("movimientos-mes-list");
  movsMes.reverse().forEach(m => {
    lista.appendChild(crearMovItem(m));
  });
}

function generarMensajeMotivador(ingresos, gastos, neto) {
  if (ingresos === 0) return "📝 Comienza a registrar tus movimientos para ver análisis.";
  
  const ratioGasto = gastos / ingresos;
  const gastosPorIngreso = (gastos / ingresos * 100).toFixed(0);
  
  if (ratioGasto < 0.3) {
    return `🌟 ¡Excelente control! Solo gastaste el ${gastosPorIngreso}% de tus ingresos. Vas muy bien, sigue así.`;
  } else if (ratioGasto < 0.5) {
    return `😊 Muy bien. Gastaste el ${gastosPorIngreso}% de tus ingresos. Buen balance financiero.`;
  } else if (ratioGasto < 0.7) {
    return `⚠️ Moderado. Gastaste el ${gastosPorIngreso}% de tus ingresos. Intenta reducir algunos gastos.`;
  } else if (ratioGasto < 0.9) {
    return `🚨 Atención. Gastaste el ${gastosPorIngreso}% de tus ingresos. Necesitas controlar mejor tus gastos.`;
  } else {
    return `🔴 Crítico. Gastaste el ${gastosPorIngreso}% de tus ingresos. Debes reducir significativamente tus gastos.`;
  }
}

// ===================== EXPORTAR PDF =====================
function exportarPDF() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const ingresos = getTotalIngresos();
  const gastos = getTotalGastos();
  const saldo = getSaldo();
  const hoy = new Date().toLocaleDateString("es-CO");

  // Fondo
  doc.setFillColor(13, 18, 32);
  doc.rect(0, 0, 210, 297, "F");

  // Encabezado
  doc.setFillColor(0, 245, 160);
  doc.rect(0, 0, 210, 28, "F");
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("MisFinanzas — Reporte", 14, 18);

  // Fecha
  doc.setFillColor(17, 24, 39);
  doc.rect(0, 28, 210, 14, "F");
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text("Generado el: " + hoy, 14, 38);

  // Resumen
  doc.setTextColor(0, 245, 160);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.text("Resumen", 14, 58);

  doc.setDrawColor(0, 245, 160);
  doc.line(14, 61, 196, 61);

  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(226, 232, 240);
  doc.text("Ingresos totales:", 14, 72);
  doc.setTextColor(0, 245, 160);
  doc.text(formatCOP(ingresos), 90, 72);

  doc.setTextColor(226, 232, 240);
  doc.text("Gastos totales:", 14, 82);
  doc.setTextColor(255, 77, 109);
  doc.text(formatCOP(gastos), 90, 82);

  doc.setTextColor(226, 232, 240);
  doc.text("Saldo actual:", 14, 92);
  doc.setTextColor(56, 189, 248);
  doc.text(formatCOP(saldo), 90, 92);

  if (datos.meta > 0) {
    doc.setTextColor(226, 232, 240);
    doc.text("Meta de ahorro:", 14, 102);
    doc.setTextColor(167, 139, 250);
    doc.text(formatCOP(datos.meta), 90, 102);
  }

  // Historial
  doc.setTextColor(0, 245, 160);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.text("Historial de movimientos", 14, 118);
  doc.setDrawColor(0, 245, 160);
  doc.line(14, 121, 196, 121);

  // Encabezados tabla
  doc.setFontSize(10);
  doc.setTextColor(148, 163, 184);
  doc.text("Fecha", 14, 131);
  doc.text("Descripción", 55, 131);
  doc.text("Categoría", 120, 131);
  doc.text("Valor", 170, 131);
  doc.setDrawColor(30, 58, 95);
  doc.line(14, 134, 196, 134);

  let y = 142;
  const movs = [...datos.movimientos].reverse();

  movs.forEach(m => {
    if (y > 275) {
      doc.addPage();
      doc.setFillColor(13, 18, 32);
      doc.rect(0, 0, 210, 297, "F");
      y = 20;
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(148, 163, 184);
    doc.text(m.fecha, 14, y);

    doc.setTextColor(226, 232, 240);
    const desc = m.descripcion.length > 28 ? m.descripcion.slice(0, 26) + "..." : m.descripcion;
    doc.text(desc, 55, y);

    doc.setTextColor(148, 163, 184);
    doc.text(m.categoria || (m.tipo === "ingreso" ? "ingreso" : "otros"), 120, y);

    if (m.tipo === "ingreso") {
      doc.setTextColor(0, 245, 160);
      doc.text("+" + formatCOP(m.valor), 170, y);
    } else {
      doc.setTextColor(255, 77, 109);
      doc.text("-" + formatCOP(m.valor), 170, y);
    }

    y += 9;
  });

  doc.save("MisFinanzas_" + hoy.replace(/\//g, "-") + ".pdf");
}