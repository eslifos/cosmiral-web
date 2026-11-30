# Matriz de dispositivos y pruebas de Jellyfin Cosmic

Jellyfin Cosmic lo puede usar **cualquier persona en cualquier aparato**. Por eso una mejora no está terminada cuando funciona en la computadora de quien la programó, sino cuando:

1. **pasa las pruebas automáticas** en todos los perfiles de dispositivo que le corresponden (`ux-review/scripts/verificar.cjs` contra `ux-review/metas.json`), y
2. **se probó a mano en los aparatos reales obligatorios** (sección 7), o queda anotado exactamente qué aparato falta.

Este documento dice, para cada mejora de los informes, **qué comprobar, en qué dispositivos, con qué meta y cómo**. Lo usan los tres comandos `/aplicar-mejoras` (web, servidor y app de TV) antes de marcar algo como hecho.

---

## Índice

1. [Cómo verificar](#1-cómo-verificar)
2. [Dispositivos](#2-dispositivos)
3. [Personas](#3-personas)
4. [Redes y estados del servidor](#4-redes-y-estados-del-servidor)
5. [Metas medibles](#5-metas-medibles)
6. [Matriz de todas las mejoras](#6-matriz-de-todas-las-mejoras)
7. [Pruebas manuales por aparato](#7-pruebas-manuales-por-aparato)
8. [Cuándo una mejora está "Hecha"](#8-cuándo-una-mejora-está-hecha)
9. [Cómo registrar las pruebas manuales](#9-cómo-registrar-las-pruebas-manuales)

---

## 1. Cómo verificar

### 1.1 Pruebas automáticas

```bash
export COSMIC_URL=https://tu-servidor COSMIC_USER=<usuario-de-prueba> COSMIC_PASS=<contraseña>
# Una vez por equipo: herramientas y navegadores
npm i --no-save axe-core lighthouse
npx playwright install chromium webkit firefox
# Verificar un área (rápido, perfiles principales)
node ux-review/scripts/verificar.cjs --area musica
# Varias áreas o perfiles concretos
node ux-review/scripts/verificar.cjs --area tv,legibilidad --disp tv,tv-barata
# Todo, en todos los perfiles (tarda horas; antes de publicar una versión)
node ux-review/scripts/verificar.cjs --area todo --completo
# Solo comparar lo último medido, sin volver a correr
node ux-review/scripts/verificar.cjs --area musica --solo-comparar
```

- Si la red sale por un proxy, agrega `NODE_USE_ENV_PROXY=1`.
- El resultado queda en `ux-review/salida/auditoria/verificacion.md`, con ✅ pasa, ❌ falla, ⚪ sin dato, 🟡 pasa simulado y ➖ no aplica.
- El comando termina con error si alguna meta falla.

| Área | Prueba | Qué mide |
|---|---|---|
| `recorrido` | `scripts/recorrido.mjs` | 54 pantallas: errores de consola, fallos de red, desborde horizontal, imágenes rotas o sin `alt`, botones sin nombre, claves sin traducir, textos rotos ("undefined", "NaN"), sesión perdida, pantallas lentas |
| `musica` | `auditoria/musica.cjs` | Arranque de un álbum, Siguiente ×3, silencio entre canciones, Mix o radio, controles presentes (aleatorio, repetir, me gusta, agregar a lista, Siguiente en el mini, sin Detener) |
| `tv` | `auditoria/tv-recorrido.cjs` | 118 pulsaciones del control: foco perdido, fuera de pantalla, sin marca visible, pulsaciones sin efecto |
| `accesibilidad` | `auditoria/axe.cjs` | Violaciones críticas y graves de axe en 13 pantallas y el inicio de sesión |
| `legibilidad` | `auditoria/legibilidad.cjs` | Letra mínima visible, botones de menos de 44 px en pantallas táctiles, desborde horizontal |
| `conectividad` | `auditoria/conectividad.cjs` | Wifi que se cae, recarga sin conexión, servidor 502 y apagado, sesión vencida, red 3G |
| `rendimiento` | `auditoria/lh.mjs` | Lighthouse en celular y computadora: puntaje, LCP, bloqueo, CLS, peso, bytes de la prueba de velocidad |

También están `auditoria/player.cjs` (reproductor de video) y `auditoria/tv.cjs` (registro rápido del foco) para investigar.

### 1.2 Lo que lo automático no puede ver

Las pruebas automáticas corren en navegadores de escritorio que **imitan** a cada aparato. No ven:

- el teclado del sistema;
- los gestos reales;
- el lector de pantalla;
- los códecs y el HDR de cada aparato;
- la salida de audio por HDMI;
- el control remoto físico;
- la batería;
- la red real de la casa;
- las peculiaridades de Safari en iPhone (audio, pantalla completa, "Agregar a inicio").

Todo eso se prueba a mano con las listas de la sección 7.

---

## 2. Dispositivos

**Prioridad:**
- **A:** obligatorio antes de dar una mejora por terminada si le afecta.
- **B:** antes de publicar una versión.
- **C:** al menos una vez por trimestre.

### 2.1 Celulares

| Código | Aparato | Motor | Perfil automático | Prioridad | Qué tiene de especial |
|---|---|---|---|---|---|
| AND | Android de gama media/alta (Pixel, Samsung S, Motorola Edge) con Chrome | Chromium | `movil` | A | Descargas sin conexión, instalar como app, gestos, teclado del sistema, notificación de reproducción |
| ANDb | Android de gama baja (2–3 GB de RAM, por ejemplo Samsung A0x o Moto E) | Chromium | `movil-gama-baja` (CPU ×4, 4G lento) | A | Lentitud, animaciones, memoria, listas largas |
| ANDs | Android con Samsung Internet | Chromium modificado | (solo manual) | C | Bloqueo de ventanas emergentes, modo oscuro forzado |
| APP | App Jellyfin Cosmic en un celular Android (WebView y reproductor nativo) | WebView | (solo manual) | B | Puente nativo, reproductor ExoPlayer, notificaciones |
| IOS | iPhone actual (iOS 17 o superior) con Safari | WebKit | `iphone` | **A** | **Sin ecualizador ni DJ** (no procesa el audio), pantalla completa del video propia de iOS, teclado que empuja la página, "Agregar a inicio", sin descargas fuera de la app instalada, pantalla de bloqueo |
| IOSs | iPhone SE o pantalla pequeña (375 px o menos) | WebKit | `iphone-se`, `movil-pequeno` (320 px) | B | Textos que no caben, botones apretados |
| PWA | Cosmic agregada a la pantalla de inicio (iPhone y Android) | WebKit o Chromium | (solo manual) | B | Sin barra del navegador, barras del sistema, arranque sin conexión |

### 2.2 Tabletas

| Código | Aparato | Motor | Perfil | Prioridad | Especial |
|---|---|---|---|---|---|
| IPAD | iPad (Safari), en vertical y horizontal | WebKit | `ipad` | B | En iPadOS Safari se presenta como Mac: no confiar en el agente de usuario para detectar táctil |
| TAB | Tableta Android | Chromium | `tablet` | B | Tamaño intermedio: ni el diseño de celular ni el de computadora deben romperse |

### 2.3 Computadoras

| Código | Aparato | Motor | Perfil | Prioridad | Especial |
|---|---|---|---|---|---|
| WIN | Windows con Chrome o Edge, 1440–1920 px | Chromium | `escritorio` | A | Teclado y mouse, atajos, Edge reproduce más códecs (AC3, HEVC) que Chrome |
| LAP | Laptop pequeña 1280×720 o con zoom del sistema al 125–150 % | Chromium | `laptop-pequena` | B | Paneles que no caben, barras que tapan contenido |
| MAC | Mac con Safari | WebKit | `escritorio-safari` | B | Códecs y audio de Safari |
| FF | Firefox (Windows, Mac o Linux) | Gecko | `escritorio-firefox` | B | Sin AC3 ni HEVC, diferencias de CSS |
| 4K | Monitor 4K o ultrapanorámico (2560–3840 px) | Chromium | (manual o ventana grande) | C | Filas demasiado largas, imágenes pixeladas |
| TÁCTIL | Laptop con pantalla táctil | Chromium | (manual) | C | Sin "pasar el mouse": todo debe funcionar con toque |

### 2.4 Televisores

| Código | Aparato | Cómo corre Cosmic | Perfil | Prioridad | Especial |
|---|---|---|---|---|---|
| TVG | **Sony BRAVIA** (Google TV), app Jellyfin Cosmic | App de TV (WebView + reproductor) | `tv` | **A** | Aparato de referencia: control remoto, Asistente, Seguir viendo, HDR, frecuencia, HDMI |
| CCG | Chromecast con Google TV (2 GB) o similar | App de TV | `tv-barata` (CPU ×6, wifi lento) | **A** | Gama baja: fluidez, memoria, arranque |
| FTV | Fire TV Stick (Fire OS) | App de TV (instalada aparte) | `tv-barata` | B | **No tiene servicios de Google:** sin Asistente de Google ni la fila "Seguir viendo" de Google TV (usa Alexa); otro control remoto |
| ATV | Caja Android TV genérica (Xiaomi Mi Box, Nvidia Shield) | App de TV | `tv` | B | Android TV antiguo (sin Google TV), versiones de Android viejas |
| TVW | Navegador de una Smart TV (Samsung o LG) entrando a la dirección web | Navegador de la tele | (manual) | C | Sin app: debe al menos poder navegar y reproducir lo básico |
| CAST | Enviar desde el celular a un Chromecast | Receptor Chromecast | (manual) | B | "Reproducir en", controles desde el celular |

### 2.5 Auto

| Código | Aparato | Cómo corre Cosmic | Perfil | Prioridad | Especial |
|---|---|---|---|---|---|
| AUTO | Android Auto (auto real o Desktop Head Unit en la computadora) con la app Jellyfin Cosmic en el celular | Servicio de música nativo (`LibraryService`) | (solo manual) | **A** | Pantalla del auto, mandos del volante, voz del Asistente; la app instalada fuera de Play Store requiere activar "Fuentes desconocidas" en los ajustes de desarrollador de Android Auto |
| AUTOW | Celular en el soporte del auto con el modo auto de la web (iPhone o Android) | Web | (manual + tamaños 844×390, 740×360 y 667×375) | **A** | Horizontal, se usa de un vistazo; la pantalla no debe apagarse |
| BT | Auto con Bluetooth (sin pantalla) | Controles de la sesión de medios | (solo manual) | B | Anterior, siguiente, pausa y nombre de la canción en la pantalla del auto |

### 2.6 Combinaciones que hay que probar

- **SyncPlay:** dos o más aparatos a la vez (por ejemplo, celular + tele, o dos celulares).
- **Celular como control de la tele (P18):** un celular y la BRAVIA en la misma cuenta.
- **Acceso desde fuera de casa:** datos móviles por la dirección pública (proxy inverso) y desde la red local (`http://<IP-del-servidor>:8096`).

---

## 3. Personas

Cada mejora que tenga interfaz se revisa pensando en estas personas:

| Persona | Qué necesita | Cómo se prueba |
|---|---|---|
| **Adulto mayor** | Letra grande, botones grandes, pocas opciones a la vez, palabras simples, sin gestos escondidos | Zoom del navegador al 200 % (`abrir(..., { zoom: 2 })`), letra grande del sistema en el celular, legibilidad (≥ 11 px en celular y ≥ 20 px en TV) |
| **Baja visión o ceguera** | Lector de pantalla: todo con nombre, orden lógico, avisos de cambios | axe sin violaciones críticas ni graves, y prueba manual con TalkBack (Android), VoiceOver (iPhone y Mac) y NVDA (Windows) — sección 7.8 |
| **Daltonismo** | No depender solo del color (estado de un interruptor, error, en vivo) | Revisar que cada estado tenga icono o texto; Chrome DevTools → Rendering → "Emulate vision deficiencies" |
| **Sensibilidad al movimiento** | Respetar "reducir movimiento" | Perfil con `a11y: ['movimiento-reducido']`: sin animaciones infinitas ni portadas que roten solas |
| **Solo teclado** | Todo alcanzable con Tab, Enter, Esc y flechas, con el foco visible | Prueba manual en WIN y el recorrido de TV |
| **Motricidad reducida o temblor** | Objetivos de 44 px o más, sin gestos de precisión, sin tiempos cortos | Legibilidad: 0 botones menores de 44 px en pantallas táctiles |
| **Niños** | Perfil infantil, solo su biblioteca, tarjetas grandes, PIN para salir | Lista manual P14 |
| **Persona sin experiencia técnica** | Mensajes claros, sin códigos de error, siempre un "qué hago ahora" | Lectura de cada mensaje nuevo, en "tú" |
| **Administrador** | Panel claro, confirmaciones con consecuencias, nada peligroso a un toque | Pruebas del panel en WIN, AND e IOS |
| **Alto contraste** | Modo de colores forzados de Windows | Perfil con `a11y: ['alto-contraste']` y Windows → Temas de contraste |
| **Otros idiomas** | La app en inglés u otro idioma no muestra textos fijos en español | Cambiar el idioma del perfil a English y recorrer las pantallas tocadas |

---

## 4. Redes y estados del servidor

| Situación | Qué debe pasar | Cómo se prueba |
|---|---|---|
| Wifi rápido | Todo fluido | Normal |
| Wifi lento o red de TV saturada | La app se puede usar; las imágenes llegan después sin saltos de diseño | `tv-barata` (wifi lento) |
| 4G / datos móviles | Nada pesado sin pedirlo: sin pruebas de velocidad al abrir ni imágenes gigantes | `movil-gama-baja` (4G lento) y Lighthouse (`pruebaVelocidadKB = 0`) |
| 3G | Contenido útil en 8 s o menos | `conectividad` (`redLentaContenidoMs`) |
| Se cae la red mientras se usa | Nunca pantalla en blanco; aviso "Sin conexión"; recuperación sola al volver | `conectividad` |
| Abrir la app sin red | Abre y llega a Descargas (web y celular) | `conectividad` (`abreSinConexion`) |
| Servidor reiniciándose (502) | Mensaje claro con "Reintentar" en 15 s o menos | `conectividad` |
| Servidor apagado | Igual que arriba, nunca un círculo infinito | `conectividad` |
| Sesión vencida o revocada | Vuelve al inicio de sesión y recuerda a dónde iba | `conectividad` |
| Cambio de red en uso (wifi → datos) | La reproducción sigue o se recupera sola | Manual en AND e IOS |
| Acceso local y remoto | Funciona por `http://<IP-del-servidor>:8096` y por la dirección pública | Manual |
| Proxy inverso sin WebSocket | Funciones en tiempo real (control remoto, SyncPlay, progreso de escaneo) | Manual: DevTools → Network → WS debe dar 101 |
| HTTP sin HTTPS | Descargas y voz no disponibles, y se explica por qué | Manual en red local |

---

## 5. Metas medibles

Están en `ux-review/metas.json`. En palabras:

| Área | Meta | Celular | Celular gama baja | Tableta | Computadora | TV | TV barata |
|---|---|---|---|---|---|---|---|
| Recorrido | Errores de consola, fallos de red, desbordes, imágenes rotas o sin `alt`, botones sin nombre, claves sin traducir, textos rotos, sesión perdida | 0 | 0 | 0 | 0 | 0 | 0 |
| Recorrido | Pantallas que tardan más de 6 s | 0 | ≤ 3 | 0 | 0 | 0 | ≤ 3 |
| Música | Del clic a que suena | ≤ 2.5 s | ≤ 3.5 s | ≤ 2.5 s | ≤ 1.5 s | ≤ 2 s | ≤ 3 s |
| Música | Siguiente canción (la más lenta de 3) | ≤ 0.8 s | ≤ 1.2 s | ≤ 0.6 s | ≤ 0.6 s | ≤ 0.6 s | ≤ 1 s |
| Música | Silencio entre canciones | ≤ 0.1 s | ≤ 0.1 s | ≤ 0.1 s | ≤ 0.1 s | ≤ 0.1 s | ≤ 0.1 s |
| Música | Radio o mezcla empieza | ≤ 1.5 s | ≤ 2.5 s | ≤ 1.5 s | ≤ 1.5 s | ≤ 1.5 s | ≤ 2.5 s |
| Música | Controles: aleatorio, repetir, me gusta, agregar a lista y Siguiente presentes; Detener ausente | sí | sí | sí | sí | sí | sí |
| Música | Siguiente en el minirreproductor | sí | sí | — | — | — | — |
| TV | Pulsaciones sin foco, foco fuera de pantalla, foco sin marca visible | — | — | — | — | 0 | 0 |
| TV | Pulsaciones sin efecto (incluye bordes reales) | — | — | — | — | ≤ 12 % | ≤ 12 % |
| Accesibilidad | Violaciones críticas y graves de axe | 0 | 0 | 0 | 0 | 0 | 0 |
| Legibilidad | Letra mínima visible | ≥ 11 px | ≥ 11 px | ≥ 11 px | ≥ 11 px | ≥ 20 px | ≥ 20 px |
| Legibilidad | Botones táctiles menores de 44 px | 0 | 0 | 0 | — | — | — |
| Conectividad | Pantalla en blanco al caer la red | nunca | nunca | nunca | nunca | nunca | nunca |
| Conectividad | Se recupera sola, abre sin red, mensaje en 502 y servidor apagado, sesión vencida al login | sí | sí | sí | sí | sí (sin red: app nativa) | sí |
| Conectividad | Contenido útil con red 3G | ≤ 8 s | ≤ 8 s | ≤ 8 s | ≤ 8 s | — | — |
| Rendimiento | Lighthouse | ≥ 70 | (incluido en celular) | — | ≥ 85 | — | — |
| Rendimiento | Imagen principal (LCP) | ≤ 4 s | | | ≤ 2.5 s | | |
| Rendimiento | Bloqueo del hilo principal (TBT) | ≤ 600 ms | | | ≤ 200 ms | | |
| Rendimiento | Saltos de diseño (CLS) | ≤ 0.1 | | | ≤ 0.1 | | |
| Rendimiento | Peso al abrir el Inicio | ≤ 3 MB | | | — | | |
| Rendimiento | Prueba de velocidad al abrir (sin reproducir) | 0 KB | | | 0 KB | | |

**Metas manuales** (no se miden solas):

| Meta | Valor |
|---|---|
| Arranque de la app de TV hasta ver el Inicio, en BRAVIA y Chromecast | ≤ 4 s y ≤ 6 s |
| Navegar una fila en la tele | 60 cuadros por segundo, sin tirones (Opciones de desarrollador → Perfil de renderizado de GPU) |
| Del "Reproducir" al primer cuadro de video con reproducción directa | ≤ 3 s (TV y computadora), ≤ 4 s (celular) |
| Cambio de pista de audio o de subtítulos | ≤ 2 s sin reiniciar el video desde el principio |
| Memoria de la app de TV tras 30 min de uso | Sin crecer sin parar: menos de 600 MB en BRAVIA y menos de 400 MB en Chromecast (`adb shell dumpsys meminfo org.jellyfin.cosmic`) |
| Batería del celular reproduciendo música 1 h con la pantalla apagada | ≤ 8 % |

---

## 6. Matriz de todas las mejoras

Informe vigente: `informes/2026-11-30-analisis-completo.md`. Los informes anteriores se retiraron el 2026-11-30.

Leyenda de dispositivos: ver la sección 2. "Auto" = áreas de `verificar.cjs` que deben pasar.

| ID | Mejora | Qué comprobar | Auto | Manual obligatorio |
|---|---|---|---|---|
| X1 | Las actualizaciones no atascan la app | Un 404 de un archivo de arranque muestra "Actualizando…" y se recupera; no se borran archivos de la versión anterior; aviso "Hay una versión nueva" | `recorrido` (fallosRed = 0) + prueba con `page.route` 404 | Publicar con la app abierta en AND, IOS, TVG y la PWA instalada |
| X2 | Arranque ≤ 3 s y celular rápido | Arranque en frío ≤ 3 s (celular) y ≤ 4 s (TV); Lighthouse celular ≥ 70, LCP ≤ 4 s, TBT ≤ 600 ms, CLS ≤ 0.1 | `rendimiento`, `recorrido` (movil-gama-baja, tv-barata) | ANDb y CCG en frío (cronómetro) |
| X3 | Sesión vencida → inicio de sesión | Cualquier 401 lleva al login (o a "¿Quién está viendo?" en TV) con el aviso y sin bucles | `conectividad` (sesionVencidaVaAlLogin) | Revocar el dispositivo desde el panel con la app abierta en AND, WIN y TVG |
| X4 | Descargas sin conexión | Sin red, con descargas: abre en Descargas y reproduce; la pantalla de error ofrece "Ir a Descargas" | `conectividad` (abreSinConexion, descargasSinConexion) | AND e IOS: descargar, modo avión, cerrar, abrir y reproducir |
| A1 | Música rápida | Arranque ≤ 1.5/2.5/2 s; Siguiente ≤ 0.6 s; radio ≤ 1.5 s; silencio ≤ 100 ms | `musica` (todos los perfiles) | ANDb, IOS, CCG; 30 min de radio en AND |
| A2 | Android Auto con Cosmic que registra lo escuchado | Lo escuchado en el auto aparece en "Escuchado recientemente"; raíz con Para ti, Radio, Tu música, Descargadas y Audiolibros; Me gusta y Radio en la pantalla del auto; arranque sin trabarse; voz | — (nativo) | **AUTO** (DHU o auto real), lista 7.9 |
| A3 | Modo auto web | Cabe en 844×390, 740×360 y 667×375 sin scroll; portada, tiempo, ±15 s, Me gusta, radios; la pantalla no se apaga | `legibilidad` con el modo auto abierto | **IOS** y AND en el soporte del auto, lista 7.9 |
| A4 | Accesibilidad | 0 críticos y 0 graves de axe | `accesibilidad` (movil, escritorio, tv) | TalkBack, VoiceOver y NVDA (7.8) |
| A5 | Letra y tamaño táctil en celular | Letra ≥ 11 px (meta de producto: 12 px); 0 botones menores de 44 px; barra inferior de 5 elementos como máximo | `legibilidad` (movil, movil-pequeno, iphone-se, tablet) | IOSs, AND con la letra del sistema al máximo |
| A6 | TV: reproductor y detalle | ←/→ con miniatura; ↑ audio y subtítulos; sin PiP ni pantalla completa; foco visible en episodios; IMDb no enfocable; foco siempre visible tras Atrás; títulos en 2 líneas; Universos con imagen; Próximamente legible; sin Descargas en TV | `tv`, `legibilidad` (tv, tv-barata) | TVG, CCG, FTV con el control |
| A7 | Buscar y Panel rápidos | Buscar visible ≤ 0.5 s y con filas ≤ 1.5 s; Panel ≤ 1.5 s | `recorrido` | AND, TVG |
| M1 | Estados vacíos útiles | TV en vivo, Listas, Descargas y rutas inexistentes con mensaje y acción | `recorrido` (capturas) | WIN, AND, TVG |
| M2 | Próximamente en celular | Lista por defecto; semana completa en Calendario | `legibilidad` | AND, IOSs |
| M3 | Metadatos en español | Sin "Missing" ni "Season 1" | `recorrido` (claves y textos) | WIN |
| M4 | Radio en lugar de Mix instantáneo | Álbum y canciones con "Iniciar radio" | `musica` | AND, TVG |
| M5 | Descargas en computadora | Disponibles con HTTPS u ocultas | `conectividad` | WIN, MAC, FF |
| M6 | Voz solo donde existe | Sin 🎤 en Fire TV | — | FTV |
| N1–N6 | Ideas nuevas | Según cada idea | Según el área | Según el área |

### 6.1 Mejoras nuevas

Cada informe nuevo agrega aquí sus mejoras con el mismo formato antes de empezar a hacerlas.

---

## 7. Pruebas manuales por aparato

Cada lista toma entre 15 y 30 minutos. Anota el resultado como se explica en la sección 9.

### 7.1 Android (AND y ANDb)

1. Abre Chrome en frío (cerrado del todo). Inicio visible en ≤ 3 s (AND) o ≤ 5 s (ANDb).
2. Desplaza Inicio y Películas: sin tirones ni huecos blancos que tarden en llenarse.
3. Toca un póster: el detalle abre en ≤ 1.5 s; los botones tienen nombre.
4. Reproduce una película: arranca en ≤ 4 s; los controles aparecen al tocar; activa subtítulos (≤ 2 s); cambia el audio; pasa a pantalla completa y gira el celular.
5. Música: reproduce un álbum (≤ 2.5 s), toca Siguiente en el minirreproductor, apaga la pantalla: los controles aparecen en la pantalla de bloqueo con la portada y responden.
6. Auriculares Bluetooth: pausa, siguiente y anterior desde los auriculares.
7. Modo avión a mitad de navegación: aviso de sin conexión, nada en blanco; al quitarlo, todo vuelve solo.
8. Descarga una película (con HTTPS), activa el modo avión, cierra y abre la app: llegas a Descargas y se reproduce.
9. Instala la app (menú → Instalar): abre sin la barra del navegador y respeta las barras del sistema.
10. TalkBack (sección 7.8).
11. Letra del sistema al máximo (Ajustes → Pantalla → Tamaño de fuente): nada cortado ni superpuesto.
12. Cambia de wifi a datos durante la música: sigue sonando o se recupera sola.

### 7.2 iPhone (IOS e IOSs)

1. Safari en frío: Inicio en ≤ 3 s.
2. Repite los pasos 2 a 4 de Android. En iOS la pantalla completa del video es la del sistema: comprueba que los subtítulos se vean y que al salir vuelvas al detalle.
3. Música: arranque en ≤ 2.5 s; **sin silencio entre canciones**; pantalla de bloqueo con portada; la música sigue con la pantalla apagada y al cambiar de app.
4. El ecualizador y el DJ no deben aparecer (iOS no los permite); nada debe quedar a medias.
5. El teclado no tapa el campo que se escribe (buscar, iniciar sesión, perfiles).
6. Pellizca para ampliar: funciona; al tocar un campo, la página no hace zoom sola.
7. "Compartir → Agregar a inicio": abre sin la barra de Safari, con el ícono y el nombre de Cosmic, y respeta la isla dinámica y la barra de inicio.
8. Modo avión: igual que en Android.
9. VoiceOver (sección 7.8).
10. Tamaño de texto del sistema al máximo y "Reducir movimiento" activado.
11. iPhone SE o pantalla pequeña: nada cortado en el Inicio, el detalle, el reproductor y el panel.

### 7.3 Tabletas (IPAD y TAB)

1. Vertical y horizontal en Inicio, detalle, reproductor y panel: el diseño se acomoda sin cortes al girar.
2. Con teclado físico (si hay): Tab y atajos funcionan.
3. En iPad: multitarea en pantalla dividida (la mitad de la pantalla): la app sigue usable.

### 7.4 Computadoras (WIN, LAP, MAC, FF, 4K, TÁCTIL)

1. Solo con teclado: Tab recorre en orden lógico, el foco siempre visible, Enter activa, Esc cierra por capas, `?` en el reproductor muestra los atajos.
2. Reproduce el mismo video en Chrome, Edge, Firefox y Safari: anota cuál reproduce directo y cuál convierte (Reproducción → Información).
3. Zoom del navegador al 200 %: todo usable, sin texto cortado.
4. Laptop pequeña o escala del sistema al 150 %: paneles y barras sin tapar contenido.
5. Monitor 4K: imágenes nítidas y filas que no se estiran sin límite.
6. NVDA en Windows y VoiceOver en Mac (sección 7.8).
7. Windows con un tema de contraste: los botones y el foco se siguen viendo.
8. Pantalla táctil: todo lo que hace el mouse se puede hacer tocando.

### 7.5 Tele de referencia (TVG — BRAVIA)

1. Abre la app desde el inicio de Google TV: logo y luego Inicio en ≤ 4 s.
2. Recorre todo **solo con el control**: menú, Inicio (todas las filas), una película, una serie (temporadas y episodios), Música, Buscar, Perfil, Ajustes. El foco nunca se pierde y siempre se ve a 3 m.
3. Atrás: desde el contenido vuelve al menú, y desde el menú en el Inicio pide confirmación para salir.
4. Reproduce una película 4K HDR: arranca en ≤ 3 s, la tele muestra el aviso de HDR y la frecuencia cambia en un contenido de 24p.
5. Con barra de sonido o receptor: Dolby Digital/Atmos o DTS llegan directo (el receptor lo indica).
6. En el reproductor: ←/→ adelanta con miniaturas; ↑ subtítulos y audio; Omitir intro con un OK; siguiente episodio con cuenta regresiva.
7. Voz: "Ok Google, reproduce <película> en Jellyfin Cosmic".
8. Fila "Seguir viendo" de Google TV: aparece lo que dejaste a medias y abre en el punto correcto.
9. Celular como control (P18): flechas, OK y texto desde el celular.
10. Desenchufa el router 30 s con la app abierta: aviso claro y recuperación sola al volver.
11. Música 30 min con el salvapantallas activado: la música no se corta y el salvapantallas muestra la portada.
12. Memoria después de 30 min: `adb shell dumpsys meminfo org.jellyfin.cosmic` ≤ 600 MB y sin crecer.

### 7.6 Tele económica (CCG, FTV, ATV)

1. Lo mismo que en la BRAVIA, pasos 1 a 3, 6, 9 y 10, midiendo la fluidez con Opciones de desarrollador → Perfil de renderizado de GPU: barras por debajo de la línea de 16 ms al navegar filas.
2. Inicio en ≤ 6 s en frío.
3. 30 min de uso: sin cierres y memoria ≤ 400 MB.
4. **En Fire TV:** las funciones de Google (Asistente, Seguir viendo de Google TV) no deben aparecer rotas; deben ocultarse o usar las equivalentes de Fire OS. El control de Fire TV (botón de menú ☰) funciona.
5. **En Android TV antiguo:** la app instala, abre y reproduce.

### 7.7 Combinaciones

1. **SyncPlay:** crea un grupo en la tele y únete desde un celular; pausa en uno y se pausa en el otro en ≤ 1 s.
2. **Reproducir en (Chromecast):** desde AND e IOS, enviar una película y controlar desde el celular.
3. **Fuera de casa:** con datos móviles por la dirección pública: iniciar sesión, reproducir y descargar.
4. **Dentro de casa:** por `http://<IP-del-servidor>:8096`: todo funciona; donde no haya HTTPS, las funciones que lo necesitan lo explican.

### 7.8 Lectores de pantalla

Haz esto con **TalkBack** (AND), **VoiceOver** (IOS y MAC) y **NVDA** (WIN):

1. Iniciar sesión: el lector dice cada campo y cada botón, y avisa los errores.
2. Inicio: anuncia cada sección; cada tarjeta dice título, año y si está vista.
3. Detalle: Reproducir, Tráiler, Favorito… con su nombre; temporadas y episodios en orden.
4. Reproductor: cada control con nombre y estado ("Pausar", "Subtítulos: Español").
5. Música: el minirreproductor dice qué suena; los cambios de canción se anuncian.
6. Panel: los interruptores dicen si están activados; los diálogos atrapan el foco y Esc los cierra.

### 7.9 Auto (AUTO, AUTOW y BT)

1. **Android Auto** (con el Desktop Head Unit o un auto real):
   - Cosmic aparece en la lista de apps de música;
   - al abrirla, la raíz muestra Para ti, Radio, Tu música, Descargadas y Audiolibros en ≤ 3 s, aunque el servidor esté lento;
   - sin sesión, dice cómo iniciarla.
2. **Reproducir** un álbum, una radio y una mezcla; Siguiente y Anterior desde la pantalla y desde el volante; "Me gusta" e "Iniciar radio" desde la pantalla del auto.
3. **Voz:** "Ok Google, pon <artista> en Jellyfin Cosmic" arranca la radio del artista; "pon música" arranca la Radio de tu biblioteca.
4. **Registro:** después de escuchar 3 canciones en el auto, aparecen en "Escuchado recientemente" de la web.
5. **Sin señal** (túnel o zona sin cobertura): las Descargadas siguen sonando; al volver la señal, la radio continúa sola.
6. **Modo auto de la web** con el celular en horizontal en el soporte: todo cabe; el tiempo y los botones se leen de un vistazo; la pantalla no se apaga; deslizar cambia de canción.
7. **Bluetooth sin pantalla:** el nombre de la canción aparece en la pantalla del auto; anterior, siguiente y pausa desde el volante.

---

## 8. Cuándo una mejora está "Hecha"

| Estado | Significa |
|---|---|
| **Pendiente** | No empezada |
| **Parcial** | Falta parte del cambio |
| **Hecho en simulación** | El código está hecho, compila y pasa las pruebas, y `verificar.cjs` pasa en todas sus áreas y perfiles, pero falta la prueba manual en los aparatos obligatorios (o hay resultados 🟡 simulados) |
| **Hecho** | Además se probó a mano en todos los aparatos obligatorios de su fila de la sección 6 |
| **Hecho (falta X)** | Hecho, salvo el aparato X, que no estaba disponible (por ejemplo "falta iPhone") |

**Reglas:**

1. Nunca se marca "Hecho" con una meta ❌ en las áreas de la mejora. Si una meta no se puede cumplir todavía, se marca "Parcial" con el motivo.
2. Si la mejora empeora una métrica que antes pasaba (en cualquier área), no está hecha.
3. Las pruebas de la **sección 7 marcadas en su fila** son obligatorias. Si el aparato no está, se anota cuál falta.
4. Antes de publicar una versión se corre `verificar.cjs --area todo --completo` y las listas 7.1, 7.2, 7.5 y 7.6.

---

## 9. Cómo registrar las pruebas manuales

En `ux-review/verificaciones-manuales.md` se agrega una sección por prueba:

```markdown
## 2026-12-01 · MA1 (controles del reproductor) · iPhone 13, iOS 18.1, Safari
- [x] Aleatorio y repetir visibles y funcionando
- [x] Me gusta marca la canción (aparece en "Me gusta")
- [ ] Siguiente en el minirreproductor: tapado por la barra de inicio del sistema ← FALLA
- Notas: en horizontal el minirreproductor queda a la mitad.
- Resultado: falla → MA1 queda "Hecho en simulación (falla iPhone)"
```

El comando `/aplicar-mejoras` lee este archivo para saber qué aparatos ya se probaron.
