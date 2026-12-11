/**
 * Portón Automático Levadizo - Simulador Web
 * TP Sistemas Digitales I
 *
 * Corre totalmente en el navegador (JavaScript). No necesita backend.
 * Máquina de estados con posición real, fines de carrera automáticos y anti-aplastamiento.
 */

const ESTADOS = {
  REPOSO_CERRADO: 0,
  ABIENDO: 1,
  ABIERTO: 2,
  CERRANDO: 3,
  EMERGENCIA: 4,
};

const NOMBRE_ESTADO = {
  0: "REPOSO_CERRADO",
  1: "ABIENDO",
  2: "ABIERTO",
  3: "CERRANDO",
  4: "EMERGENCIA",
};

// Pines (simulados)
const PIN_R_OPEN = 2;
const PIN_R_CLOSE = 3;
const PIN_M_OPEN = 4;
const PIN_M_CLOSE = 5;
const PIN_SENSOR = 6;
const PIN_L_OPEN = 7;
const PIN_L_CLOSE = 8;

const PIN_M_UP = 9;
const PIN_M_DOWN = 10;
const PIN_LED = 11;

class PortonSimulado {
  constructor() {
    // Posición: 0 = completamente cerrado, 100 = completamente abierto
    this.posicion = 0;
    this.estado = ESTADOS.REPOSO_CERRADO;
    this.log = [];
    this.temporizador = null;
    this.velocidad = 5; // % por ciclo

    this.agregarLog("Sistema iniciado. Portón cerrado.");
  }

  agregarLog(mensaje) {
    const ts = new Date().toLocaleTimeString("es-ES", { hour12: false });
    this.log.unshift(`[${ts}] ${mensaje}`);
    if (this.log.length > 200) this.log.pop();
    window.dispatchEvent(new CustomEvent("log", { detail: this.log }));
  }

  // ---- Entradas / salidas ----
  leerEntrada(pin) {
    return this.entradas && this.entradas[pin] ? 1 : 0;
  }

  escribirSalida(pin, valor) {
    if (!this.salidas) this.salidas = {};
    this.salidas[pin] = valor ? 1 : 0;
  }

  setEntrada(pin, valor) {
    if (!this.entradas) this.entradas = {};
    this.entradas[pin] = valor ? 1 : 0;
  }

  limpiarEntradasPulsador() {
    // Los botones son pulsos: se leen una vez y se limpian
    if (!this.entradas) return;
    [PIN_R_OPEN, PIN_R_CLOSE, PIN_M_OPEN, PIN_M_CLOSE].forEach(p => {
      this.entradas[p] = 0;
    });
  }

  ciclo() {
    if (!this.entradas) this.entradas = {};
    if (!this.salidas) this.salidas = {};

    // Lectura de entradas (pulsos)
    const r_open = this.leerEntrada(PIN_R_OPEN);
    const r_close = this.leerEntrada(PIN_R_CLOSE);
    const m_open = this.leerEntrada(PIN_M_OPEN);
    const m_close = this.leerEntrada(PIN_M_CLOSE);
    const sensor = this.leerEntrada(PIN_SENSOR);

    // Fines de carrera derivados de la posición real
    const l_open = this.posicion >= 100 ? 1 : 0;
    const l_close = this.posicion <= 0 ? 1 : 0;

    // Limpiar pulsos de botón después de leerlos
    this.limpiarEntradasPulsador();

    const pedir_abrir = r_open || m_open;
    const pedir_cerrar = r_close || m_close;

    let m_up = 0, m_down = 0, led = 0, accion = "";

    switch (this.estado) {
      case ESTADOS.REPOSO_CERRADO:
        led = 0;
        if (pedir_abrir) {
          this.estado = ESTADOS.ABIENDO;
          accion = "Se solicitó apertura → ABIENDO";
          this.agregarLog(accion);
        }
        break;

      case ESTADOS.ABIENDO:
        m_up = 1;
        led = 1;
        accion = "Motor SUBIR activado";
        this.posicion = Math.min(100, this.posicion + this.velocidad);

        if (this.posicion >= 100) {
          this.estado = ESTADOS.ABIERTO;
          m_up = 0;
          led = 0;
          accion = "Llegó al tope superior → ABIERTO";
          this.agregarLog(accion);
        }
        break;

      case ESTADOS.ABIERTO:
        led = 0;
        if (pedir_cerrar && !sensor) {
          this.estado = ESTADOS.CERRANDO;
          accion = "Se solicitó cierre → CERRANDO";
          this.agregarLog(accion);
        } else if (sensor) {
          led = 1; // advertencia: hay vehículo
        }
        break;

      case ESTADOS.CERRANDO:
        m_down = 1;
        led = 1;
        accion = "Motor BAJAR activado";
        this.posicion = Math.max(0, this.posicion - this.velocidad);

        if (this.posicion <= 0) {
          this.estado = ESTADOS.REPOSO_CERRADO;
          m_down = 0;
          led = 0;
          accion = "Llegó al tope inferior → REPOSO_CERRADO";
          this.agregarLog(accion);
        } else if (sensor) {
          this.estado = ESTADOS.EMERGENCIA;
          m_down = 0;
          accion = "VEHÍCULO DETECTADO → EMERGENCIA (anti-aplastamiento)";
          this.agregarLog(accion);
        }
        break;

      case ESTADOS.EMERGENCIA:
        m_up = 1;
        led = 1;
        accion = "Motor SUBIR (inversión de emergencia)";
        this.posicion = Math.min(100, this.posicion + this.velocidad);

        if (!sensor) {
          this.estado = ESTADOS.ABIENDO;
          accion = "Vehículo retiró → reanudando apertura";
          this.agregarLog(accion);
        } else if (this.posicion >= 100) {
          this.estado = ESTADOS.ABIERTO;
          m_up = 0;
          led = 0;
          accion = "Llegó al tope superior → ABIERTO";
          this.agregarLog(accion);
        }
        break;
    }

    this.escribirSalida(PIN_M_UP, m_up);
    this.escribirSalida(PIN_M_DOWN, m_down);
    this.escribirSalida(PIN_LED, led);

    const estado = this.getEstado(l_open, l_close);
    window.dispatchEvent(new CustomEvent("estado", { detail: estado }));
    return estado;
  }

