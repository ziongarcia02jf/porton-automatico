"""
Porton Automatico Levadizo - Servidor Web para pruebas en tiempo real
TP Sistemas Digitales I

Ejecuta:  python server.py
Luego abri en el navegador:  http://localhost:8000
"""

import json
import threading
import time
from http.server import HTTPServer, BaseHTTPRequestHandler

# ============================================================================
# LOGICA DEL PORTON (misma que el TP de Sistemas Digitales)
# ============================================================================

PIN_R_OPEN = 2
PIN_R_CLOSE = 3
PIN_M_OPEN = 4
PIN_M_CLOSE = 5
PIN_SENSOR = 6
PIN_L_OPEN = 7
PIN_L_CLOSE = 8

PIN_M_UP = 9
PIN_M_DOWN = 10
PIN_LED = 11

NOMBRE_ESTADO = {
    0: "REPOSO_CERRADO",
    1: "ABIENDO",
    2: "ABIERTO",
    3: "CERRANDO",
    4: "EMERGENCIA",
}

ESTADO_CODIGO = {v: k for k, v in NOMBRE_ESTADO.items()}


class Simulado:
    def __init__(self):
        self.entradas = {
            PIN_R_OPEN: 0, PIN_R_CLOSE: 0,
            PIN_M_OPEN: 0, PIN_M_CLOSE: 0,
            PIN_SENSOR: 0, PIN_L_OPEN: 0, PIN_L_CLOSE: 1,
        }
        self.salidas = {PIN_M_UP: 0, PIN_M_DOWN: 0, PIN_LED: 0}

    def leer_entrada(self, pin):
        return self.entradas.get(pin, 0)

    def escribir_salida(self, pin, valor):
        self.salidas[pin] = int(valor)

    def set_entrada(self, pin, valor):
        self.entradas[pin] = int(valor)


class Porton:
    REPOSO_CERRADO = 0
    ABIENDO = 1
    ABIERTO = 2
    CERRANDO = 3
    EMERGENCIA = 4

    def __init__(self, hw):
        self.hw = hw
        self.estado = self.REPOSO_CERRADO
        self.lock = threading.Lock()
        self.log = []
        self._agregar_log("Sistema iniciado. Porton cerrado.")

    def _agregar_log(self, mensaje):
        ts = time.strftime("%H:%M:%S")
        self.log.insert(0, f"[{ts}] {mensaje}")
        if len(self.log) > 100:
            self.log = self.log[:100]

    def ciclo(self):
        with self.lock:
            r_open = self.hw.leer_entrada(PIN_R_OPEN)
            r_close = self.hw.leer_entrada(PIN_R_CLOSE)
            m_open = self.hw.leer_entrada(PIN_M_OPEN)
            m_close = self.hw.leer_entrada(PIN_M_CLOSE)
            sensor = self.hw.leer_entrada(PIN_SENSOR)
            l_open = self.hw.leer_entrada(PIN_L_OPEN)
            l_close = self.hw.leer_entrada(PIN_L_CLOSE)

            pedir_abrir = r_open or m_open
            pedir_cerrar = r_close or m_close

            m_up = 0
            m_down = 0
            led = 0
            accion = ""

            if self.estado == self.REPOSO_CERRADO:
                led = 0
                if pedir_abrir and not l_open:
                    self.estado = self.ABIENDO
                    accion = "Se solicito apertura -> ABIENDO"
                    self._agregar_log(accion)

            elif self.estado == self.ABIENDO:
                m_up = 1
                led = 1
                accion = "Motor SUBIR activado"
                if l_open:
                    self.estado = self.ABIERTO
                    m_up = 0
                    led = 0
                    accion = "Llego al tope superior -> ABIERTO"
                    self._agregar_log(accion)
                elif sensor:
                    # Seguridad opcional al abrir
                    pass

            elif self.estado == self.ABIERTO:
                led = 0
                if pedir_cerrar and not sensor and not l_close:
                    self.estado = self.CERRANDO
                    accion = "Se solicito cierre -> CERRANDO"
                    self._agregar_log(accion)
                elif sensor:
                    led = 1  # advertencia

            elif self.estado == self.CERRANDO:
                m_down = 1
                led = 1
                accion = "Motor BAJAR activado"
                if l_close:
                    self.estado = self.REPOSO_CERRADO
                    m_down = 0
                    led = 0
                    accion = "Llego al tope inferior -> REPOSO_CERRADO"
                    self._agregar_log(accion)
                elif sensor:
                    self.estado = self.EMERGENCIA
                    m_down = 0
                    accion = "VEHICULO DETECTADO -> EMERGENCIA (anti-aplastamiento)"
                    self._agregar_log(accion)

            elif self.estado == self.EMERGENCIA:
                m_up = 1
                led = 1
                accion = "Motor SUBIR (inversion de emergencia)"
                if not sensor:
                    self.estado = self.ABIENDO
                    accion = "Vehiculo retiro -> reanudando apertura"
                    self._agregar_log(accion)
                elif l_open:
                    self.estado = self.ABIERTO
                    m_up = 0
                    led = 0
                    accion = "Llego al tope superior -> ABIERTO"
                    self._agregar_log(accion)

            # Escribir salidas
            self.hw.escribir_salida(PIN_M_UP, m_up)
            self.hw.escribir_salida(PIN_M_DOWN, m_down)
            self.hw.escribir_salida(PIN_LED, led)

            return {
                "estado": self.estado,
                "estado_nombre": NOMBRE_ESTADO[self.estado],
                "m_up": m_up,
                "m_down": m_down,
                "led": led,
                "sensor": sensor,
                "l_open": l_open,
                "l_close": l_close,
                "accion": accion,
            }

    def comando(self, accion):
        with self.lock:
            if accion == "abrir_remoto":
                self.hw.set_entrada(PIN_R_OPEN, 1)
                self._agregar_log("Boton REMOTO ABRIR presionado")
            elif accion == "cerrar_remoto":
                self.hw.set_entrada(PIN_R_CLOSE, 1)
                self._agregar_log("Boton REMOTO CERRAR presionado")
            elif accion == "abrir_manual":
                self.hw.set_entrada(PIN_M_OPEN, 1)
                self._agregar_log("Boton MANUAL ABRIR presionado")
            elif accion == "cerrar_manual":
                self.hw.set_entrada(PIN_M_CLOSE, 1)
                self._agregar_log("Boton MANUAL CERRAR presionado")
            elif accion == "toggle_sensor":
                actual = self.hw.leer_entrada(PIN_SENSOR)
                nuevo = 1 if actual == 0 else 0
                self.hw.set_entrada(PIN_SENSOR, nuevo)
                txt = "ACTIVADO (vehiculo detectado)" if nuevo else "DESACTIVADO"
                self._agregar_log(f"Sensor de garaje: {txt}")
            elif accion == "reset":
                self.hw.entradas = {
                    PIN_R_OPEN: 0, PIN_R_CLOSE: 0,
                    PIN_M_OPEN: 0, PIN_M_CLOSE: 0,
                    PIN_SENSOR: 0, PIN_L_OPEN: 0, PIN_L_CLOSE: 1,
                }
                self.estado = self.REPOSO_CERRADO
                self._agregar_log("SISTEMA REINICIADO")


