# Análisis completo de Jellyfin Cosmic: web, celular, TV y auto — 2026-11-30

Este informe reemplaza a todos los anteriores (24 al 28 de noviembre), que se retiraron. Parte de cero sobre la versión publicada hoy (12:01 h), después de todo lo que se hizo en la última semana.

## Cómo se midió

| Qué | Cómo |
|---|---|
| Recorrido | 54 pantallas en celular (Android), iPhone (simulado), computadora y TV: 216 capturas revisadas a mano |
| Música | Arranque, Siguiente ×3, silencio entre canciones, radio del artista y controles, en computadora, celular, iPhone y TV |
| TV con el control | 118 pulsaciones (flechas, OK, Atrás) en TV y TV económica, registrando el foco en cada paso |
| Ver una película en la TV | Solo con el control: detalle → Reproducir → adelantar → ↑ → ↓ → Atrás |
| Accesibilidad | axe-core en 13 pantallas, en celular, computadora y TV |
| Legibilidad | Letra mínima y botones táctiles en 7 tamaños de pantalla |
| Conectividad | Red que se cae, abrir sin red (segunda visita), servidor 502 y apagado, sesión vencida, 3G |
| Rendimiento | Lighthouse en celular y computadora |
| Tiempos | Cada pantalla, una por una, con el servidor libre |
| Auto | Código de Android Auto en `jellyfin-cosmic-tv` y modo auto de la web en vertical y horizontal |

Todo con `ux-review/scripts/verificar.cjs` y las metas de `ux-review/metas.json`. Las reglas de "Hecho" están en `ux-review/matriz-dispositivos.md`.

**Límites:**
- **iPhone simulado:** este entorno no puede instalar el motor de Safari, así que el iPhone se simuló con Chromium. Hay que confirmarlo en un iPhone real.
- **Sin aparatos reales:** no se probó en la BRAVIA ni en un auto con Android Auto.
- **Tiempos del recorrido inflados:** el recorrido corrió en cuatro dispositivos a la vez y una publicación cayó a mitad de camino. Por eso los tiempos de "pantalla lenta" del recorrido están inflados; los reales son los de la sección 3.

---

## 1. Calificación

| Modo | Nota | En una línea |
|---|---|---|
| **Web (computadora)** | 8.5/10 | Rápida, completa y bonita (Lighthouse 96–99). Falla en accesibilidad y en los estados vacíos |
| **Celular** | 7/10 | La música es de primer nivel. Pero tarda 7 s en abrir, la letra es pequeña y los botones no llegan al tamaño para el dedo |
| **TV** | 8/10 | Foco estable, menú claro, música y búsqueda de primer nivel. Faltan detalles del reproductor y del detalle |
| **Auto** | 4/10 | Android Auto existe, pero es el de Jellyfin: no usa nada de Cosmic y **lo que se escucha en el auto no se registra**. El modo auto web se corta en horizontal |

| Área | Nota |
|---|---|
| Diseño visual | 9/10 |
| Música | 8/10 (antes 6): sin silencios, todos los controles, radios, mezclas y listas inteligentes. Lento al empezar y al saltar |
| Conectividad | 8/10 (antes 2): nunca en blanco, se recupera sola y avisa. Falta abrir Descargas sin red y la sesión vencida |
| Rendimiento | 6/10: computadora excelente; arranque en frío y celular lentos |
| Accesibilidad | 5/10 |

## 2. Lo que está muy bien (no romperlo)

- **Conectividad:**
  - si se cae la red, la app muestra "Sin conexión con el servidor — reintentando…" y "No pudimos cargar esta sección", con **Reintentar** e **Ir a Descargas**;
  - si el servidor falla, "No se puede conectar con…" con Reintentar y Cambiar servidor;
  - **se recupera sola** al volver la red;
  - el service worker funciona: guarda 225 archivos y la app abre sin red.
- **Música:**
  - silencio entre canciones de 0–53 ms (antes 2 s);
  - aleatorio, repetir, me gusta, agregar a una lista, Siguiente en el minirreproductor y ya sin "Detener";
  - el Inicio de Música con "Radio de tu biblioteca", "Escuchado recientemente" y "Tu 2026 en música";
  - la página de álbum dice el tipo de lanzamiento (Sencillo, EP…).