  getEstado(l_open, l_close) {
    return {
      estado: this.estado,
      estado_nombre: NOMBRE_ESTADO[this.estado],
      posicion: this.posicion,
      m_up: this.salidas[PIN_M_UP] || 0,
      m_down: this.salidas[PIN_M_DOWN] || 0,
      led: this.salidas[PIN_LED] || 0,
      sensor: this.leerEntrada(PIN_SENSOR),
      l_open: l_open,
      l_close: l_close,
    };
  }

  comando(accion) {
    switch (accion) {
      case "abrir_remoto":
        this.setEntrada(PIN_R_OPEN, 1);
        this.agregarLog("Botón REMOTO ABRIR presionado");
        break;
      case "cerrar_remoto":
        this.setEntrada(PIN_R_CLOSE, 1);
        this.agregarLog("Botón REMOTO CERRAR presionado");
        break;
      case "abrir_manual":
        this.setEntrada(PIN_M_OPEN, 1);
        this.agregarLog("Botón MANUAL ABRIR presionado");
        break;
      case "cerrar_manual":
        this.setEntrada(PIN_M_CLOSE, 1);
        this.agregarLog("Botón MANUAL CERRAR presionado");
        break;
      case "toggle_sensor": {
        const actual = this.leerEntrada(PIN_SENSOR);
        const nuevo = actual ? 0 : 1;
        if (!this.entradas) this.entradas = {};
        this.entradas[PIN_SENSOR] = nuevo;
        this.agregarLog(`Sensor de garaje: ${nuevo ? "ACTIVADO (vehículo detectado)" : "DESACTIVADO"}`);
        break;
      }
      case "reset":
        this.posicion = 0;
        this.estado = ESTADOS.REPOSO_CERRADO;
        this.entradas = {};
        this.salidas = {};
        this.agregarLog("SISTEMA REINICIADO");
        break;
    }
    setTimeout(() => this.ciclo(), 80);
    return this.getEstado(
      this.posicion >= 100 ? 1 : 0,
      this.posicion <= 0 ? 1 : 0
    );
  }

  iniciarBucle() {
    if (this.temporizador) clearInterval(this.temporizador);
    this.temporizador = setInterval(() => this.ciclo(), 300);
  }

  detenerBucle() {
    if (this.temporizador) clearInterval(this.temporizador);
  }
}

// ============================================================================
// UI
// ============================================================================

const porton = new PortonSimulado();
porton.iniciarBucle();