# Instancia global
hw = Simulado()
porton = Porton(hw)


# Hilo de movimiento continuo (simula que el motor avanza solos cuando esta en movimiento)
def bucle_movimiento():
    while True:
        time.sleep(0.35)  # cada 350ms avanza un paso
        porton.ciclo()


threading.Thread(target=bucle_movimiento, daemon=True).start()


# ============================================================================
# SERVIDOR WEB
# ============================================================================

class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # Silenciar logs de acceso por defecto
        pass

    def _send_json(self, data, code=200):
        body = json.dumps(data).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/" or self.path == "/index.html":
            self.serve_file("static/index.html", "text/html")
        elif self.path == "/style.css":
            self.serve_file("static/style.css", "text/css")
        elif self.path == "/app.js":
            self.serve_file("static/app.js", "application/javascript")
        elif self.path == "/api/estado":
            res = porton.ciclo()
            self._send_json(res)
        elif self.path == "/api/log":
            self._send_json({"log": porton.log})
        else:
            self._send_json({"error": "not found"}, 404)

    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length)
        try:
            data = json.loads(body) if body else {}
        except Exception:
            data = {}

        if self.path == "/api/comando":
            accion = data.get("accion", "")
            porton.comando(accion)
            # Ejecutar ciclo inmediato para que reaccione rapido
            porton.ciclo()
            self._send_json({"ok": True, "accion": accion})
        elif self.path == "/api/reset":
            porton.comando("reset")
            self._send_json({"ok": True})
        else:
            self._send_json({"error": "not found"}, 404)

    def serve_file(self, ruta_relativa, content_type):
        import os
        # Ruta relativa al directorio donde esta server.py
        base_dir = os.path.dirname(os.path.abspath(__file__))
        ruta = os.path.join(base_dir, ruta_relativa)
        try:
            with open(ruta, "r", encoding="utf-8") as f:
                contenido = f.read().encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", content_type + "; charset=utf-8")
            self.send_header("Content-Length", str(len(contenido)))
            self.end_headers()
            self.wfile.write(contenido)
        except FileNotFoundError:
            self._send_json({"error": "archivo no encontrado"}, 404)


if __name__ == "__main__":
    servidor = HTTPServer(("0.0.0.0", 8000), Handler)
    print("=" * 55)
    print("  PORTON AUTOMATICO - SERVIDOR WEB")
    print("=" * 55)
    print("  Abri en el navegador:  http://localhost:8000")
    print("  Presiona Ctrl+C para detener")
    print("=" * 55)
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")
        servidor.server_close()