- **TV:**
  - en 118 pulsaciones el foco nunca se perdió;
  - el menú único funciona;
  - "¿Quién está viendo?";
  - el teclado de búsqueda grande con el QR para controlar desde el celular;
  - letras de 20 px o más en las pantallas de uso (excepto el panel);
  - en el reproductor, Reproducir enfocado al llegar y Atrás por capas.
- **Panel:** "Tu servidor en 5 pasos".
- **Computadora:** Lighthouse 96–99, sin desbordes y sin errores propios en la consola.

---

## 3. Tiempos reales (servidor libre, uno por uno)

| | Celular | TV |
|---|---|---|
| **Abrir la app en frío** | **7.3 s** | **8.3 s** |
| Películas | 1.3 s | 1.3 s |
| Música | 0.6 s | 0.5 s |
| Detalle de película | 1.6 s | 1.0 s |
| Serie / álbum / artista | 0.8–1.1 s | 0.4–0.7 s |
| **Buscar** | **2.8 s** | **5.6 s** |
| **Panel** | **6.1 s** | 0.3 s |
| Salud de bibliotecas / Próximamente | 0.4–0.6 s | 0.6–0.7 s |

| Música (computadora, servidor libre) | Medido | Meta |
|---|---|---|
| De "Reproducir" a que suena | 4.2 s | ≤ 1.5 s |
| Siguiente canción | 2.2–2.5 s | ≤ 0.6 s |
| Radio del artista | 4.1 s | ≤ 1.5 s |
| Silencio entre canciones | **0 ms** ✅ | ≤ 100 ms |

En la verificación con carga: Siguiente en TV llegó a **4.6 s**, y en el celular a 1.6–1.9 s.

---

## 4. Problemas, de más a menos grave

Cada problema dice en qué modos pasa (🖥 computadora, 📱 celular, 📺 TV, 🚗 auto), la evidencia, el prompt para Claude Code y cómo verificarlo. El repositorio de cada prompt va entre paréntesis.

### 🔴 Críticos

#### X1. Una actualización deja la app atascada en el logo
- **Modos:** 🖥 📱 📺
- **Qué vive el usuario:** si abre la app mientras se publica una versión nueva, se queda **para siempre** en el logo de Cosmic, sin mensaje ni reintento. Lo mismo puede pasar con la app de TV o la instalada, si guardaron la página vieja.
- **Evidencia:**
  - a las 18:01 GMT se publicó una versión durante el recorrido;
  - en los cuatro dispositivos, Perfil, Preferencias, ¿Quién está viendo? y un detalle pidieron `runtime.4e9e5a1b….bundle.js`, recibieron **404** y quedaron en el logo;
  - minutos después el mismo archivo respondía 200, así que durante la copia los archivos viejos desaparecieron antes de que estuvieran los nuevos.
- **Prompt (jellyfin-web + jellyfin-cosmic):**
  > En Jellyfin Cosmic, si la app se abre mientras se publica una versión nueva, un archivo de arranque (`runtime.<hash>.bundle.js`) responde 404 y la app se queda para siempre en el logo, sin mensaje ni reintento (visto el 30-11 en celular, iPhone, computadora y TV). Resuélvelo en tres capas:
  > (1) **Web (`jellyfin-web`):** en `src/index.html` o el primer script, detecta si un script o CSS de arranque falla (`error` en `<script>`, `ChunkLoadError`). Muestra "Actualizando Jellyfin Cosmic…" y recarga una vez sin caché a los 2 s; si vuelve a fallar, "No se pudo cargar la app" con Reintentar. Ninguna falla de arranque debe dejar solo el logo más de 15 s.
  > (2) **Service worker (`src/serviceworker.js`):** cuando haya una versión nueva, que la nueva conviva con la vieja hasta que todas las pestañas usen la nueva. Muestra un aviso "Hay una versión nueva — Actualizar" en vez de cambiar archivos debajo de una página abierta, y borra la caché vieja solo después.
  > (3) **Publicación (`jellyfin-cosmic`, scripts de empaquetado e instalación):** copia la web nueva en una carpeta aparte y cambia de golpe (renombrar o enlace simbólico), conservando los archivos con hash de la versión anterior al menos 7 días, para que las páginas abiertas sigan funcionando.
  >
  > Comprueba abriendo la app, publicando otra versión y navegando sin recargar. Luego, simulando un 404 del runtime con una ruta de Playwright (`page.route`), debe aparecer el aviso y recuperarse.