const els = {
  chipEstado: document.getElementById("chipEstado"),
  chipTexto: document.getElementById("chipTexto"),
  portonEl: document.getElementById("porton"),
  badgeSensor: document.getElementById("badgeSensor"),
  dotSensor: document.getElementById("dotSensor"),
  txtSensor: document.getElementById("txtSensor"),
  btnSensor: document.getElementById("btnSensor"),
  ledArriba: document.getElementById("ledArriba"),
  ledAbajo: document.getElementById("ledAbajo"),
  txtEstado: document.getElementById("txtEstado"),
  txtMotorUp: document.getElementById("txtMotorUp"),
  txtMotorDown: document.getElementById("txtMotorDown"),
  txtLed: document.getElementById("txtLed"),
  logContainer: document.getElementById("logContainer"),
};

function renderEstado(d) {
  const nombre = d.estado_nombre;

  // Chip de estado
  els.chipTexto.textContent = nombre;
  els.chipEstado.className = "status-chip";
  const dot = els.chipEstado.querySelector(".chip-dot");
  if (nombre === "ABIENDO" || nombre === "CERRANDO" || nombre === "EMERGENCIA") {
    els.chipEstado.classList.add("activo");
    dot.style.background = nombre === "EMERGENCIA" ? "#ef4444" : "#38bdf8";
  } else {
    dot.style.background = "#22c55e";
  }

  // Posición visual del portón (top: 28px techo + espacio hasta el suelo)
  const techo = 28;
  const suelo = 28;
  const altoDisponible = 220 - techo - suelo; // 164px
  const topPx = techo + altoDisponible * (1 - d.posicion / 100);
  els.portonEl.style.top = `${topPx}px`;
  els.portonEl.style.height = `${altoDisponible * (d.posicion / 100)}px`;

  // Clases de animación (opcional, para efectos)
  els.portonEl.className = "porton";
  if (nombre === "ABIENDO") els.portonEl.classList.add("abriendo");
  if (nombre === "CERRANDO") els.portonEl.classList.add("cerrando");

  // Sensor
  if (d.sensor) {
    els.badgeSensor.classList.add("activo");
    els.dotSensor.style.background = "#ef4444";
    els.txtSensor.textContent = "Sensor: VEHÍCULO";
    els.btnSensor.classList.add("activo");
    els.btnSensor.querySelector("span:last-child").textContent = "Sensor: Ocupado";
  } else {
    els.badgeSensor.classList.remove("activo");
    els.dotSensor.style.background = "#22c55e";
    els.txtSensor.textContent = "Sensor: Libre";
    els.btnSensor.classList.remove("activo");
    els.btnSensor.querySelector("span:last-child").textContent = "Sensor: Libre";
  }

  // Fines de carrera
  setLedDom(els.ledArriba, d.l_open);
  setLedDom(els.ledAbajo, d.l_close);

  // Estado técnico
  els.txtEstado.textContent = nombre;
  els.txtEstado.className = "valor " + (nombre === "REPOSO_CERRADO" || nombre === "ABIERTO" ? "inactivo" : "activo");
  setLedTextDom(els.txtMotorUp, d.m_up);
  setLedTextDom(els.txtMotorDown, d.m_down);
  setLedTextDom(els.txtLed, d.led);
}

function setLedDom(el, valor) {
  el.className = "led " + (valor ? "led-on" : "led-off");
}

function setLedTextDom(el, valor) {
  el.textContent = valor ? "ON" : "OFF";
  el.className = "valor led-ind " + (valor ? "activo" : "inactivo");
}

function renderLog(logs) {
  els.logContainer.innerHTML = "";
  if (!logs || logs.length === 0) {
    els.logContainer.innerHTML = '<div class="log-empty">Esperando eventos...</div>';
    return;
  }
  logs.forEach(item => {
    const div = document.createElement("div");
    div.className = "log-item";
    const tipo = item.includes("EMERGENCIA") || item.includes("VEHÍCULO") ? "warn" :
                 item.includes("iniciado") || item.includes("REINICIADO") ? "ok" : "";
    div.innerHTML = `<span class="log-time">${item.slice(1, 6)}</span><span class="log-texto ${tipo}">${escapeHtml(item)}</span>`;
    els.logContainer.appendChild(div);
  });
  els.logContainer.scrollTop = els.logContainer.scrollHeight;
}

function escapeHtml(t) {
  return t.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// Eventos del simulador
window.addEventListener("estado", (e) => renderEstado(e.detail));
window.addEventListener("log", (e) => renderLog(e.detail));

// Botones
document.querySelectorAll("[data-accion]").forEach(btn => {
  btn.addEventListener("click", () => {
    porton.comando(btn.getAttribute("data-accion"));
  });
});

// Inicial
renderEstado(porton.getEstado(
  porton.posicion >= 100 ? 1 : 0,
  porton.posicion <= 0 ? 1 : 0
));
renderLog(porton.log);