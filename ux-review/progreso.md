# Avance de las mejoras

Lo actualiza `/aplicar-mejoras` después de cada mejora. Estados (sección 8 de `matriz-dispositivos.md`): **Pendiente**, **Parcial**, **Hecho en simulación**, **Hecho**, **Hecho (falta X)** y **Pendiente en <repositorio>**.

Los informes anteriores (24 al 28 de noviembre) se retiraron el 2026-11-30 para empezar un análisis nuevo de toda la app; siguen en el historial de git.

## Análisis completo (`informes/2026-11-30-analisis-completo.md`)

| Mejora | Repositorio | Estado | Commit |
|---|---|---|---|
| X1 · Las actualizaciones no atascan la app | jellyfin-web + jellyfin-cosmic (publicación) | Hecho en simulación en jellyfin-web; publicación de jellyfin-cosmic: Pendiente en jellyfin-cosmic (celular, iPhone, computadora y tele simulados: un 404 del runtime muestra «Actualizando…» al instante y la app abre sola en 2.5–4.2 s; si sigue fallando, «No se pudo cargar la app» con el foco en Reintentar, que la recupera; sin fallos, ningún aviso; por HTTPS, una versión nueva del service worker espera y ofrece «Hay una versión nueva — Actualizar», no recarga sola y al elegirla recarga con la nueva; recorrido: fallosRed 0 y erroresConsola 0 en celular, computadora y tele; el script de publicación de este servidor ya copia primero lo nuevo, index.html al final y conserva lo viejo 7 días; falta publicar con la app abierta en AND, IOS, TVG y la PWA) | 8fd01ee6bc |
| X2 · Arranque ≤ 3 s y celular rápido | jellyfin-web | Parcial (arranque en frío hasta ver la portada, celular simulado ×4 y 4G: 9.7 → 7.1 s (parte 1) → ~8.0 s medido el 2026-11-30 con la misma carga en que la base daba 9.5 s; tele 6.4 → ~6.0 s; meta 3 s y 4 s ❌. Parte 2: el diccionario se pide desde index.html, la conexión con la sesión guardada empieza mientras cargan las pantallas, reproductores e inglés esperan a la primera pantalla, un solo tema. Probado: sesión vencida y sin sesión → inicio de sesión; idioma inglés elegido; reproducir apenas aparece el Inicio. Lighthouse oficial sin dato fiable: las dos corridas coincidieron con trabajo pesado en la PC (TBT 800–4151 ms). Lo que queda: ~2.4 MB de código antes de pintar (dividir el paquete principal) | 71ca6a3f05, bcccf18224 |
| X3 · Sesión vencida → inicio de sesión | jellyfin-web | Pendiente | |
| X4 · Descargas sin conexión | jellyfin-web | Pendiente | |
| A1 · Música rápida (arranque, Siguiente, radio) | jellyfin-web + jellyfin | Pendiente | |
| A2 · Android Auto con Cosmic que registra lo escuchado | jellyfin-cosmic-tv | Pendiente en jellyfin-cosmic-tv | |
| A3 · Modo auto web | jellyfin-web | Pendiente | |
| A4 · Accesibilidad (0 críticos y graves) | jellyfin-web | Pendiente | |
| A5 · Letra y tamaño táctil en celular | jellyfin-web | Pendiente | |
| A6 · TV: reproductor y detalle | jellyfin-web | Pendiente | |
| A7 · Buscar y Panel rápidos | jellyfin-web + jellyfin | Pendiente | |
| M1 · Estados vacíos útiles | jellyfin-web | Pendiente | |
| M2 · Próximamente en celular | jellyfin-web | Pendiente | |
| M3 · Metadatos en español | jellyfin-web + jellyfin | Pendiente | |
| M4 · Radio en lugar de Mix instantáneo | jellyfin-web | Pendiente | |
| M5 · Descargas en computadora | jellyfin-web | Pendiente | |
| M6 · Voz solo donde existe (Fire TV) | jellyfin-cosmic-tv + jellyfin-web | Pendiente | |
| N1–N6 · Ideas nuevas | varios | Pendiente | |