- **Verificar:**
  - automático: `verificar.cjs --area recorrido`, con 0 fallos de red;
  - manual: publicar con la app abierta en AND, IOS y TVG.

#### X2. Abrir la app tarda 7 a 8 segundos y el Inicio del celular es pesado
- **Modos:** 📱 📺 (la computadora está bien)
- **Evidencia:**
  - arranque en frío: 7.3 s en celular y 8.3 s en TV;
  - Lighthouse del Inicio en celular: **32/100**, imagen principal a los **14.3 s**, bloqueo de 1.8 s y saltos de diseño de 0.15;
  - Películas en celular: 68/100 y saltos de 0.16;
  - el peso bajó a 1.5 MB y ya no se descarga la prueba de velocidad (✅).
- **Prompt (jellyfin-web):**
  > Haz que Jellyfin Cosmic abra en 3 s o menos en el celular y en 4 s o menos en la TV. Hoy tarda 7.3 s y 8.3 s, y Lighthouse da 32/100 en el Inicio del celular: imagen principal a 14.3 s, 1.8 s de bloqueo y saltos de diseño de 0.15.
  > (1) **Medir:** mide qué espera el arranque antes de pintar el Inicio (Performance de DevTools con CPU ×4 y "Fast 4G"); probablemente consultas en serie al servidor (información pública, usuario, vistas, preferencias, perfiles, ¿quién está viendo?) y scripts que se cargan antes de tiempo.
  > (2) **Pintar antes:** pinta el armazón del Inicio con la última versión guardada (TanStack Query persistido en IndexedDB) mientras llegan los datos nuevos; haz en paralelo las consultas independientes; difiere con `requestIdleCallback` todo lo que no se ve (Próximamente, escaneo, SyncPlay, Cast, Universos).
  > (3) **Imagen principal:** pídela al tamaño de la pantalla con `fetchpriority=high`, con alto y ancho reservados para que no haya saltos (CLS < 0.1); las demás, con `loading=lazy`.
  > (4) **Saltos en Películas:** reserva el tamaño de tarjetas y pestañas.
  >
  > Meta: `verificar.cjs --area rendimiento` con celular ≥ 70, LCP ≤ 4 s, TBT ≤ 600 ms y CLS ≤ 0.1, y arranque medido ≤ 3 s en celular.
- **Verificar:**
  - automático: `--area rendimiento,recorrido --disp movil,movil-gama-baja,tv,tv-barata`;
  - manual: ANDb y CCG en frío.

#### X3. Con la sesión vencida la pantalla queda vacía (empeoró)
- **Modos:** 🖥 📱 📺
- **Qué vive el usuario:** si el servidor cierra su sesión (cambió la contraseña, borraron el dispositivo o venció el token), Películas se queda con tarjetas vacías para siempre. Antes lo llevaba al inicio de sesión; ahora no.
- **Evidencia:** prueba `conectividad`: con todas las respuestas en 401, se queda en `#/movies` con esqueletos.
- **Prompt (jellyfin-web):**
  > En Jellyfin Cosmic, cuando el servidor responde 401 (sesión vencida o revocada), la pantalla se queda con tarjetas de carga vacías; antes mandaba al inicio de sesión. Haz que cualquier 401 de la API (SDK y `ApiClient` viejo, también dentro de TanStack Query) cierre la sesión local de ese servidor y lleve a `#/login` con `url=<ruta actual>` y el aviso "Tu sesión terminó. Vuelve a entrar". En TV, que sea "¿Quién está viendo?" si hay perfiles guardados. Que no entre en bucle si el 401 viene del propio inicio de sesión. Comprueba con `node ux-review/scripts/auditoria/conectividad.cjs movil` (`sesionVencidaVaAlLogin` = true) y revocando el dispositivo desde Panel → Dispositivos con la app abierta.

