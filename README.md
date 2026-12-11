# 🚪 Portón Automático Levadizo — TP Sistemas Digitales I

Simulador web del portón automático levadizo con máquina de estados, controles remotos/manuales, sensor de garaje y anti-aplastamiento.

## Ver en vivo

https://ziongarcia02jf.github.io/porton-automatico/

*(Reemplazá por tu URL de GitHub Pages una vez publicada)*

## Cómo correrlo localmente

Opción A — Solo abrir el archivo:
```bash
cd porton_web
start static/index.html
```

Opción B — Con servidor Python (backend real):
```bash
cd porton_web
python server.py
# Luego: http://localhost:8000
```

## Funcionalidades

- Control remoto y manual (abrir / cerrar)
- Sensor de garaje (detecta vehículo)
- Finales de carrera (tope arriba / abajo)
- Emergencia anti-aplastamiento (invierte si hay vehículo al cerrar)
- Log de eventos en tiempo real
- Diseño profesional y responsive

## Arquitectura

- `static/index.html` — Interfaz
- `static/style.css` — Estilos
- `static/app.js` — Lógica del portón en JavaScript (máquina de estados)
- `server.py` — Servidor local opcional (Python)