#### X4. Sin internet no se llega a Descargas
- **Modos:** 📱 (también 🖥 cuando haya descargas en computadora)
- **Qué vive el usuario:** sin señal, la app abre (✅) pero muestra "No se puede conectar con el servidor" con Reintentar y Cambiar servidor, y **no deja ir a Descargas**. Ir a `#/downloads` muestra lo mismo. Justo cuando las descargas hacen falta, no se pueden usar.
- **Prompt (jellyfin-web):**
  > En Jellyfin Cosmic, al abrir la app sin conexión (con el service worker ya instalado), la pantalla "No se puede conectar con <servidor>" solo ofrece Reintentar y Cambiar servidor, y navegar a `#/downloads` muestra lo mismo. Haz que:
  > (1) si no hay red y el dispositivo tiene descargas, la app abra directo en Descargas, con una franja "Sin conexión — viendo tus descargas";
  > (2) la pantalla de error de conexión tenga siempre el botón "Ir a Descargas" (si hay descargas);
  > (3) la ruta `#/downloads` y el reproductor de descargas funcionen sin el servidor: no deben depender de `System/Info`, del usuario ni de las vistas.
  >
  > Comprueba con `conectividad.cjs movil` (`descargasSinConexion` = true) y en un Android real: descargar, modo avión, cerrar y abrir, y reproducir.

### 🟠 Altos

#### A1. La música tarda en empezar y en cambiar de canción
- **Modos:** 🖥 📱 📺 🚗
- **Evidencia (servidor libre, computadora):**
  - arranque 4.2 s; Siguiente 2.2–2.5 s; radio del artista 4.1 s;
  - con carga: Siguiente 4.6 s en TV y 1.6–1.9 s en celular.

  Tu otra sesión ya encontró parte de la causa en el servidor: un disco compartido y lento.
- **Prompt (jellyfin-web + jellyfin):**
  > En Jellyfin Cosmic, la música tarda 4.2 s en empezar, 2.2–2.5 s en pasar a la siguiente (4.6 s en TV) y 4.1 s en arrancar la radio del artista, con el servidor libre (`ux-review/scripts/auditoria/musica.cjs`).
  > (1) **Siguiente instantáneo:** la siguiente canción ya está precargada para el paso sin pausas. Úsala también cuando el usuario toca Siguiente, y precarga la siguiente de la siguiente. Al tocar Siguiente debe sonar en 0.3 s o menos.
  > (2) **Arranque:** mide en el servidor (`jellyfin`) qué tarda en `/Audio/{id}/universal` y en el `PlaybackInfo` previo (registros de respuestas lentas). Si el disco compartido es la causa, guarda en caché en disco local o en memoria los primeros segundos de las canciones de "Escuchado recientemente", "Siguiente" y las primeras de cada radio, y pide reproducción directa sin consultar de nuevo lo que ya se sabe del álbum.
  > (3) **Radio:** que `/MusicHub/Radio/...` devuelva las primeras 3 canciones en 0.5 s o menos (puedes precalcularlas para los artistas más escuchados) y que la web empiece a reproducir la primera mientras pide el resto.
  >
  > Meta con `verificar.cjs --area musica`: arranque ≤ 1.5 s (computadora), ≤ 2.5 s (celular), ≤ 2 s (TV); Siguiente ≤ 0.6 s; radio ≤ 1.5 s.

#### A2. Android Auto: no registra lo que se escucha y no tiene nada de Cosmic
- **Modo:** 🚗 (app de Android en el celular, conectada al auto)
- **Evidencia (código de `jellyfin-cosmic-tv`):**
  - **Lo que existe:** el manifiesto declara Android Auto (`automotive_app_desc` con "media") y un `MediaLibraryService` (`sessionbrowser/LibraryService.kt`) con su propio ExoPlayer.
  - **Lo que navega:** bibliotecas → álbumes, artistas, géneros, listas, favoritos, recientes y sugeridos, con búsqueda por voz. Todo heredado de Jellyfin.
  - **No informa la reproducción al servidor:** en `sessionbrowser/` no hay `reportPlaybackStart`/`Progress`/`Stopped`; solo el reproductor de video lo hace. Lo que se escucha en el auto **no cuenta** para "Escuchado recientemente", "Tu año en música", las radios ni las mezclas.
  - **No usa nada de Cosmic:** ni "Radio de tu biblioteca", ni radios de artista, ni ánimos, ni mezclas, ni "Me gusta", ni listas inteligentes, ni radio en vivo.
  - **Puede trabar el arranque:** `LibraryService.onCreate` hace `runBlocking { loadSavedServerUser() }`, que puede congelar el arranque en el auto si el servidor tarda.
  - **Instalación:** una app instalada fuera de Play Store solo aparece en Android Auto si se activan las "Fuentes desconocidas" en los ajustes de desarrollador de Android Auto. Hay que explicarlo en el README.
- **Prompt (jellyfin-cosmic-tv):**
  > En la app de Android de Jellyfin Cosmic (`jellyfin-cosmic-tv`, `app/src/main/java/org/jellyfin/mobile/sessionbrowser/`), mejora Android Auto:
  > (1) **Registrar la reproducción:** informa al servidor el inicio, el progreso cada 10 s, la pausa y el final de cada canción (`playStateApi.reportPlaybackStart/Progress/Stopped`), como hace el reproductor de video, para que cuente en "Escuchado recientemente", "Tu año en música" y las radios.
  > (2) **Raíz de navegación con Cosmic**, en este orden: "Para ti" (Radio de tu biblioteca, Escuchado recientemente, tus Mezclas), "Radio" (Radio de tu biblioteca, Rarezas, Viaje en el tiempo, Radios de tus artistas, ánimos), "Tu música" (Me gusta, Listas, Artistas, Álbumes), "Descargadas" y "Audiolibros". Usa los endpoints de `/MusicHub` (Radio, Mixes, Moods) y la cola infinita de las radios (pedir más cuando queden 3).
  > (3) **Botones en la pantalla del auto:** "Me gusta" y "Iniciar radio" (acciones personalizadas de `MediaSession`).
  > (4) **Arranque:** quita el `runBlocking` de `LibraryService.onCreate`; carga el usuario de forma asíncrona y, si no hay sesión o servidor, muestra un elemento "Abre Jellyfin Cosmic en el celular para iniciar sesión".
  > (5) **Voz:** que "reproduce <artista>" arranque la radio del artista, y "pon música" la Radio de tu biblioteca.
  > (6) **README:** cómo activar las fuentes desconocidas en Android Auto para la app instalada fuera de Play Store.
  >
  > Compila con `./gradlew :app:assembleDebug` y prueba con el Desktop Head Unit (DHU) de Android Auto o en un auto, siguiendo la lista 7.9 de la matriz.

#### A3. El modo auto de la web se corta en horizontal y le falta lo esencial para manejar
- **Modo:** 🚗 (celular en el soporte del auto, sobre todo iPhone, que no tiene Android Auto para esta app)
- **Evidencia:** captura del modo auto en 390×844 y 844×390:
  - en horizontal, **"Radio de tu biblioteca" queda cortado** abajo;
  - en vertical, un gran espacio vacío y sin portada;
  - **no hay tiempo** (cuánto lleva y cuánto falta), ni adelantar o retroceder, ni "Me gusta", ni voz;
  - solo se llega desde "⋯" del reproductor completo (3 toques).
- **Prompt (jellyfin-web):**
  > Mejora el modo auto del reproductor de música de Jellyfin Cosmic (`src/apps/modern/components/Player/CarMode.tsx` y `carMode.scss`):
  > (1) **Horizontal**, como va el celular en el soporte: portada a la izquierda; título, artista y barra de tiempo grande a la derecha; los 3 botones gigantes abajo. Todo dentro de la pantalla en 844×390, 740×360 y 667×375, sin scroll.
  > (2) **Vertical:** la portada grande arriba (hoy queda un hueco vacío).
  > (3) **Contenido:** el tiempo transcurrido y restante grande; botones de retroceder y adelantar 15 s en audiolibros y podcasts; "Me gusta" de un toque; "Radio de tu biblioteca" y "Radio del artista".
  > (4) **Acceso:** un botón 🚗 visible en el minirreproductor y en el reproductor completo, no solo en "⋯"; y opción en Preferencias → Reproducción para "Abrir el modo auto al conectar al Bluetooth del auto" (cuando `navigator.mediaSession` o el sistema lo permitan; si no, ocultar la opción).
  > (5) **Pantalla y gestos:** que la pantalla no se apague mientras está abierto (Wake Lock API); deslizar a izquierda o derecha cambia de canción.
  >
  > Comprueba con capturas en esos tamaños y en un iPhone real en el soporte del auto.

#### A4. Accesibilidad: cientos de problemas graves
- **Modos:** 🖥 📱 📺
- **Evidencia (axe):**
  - **celular:** 3 críticos y 108 graves;
  - **computadora:** 135 graves;
  - **TV:** 34 graves.

  Por tipo:
  - contraste insuficiente: 92–106 elementos en Inicio, detalle, Buscar y Próximamente;
  - listas mal formadas: 18 (menú del panel y de Preferencias);
  - círculos de carga sin nombre: 9–11 (panel);
  - **botones sin nombre** (críticos): 3 en Panel → Usuarios;
  - `aria-label` en `span` sin rol: 2.
- **Prompt (jellyfin-web):**
  > Corrige las violaciones graves y críticas de axe en Jellyfin Cosmic:
  > (1) **Contraste:** sube a 4.5:1 o más los textos secundarios del Inicio, el detalle, Buscar y Próximamente (sobre todo los grises sobre fondos con imagen: agrega un degradado oscuro detrás del texto).
  > (2) **Listas:** en los menús laterales del panel y de Preferencias, envuelve cada `ListItemButton` en un `ListItem`.
  > (3) **Círculos de carga:** `aria-label` con "Cargando" en cada `CircularProgress` del panel.
  > (4) **Panel → Usuarios:** nombre en los 3 botones de ícono y cambia los `span[aria-label]` por un elemento con rol.
  >
  > Comprueba con `node ux-review/scripts/verificar.cjs --area accesibilidad`: 0 críticos y 0 graves en celular, computadora y TV.

#### A5. En el celular la letra es demasiado pequeña y los botones no llegan al tamaño del dedo
- **Modo:** 📱 (y tableta)
- **Evidencia (legibilidad):**
  - **letra mínima:** 9.4 px en celular y **8.5 px en iPhone SE**. Son las calificaciones ("5.9"), los chips de género ("Aventura"), "13 episodios nuevos", los títulos de sección del menú ("Preferencias", "Administración") y las tarjetas del panel;
  - **81 botones de menos de 44 px:**
    - la **barra inferior** (40×42), que además volvió a tener **8 iconos**: Inicio, Próximamente, Descargas, Buscar, SyncPlay, Transmitir, Escaneo y Perfil;
    - las pestañas de las bibliotecas (43×35);
    - los botones del detalle (43×43);
    - "Personalizar menú" (34×34).
- **Prompt (jellyfin-web):**
  > En Jellyfin Cosmic, en celulares y tabletas:
  > (1) **Letra:** ningún texto visible por debajo de 12 px. Sube las calificaciones, los chips de género, "N episodios nuevos", los títulos de sección de los menús y los textos de las tarjetas del panel.
  > (2) **Tamaño táctil:** todos los botones y pestañas de 44×44 px o más (48 en Android): la barra inferior, las pestañas de las bibliotecas, los botones del detalle y "Personalizar menú".
  > (3) **Barra inferior:** como máximo 5 elementos: Inicio, Buscar, Descargas (si hay), Más y el perfil. SyncPlay, Transmitir, Próximamente y el escaneo pasan a "Más".
  >
  > Comprueba con `node ux-review/scripts/verificar.cjs --area legibilidad`: letra ≥ 11 px y 0 botones menores de 44 px en movil, movil-pequeno, iphone-se y tablet.

#### A6. TV: detalles del reproductor y del detalle
- **Modo:** 📺
- **Evidencia:**
  - **Reproductor (solo con el control):**
    - → adelanta 30 s **sin mostrar la miniatura de la escena**;
    - ↑ lleva el foco a SyncPlay, arriba, en vez de abrir audio y subtítulos;
    - aparecen **"Pantalla en pantalla" y "Pantalla completa"**, que no sirven en la tele.
  - **Detalle de serie:**
    - los **episodios no muestran el foco**;
    - ↑ desde Reproducir enfoca la etiqueta **"IMDb 7.2"**, un enlace externo inútil en la tele;
    - al volver con Atrás desde el Inicio, el foco puede quedar **fuera de la pantalla**.
  - **Pantallas:**
    - títulos cortados con "…" en el detalle;
    - Universos con tarjetas sin imagen;
    - el **calendario de Próximamente ilegible** (≈10 px);
    - **"Descargas" existe en TV** con "solo en celulares" y un círculo de carga;
    - el panel con letra de 17.8 px.
- **Prompt (jellyfin-web):**
  > Termina la experiencia de TV de Jellyfin Cosmic (`layoutManager.tv`):
  > (1) **Reproductor** (`src/apps/legacy/controllers/playback/video` y el OSD Cosmic):
  >    - → y ← con los controles ocultos adelantan o retroceden 10 s mostrando la miniatura de trickplay sobre la línea de tiempo;
  >    - ↑ abre el panel de audio y subtítulos;
  >    - ↓ abre los episodios o capítulos;
  >    - oculta "Pantalla en pantalla" y "Pantalla completa".
  > (2) **Detalle de serie** (`cosmicTvEpisode`):
  >    - foco visible (borde y aumento) en cada episodio;
  >    - las etiquetas IMDb, Rotten y TMDb no enfocables en TV;
  >    - después de Atrás, el elemento enfocado debe quedar siempre visible (`scrollIntoView` con margen).
  > (3) **Títulos largos** en el detalle: hasta 2 líneas antes de cortar.
  > (4) **Universos:** si no hay arte, un collage de pósters de sus películas.
  > (5) **Próximamente en TV:** vista Lista por defecto, con texto de 22 px o más.
  > (6) **Descargas:** oculta la ruta y el acceso en TV.
  > (7) **Panel en TV:** letra mínima de 20 px.
  >
  > Comprueba con `verificar.cjs --area tv,legibilidad --disp tv,tv-barata` y en la BRAVIA con el control.

#### A7. Buscar y el Panel tardan
- **Modos:** 📱 📺
- **Evidencia:** Buscar tarda 2.8 s en celular y **5.6 s en TV**; el Panel, 6.1 s en celular (servidor libre).
- **Prompt (jellyfin-web + jellyfin):**
  > En Jellyfin Cosmic, la pantalla Buscar tarda 2.8 s en celular y 5.6 s en TV en mostrarse, y el Panel 6.1 s en celular (servidor libre). Mide qué consultas esperan ("Lo más visto esta semana", "Continuar viendo", "Últimos medios"; en el panel, el monitor de recursos y las actividades). Muestra la pantalla al instante con el campo de búsqueda enfocado y carga cada fila por separado, con esqueleto. Las consultas de más de 1 s, optimízalas en el servidor o guárdalas en caché unos minutos. Meta: Buscar visible en 0.5 s o menos y con filas en 1.5 s o menos; Panel en 1.5 s o menos.

### 🟡 Medios

| # | Problema | Modos | Prompt (jellyfin-web salvo que se indique) |
|---|---|---|---|
| M1 | **Estados vacíos sin salida:** "TV en vivo" está en el menú pero, aunque el sintonizador está "Ok", no hay programas y solo dice "Nada aquí". Listas dice "Nada aquí" sin "Crea tu primera lista". Descargas muestra "Todavía no hay descargas" y un círculo que gira sin parar. Una ruta de biblioteca que no existe queda en blanco | 🖥 📱 📺 | "En Jellyfin Cosmic, reemplaza los 'Nada aquí' por estados vacíos útiles. **TV en vivo** sin guía: 'Aún no hay programación. Pídele a quien administra el servidor que configure la guía' (con enlace al panel para administradores), y oculta TV en vivo del menú si no tiene canales. **Listas** sin listas: 'Crea tu primera lista' con el botón. **Descargas**: quita el círculo de carga cuando ya se sabe que no hay descargas. **Ruta de una biblioteca que no existe**: redirigir al Inicio" |
| M2 | **El calendario de Próximamente en el celular** muestra 3 columnas cortadas | 📱 | "En el celular, Próximamente abre en vista Lista por defecto y, en Calendario, muestra una semana a la vez con las 7 columnas completas" |
| M3 | **Textos en inglés en metadatos:** "Missing" en un episodio faltante; "Season 1" | 📱 🖥 📺 | (web) "Traduce el estado 'Missing' → 'Falta en la biblioteca'"; (jellyfin) "Nombra las temporadas sin título como 'Temporada N' en el idioma de la biblioteca" |
| M4 | **"Mix instantáneo" en la página de álbum**, mientras el artista ya tiene "Iniciar radio" | 🖥 📱 📺 | "En la página de álbum y en los menús de canción, reemplaza 'Mix instantáneo' por 'Iniciar radio' (`/MusicHub/Radio/album` o `/track`), igual que en el artista" |
| M5 | **Descargas en computadora** todavía dice "solo en celulares y tabletas" | 🖥 | "Permite descargar en computadoras con HTTPS (`navigator.storage.persist()`, mostrando el espacio) o, si no se va a hacer, oculta Descargas en computadora" |
| M6 | **Fire TV:** el botón de voz aparece aunque no haya reconocedor (al pulsarlo sale un aviso) | 📺 | (jellyfin-cosmic-tv) "Expón `NativeInterface.canVoiceSearch()` (si hay reconocedor de voz) y que la web oculte el 🎤 si devuelve false" |
| M7 | **El monitor de errores del recorrido** contó como "lentas" 17–21 pantallas por dispositivo, por la carga en paralelo y el arranque en frío | — | (herramienta) Medir el tiempo de pantalla navegando dentro de la app, como en la sección 3, y dejar el arranque en frío como métrica aparte |

---

## 5. Ideas nuevas para una experiencia única

| # | Idea | Modos | Por qué |
|---|---|---|---|
| N1 | **"Qué hay de nuevo"** después de cada actualización: una tarjeta con 3 novedades y "Probarlo" | 🖥 📱 📺 | Lo que hace tu otra sesión cada día nadie lo descubre si no se lo cuentan |
| N2 | **Android Auto y modo auto unidos**: los mismos accesos ("Para ti", "Radio", "Me gusta") en el auto y en el modo auto web | 🚗 | Una sola experiencia de manejo |
| N3 | **"Continuar en…"**: pasar lo que suena del celular a la tele o al auto con un toque (ya existe "Reproducir en"; ponerlo en el minirreproductor) | 📱 📺 🚗 | Llegar a casa y seguir en la tele |
| N4 | **Descargas automáticas para el viaje**: "Mantener descargado: Me gusta, las 2 primeras mezclas y el siguiente episodio de tus series" con un límite de espacio | 📱 🚗 | Llegar al auto o al avión con todo listo |
| N5 | **Perfil "Manos libres"**: en el celular, comandos de voz en la app ("siguiente", "me gusta", "radio de…") con el reconocimiento del sistema | 📱 🚗 | Seguridad al manejar |
| N6 | **Pantalla de inicio por momento del día**: en la mañana, noticias y música para empezar; en la noche, series y "Seguir viendo" primero | 🖥 📱 📺 | Se siente hecha para cada persona |

---

## 6. Orden recomendado

1. **X1** (la actualización atasca la app) y **X3** (sesión vencida): cortos y afectan a todos.
2. **X4** (Descargas sin red) y **A1** (música rápida): lo más usado.
3. **A2** (Android Auto que registra lo escuchado y usa Cosmic) y **A3** (modo auto web).
4. **X2** (arranque y rendimiento del celular), por pasos.
5. **A5** (legibilidad y tamaño táctil), **A4** (accesibilidad) y **A6** (TV).
6. **A7**, **M1–M7** y las ideas **N1–N6**.

Después de cada una, `/aplicar-mejoras` corre la verificación de su fila en la matriz (sección 6) y la marca **Hecho en simulación**, **Hecho** o **Hecho (falta X)**.
