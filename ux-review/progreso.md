# Avance de las mejoras

Lo actualiza `/aplicar-mejoras` después de cada mejora. Estados: **Pendiente**, **Hecho**, **Parcial**, **Pendiente en <repositorio>** y **Revisar** (parece hecho por el historial, pero hay que confirmarlo en el código).

## Informe TV (`informes/2026-11-26-tv.md`)

| Mejora | Repositorio | Estado | Commit |
|---|---|---|---|
| P1 · Foco y barra | jellyfin-web | Hecho | 499691942d, f6fac0d34e |
| P2 · Menú único a la izquierda | jellyfin-web | Hecho | 7ba01884f8 |
| P3 · Tamaños para 10 pies y sin desenfoques | jellyfin-web | Hecho | 2455bccfc2 |
| P4 · Reproductor con el control remoto (el de la web, con el nativo de respaldo) | jellyfin-web + jellyfin-cosmic-tv | Hecho | 2c7cb26f13 (web), ac9cfea6 (TV) |
| P5 · Detalle para TV | jellyfin-web | Hecho | 179541a491 |
| P6 · La portada sigue al foco y tráiler automático | jellyfin-web (+ jellyfin) | Parcial: la web hecha; los tráileres no se descargan en el servidor (yt-dlp "Requested format is not available"), pendiente en jellyfin | be5942c5d1 |
| P7 · Tarjetas horizontales con logo en TV | jellyfin-web | Hecho (mejora opcional en jellyfin: BackdropTag/LogoTag en las filas) | 053b6074a3 |
| P8 · Búsqueda única para TV con voz | jellyfin-web + jellyfin-cosmic-tv | Hecho | 1bb1586a1d (web), 75bb17b9 (TV) |
| P9 · "¿Quién está viendo?" e iniciar sesión con el celular | jellyfin-web | Hecho (sin PIN: los perfiles no lo tienen) | 4cb32c56fa |
| P10 · Seguir viendo y canal en Google TV | jellyfin-cosmic-tv + jellyfin-web | Hecho | e7fd35ab (TV), 5bab34343d (web) |
| P11 · Frecuencia de pantalla, audio por HDMI y HDR | jellyfin-cosmic-tv + jellyfin-web | Hecho | 16b427e6 (TV), de9b9d37cf (web) |
| P12 · Pantallas nativas de arranque, conexión y ajustes | jellyfin-cosmic-tv + jellyfin-web | Hecho | 6567cd20 (TV), bfa12e2f81 (web) |
| P13 · Salvapantallas Cosmic | jellyfin-cosmic-tv | Hecho | 0c0b6b76 (TV) |
| P14 · Perfil infantil | jellyfin-web + jellyfin (+ jellyfin-cosmic-tv) | Hecho (servidor reconstruido; arreglos con el control probados en la BRAVIA) | 2d0827f683, 364d37dc53, d1910b510f, dbecb12133 (web), 55cb827713 (servidor), 717f33f8 (TV) |
| P15 · Guía de TV en vivo para el control | jellyfin-web | Hecho (la vista previa muestra la imagen del programa, no el video del canal) | 7e256b56d6 |
| P16 · Música a pantalla completa | jellyfin-web | Hecho (portada, letra, colores del álbum y cola ya existían; ahora a pantalla completa en TV con el control) | 17ca54f16f |
| P17 · Voz con el Asistente | jellyfin-cosmic-tv + jellyfin-web | Hecho (probado en la BRAVIA con el intent del Asistente) | f94fbe9e (TV), 74725f52f4 (web) |
| P18 · Celular como control y teclado | jellyfin-web | Hecho (solo web; probado con dos navegadores en local y el QR en la BRAVIA; falta probarlo con un celular real) | 90ac43e5c9 |

## Auditoría completa (`informes/2026-11-25-auditoria.md`)

| Mejora | Repositorio | Estado | Commit |
|---|---|---|---|
| C1 · Service worker sin código | jellyfin-web | Revisar | 1e7dd0e8f5 |
| C2 · Pantalla en blanco sin conexión | jellyfin-web | Revisar | 1e7dd0e8f5 |
| C3 · 5.6 MB de prueba de velocidad al abrir | jellyfin-web | Hecho en simulación (ya estaba hecho en ese commit sin registrarse: no mide al abrir, en celular o ahorro de datos solo 500 KB con tope de calidad, resultado guardado 1 h por servidor; rendimiento: pruebaVelocidadKB 0 en celular y computadora, peso del Inicio en celular 2.4 MB (antes 8.5 MB); al reproducir mide una vez y el video arranca; pruebas unitarias ✅; falta ANDb con datos móviles: revisar el consumo) | 1e7dd0e8f5 |
| C4 · Rendimiento en celular | jellyfin-web | Parcial (primera parte; las cifras anteriores de Lighthouse eran de la pantalla de inicio de sesión: corregido el script. Con sesión, celular simulado: Inicio 39 → 48–50, Películas 28 → 43–50, bloqueo 2.9 → 0.8–1.0 s, CLS ✅ 0.002 y 0.095 (Películas 0.29 → 0.03 en red local); LCP simulado sigue 16–17 s (meta 4 s) ❌. Red local real: la portada a los 1.3 s en frío (antes 1.8–3.1 s) y 0.5 s al reabrir con la caché. Hecho: 766 → 632 KB de JavaScript inicial, fuentes asiáticas solo en esos idiomas, consultas que no se ven tras la primera pantalla, logo con prioridad, salto de Películas. Falta: dividir el paquete principal (160 KB comprimidos, se ejecuta a los ~12 s de la simulación), core-js (72 KB) para navegadores modernos, el diccionario en inglés siempre cargado (98 KB) y /HomeFeed/Page en el servidor (0.7–0.9 s en frío); recorrido ✅ en computadora, celular y tele: todas las pantallas abren y el video arranca) | 4d9c3552c4 |
| A1 · Control remoto errático en TV | jellyfin-web | Revisar | c56f54d90a |
| A2 · Calendario de Próximamente en celular | jellyfin-web | Hecho en simulación (Android e iPhone simulados: sin elección guardada abre en Lista; el Calendario muestra la semana completa, 7 días de 48–51 px sin salirse del ancho, tocar o Enter elige el día y muestra sus estrenos, semana anterior y siguiente; la elección se recuerda; tableta, computadora y tele siguen con el mes; de paso, 8 errores de lint de la página corregidos; falta AND e IOS reales) | 05c389d727 |
| A3 · Géneros duplicados por idioma | jellyfin | Revisar (editor de géneros en e993c507ad) | |
| A4 · Subtítulos con error 504 | jellyfin + jellyfin-web | Revisar (e993c507ad) | |
| A5 · Panel en celular | jellyfin-web | Revisar | 48428ed6ae |
| A6 · Pantallas lentas del servidor | jellyfin + jellyfin-web | Revisar (Salud de bibliotecas en 48428ed6ae) | |
| M1 · Zoom en el celular | jellyfin-web | Pendiente | |
| M2 · Accesibilidad (axe) | jellyfin-web | Pendiente | |
| M3 · Menú "Más" del detalle | jellyfin-web | Pendiente | |
| M4 · Barra flotante en el panel de escritorio | jellyfin-web | Pendiente | |
| M5 · Escape en el reproductor y ayuda de atajos | jellyfin-web | Revisar (atajos en 8d237779fa) | |
| M6 · Descargas en computadoras | jellyfin-web | Pendiente | |
| M7 · Administración (GPU, respaldos, dispositivos) | jellyfin + jellyfin-web | Pendiente | |

## Música y revisión general (`informes/2026-11-28-musica.md`)

| Mejora | Repositorio | Estado | Commit |
|---|---|---|---|
| G1–G2 · Música sin topParentId vacía e icono "theater_comedy" | jellyfin-web | Hecho (probado en local a tamaño escritorio y celular; el icono, en la BRAVIA) | 59e476c8ac |
| MA1 · Controles del reproductor (aleatorio, repetir, me gusta, sin Detener, Siguiente en el mini) | jellyfin-web | Hecho (probado en la BRAVIA con el control; los gestos del celular falta probarlos en un celular real) | 4979ed32fa |
| MA2 · Cola "A continuación" editable | jellyfin-web | Hecho (probado con pruebas de la interfaz: teclado, mouse, dedo, quitar, vaciar y guardar; falta verlo en la tele, que quedó bloqueada en el perfil infantil, y en un celular) | 22c9eba181 |
| MA3 · Sin pausas, transiciones suaves y volumen parejo | jellyfin-web | Hecho (falta iPhone: silencio entre canciones ✅ 60/61/52 ms en Android, tableta y computadora, meta ≤ 100; iPhone 1047 ms: en iOS el sonido no se puede bajar para el relevo y no hay puente; TV ✅ probado antes) | cd3520a4fb, 2cddbbed30 |
| MA4 · Arranque más rápido | jellyfin-web + jellyfin | Parcial (web: 1.45 s en celular y computadora cuando el servidor responde normal, meta ✅; Siguiente 0.65–1.1 s; lo que queda no es del código: la base de datos (2.9 GB) está en el arreglo RAID5 de /mnt/respaldos, que comparten Plex, Sonarr y Radarr; con el arreglo al 100 % y la máquina usando swap, las consultas tardan de 0.3 a 4 s o más según la carga. El usuario decidió no moverla al SSD (2026-11-30)) | 9a69366394, fbfc56fb17 |
| MA5 · Listas que sí son listas | jellyfin-web + jellyfin | Hecho (probado en la BRAVIA: solo listas del usuario, Nueva lista, «Me gusta» con su canción y Reproducir; el servidor ya no borra los favoritos de lo que suena, 94fd4bb3cb; collage de portadas: lo hace el servidor) | 2312e7c0b5, 16f2a44d05 (web), 94fd4bb3cb (servidor) |
| MB1 · Tipos de lanzamiento y versiones | jellyfin + jellyfin-web | Hecho (falta WIN y celular; pruebas unitarias ✅ 82 servidor + 19 web; TV ✅; 14,807 álbumes clasificados: 3,326 álbumes, 9,812 sencillos, 748 EP, 239 recopilaciones, 215 en vivo, 467 remixes) | 1f790b298b (web); 5edf47309c, 6001342a7c, 7236cbcd83, d2bd3e68db (servidor) |
| MB2 · Géneros, artistas invitados y biografías | jellyfin + jellyfin-web | Hecho en simulación (servidor desplegado: géneros separados y unificados, 5,114 invitados, collage para artistas sin foto, biografías en español; web: «Álbumes con artistas mezclados» en Salud de bibliotecas, computadora y celular simulados con datos de ejemplo (12 y «Ver los 15», teclado, sin desbordar), vacía con el servidor real (hoy 0) y con error y Reintentar; lint, tipos y 368 pruebas ✅; falta WIN: revisar géneros, «Aparece en» y biografías en artistas reales) | cb7938c06c (web); 11ba3ac639, 8feb84c653, df79fba777, e7b6c27017 (servidor) |
| MC1 · Motor de radios | jellyfin | Hecho en simulación en el servidor (pruebas ✅; 13–360 ms con 70,000 canciones; falta usarlo desde la web en MC2) | 7ce1d3bbcf (servidor) |
| MC2 · Pestaña Radio y radios en todas partes | jellyfin-web | Hecho en simulación (lint, tipos y 343 pruebas ✅; publicado; falta verificar.cjs --area musica sin COSMIC_URL, y probar en TV, Android e iPhone: la tele estaba en uso) | 2f0247ba94 |
| MC3 · Mezclas personalizadas e Inicio de Música | jellyfin + jellyfin-web | Hecho (falta WIN y AND; TV ✅; tarea "Preparar tus mezclas" desplegada: 5 usuarios en 18 s; pruebas ✅ 7 servidor + 2 web) | 118dc82843, 3d2605a5d4 (web); a0c7f4b570 (servidor) |
| MC4 · Listas inteligentes | jellyfin + jellyfin-web | Hecho (falta WIN: crear, editar y borrar; TV ✅ reproducir; pruebas ✅ 7 servidor + 3 web; las canciones se eligen al abrirla, siempre al día) | 5389ac0f6a, 08e2180bad (web); 440e06d485 (servidor) |
| MD1 · Página de artista | jellyfin + jellyfin-web | Hecho (falta WIN, AND e iPhone; TV ✅; lint, tipos y 348 pruebas ✅, integración del servidor 129 ✅; falta verificar.cjs: Playwright no está instalado) | 06cfb6d60f, cd5c975748 (web); 762455e831 (servidor) |
| MD2 · Página de álbum | jellyfin-web (+ jellyfin-cosmic-tv: tecla de menú) | Hecho (falta AND e iPhone; TV ✅; lint, tipos y 352 pruebas ✅; discos, Más de y espacio del minirreproductor ya existían) | e09c12957d (web); 9fe46f4e (app TV) |
| MD3 · Minirreproductor y navegación de Música en el celular | jellyfin-web | Hecho en simulación (Android e iPhone simulados: barra de Música, mini pegado a la barra a lo ancho, deslizar arriba abre y abajo cierra; escritorio: barra fija abajo con la navegación a la derecha; musica: siguienteEnMini y agregarLista ✅ en 4/4; falta probar en celulares reales, gestos del sistema) | bbd2164cb9, 0ce85be20b |
| MD4 · Pantalla de bloqueo, auriculares y modo auto | jellyfin-web | Hecho en simulación (celular simulado: mediaSession con título, artista, 6 portadas, estado sonando/pausa y posición; modo auto desde ⋯: Siguiente y Pausar funcionan, foco en Pausar, Salir vuelve al reproductor; temporizador «Al terminar la canción»; falta en celulares reales con pantalla apagada, auriculares Bluetooth y reloj; el modo auto no se abre solo al conectar al auto: el navegador no lo reporta) | d68a1cbc25 |
| ME1 · Pantalla de ambiente | jellyfin-web | Hecho en simulación (tele simulada: aparece sola al cumplirse el tiempo del salvapantallas mientras suena música, no en pausa; portada, nombre, letra sincronizada y fondo con los colores del álbum; la primera tecla solo la cierra y la música sigue; falta en la BRAVIA: estaba en uso) | c804abef54 |
| ME2 · Tu año en música | jellyfin + jellyfin-web | Hecho en simulación (computadora, celular y tele simulados: tarjeta en el Inicio de Música, resumen con 684 min, 145 canciones, 47 artistas y los cinco más de cada lista; imagen para compartir de 1080×1350; en la tele sin Compartir; Escape cierra; el servidor lo guarda 6 h: 43 ms, la primera vez hasta 16 s y más justo tras reiniciar; falta compartir en Android e iPhone reales; los datos son las canciones escuchadas por última vez en el año, con su cuenta total) | 30092e0396 (web); b831d9d895, eafcfed6a6 (servidor) |
| ME3 · Radio en vivo por internet | jellyfin + jellyfin-web | Hecho en simulación (computadora, celular y tele simulados: estaciones de México al entrar, géneros, búsqueda por nombre con mensaje si no hay, guardar con ☆ y quitar, suena a los 5 s a través del servidor, «En vivo» en el reproductor, → no la rompe, pantalla de bloqueo con nombre, país y logo; con el control: flechas por géneros y país, OK la toca; API: búsqueda 1 s y 37 ms desde la caché, sin sesión 401, direcciones de la red de la casa rechazadas; lint, tipos, 363 pruebas web y 1,206 del servidor ✅; falta en AND, iPhone y la BRAVIA: estaba apagada) | 5e3aac3078 (web); efdf6e7b9a (servidor) |
| ME4 · Búsqueda por letra | jellyfin + jellyfin-web | Hecho en simulación (computadora, celular y tele simulados: «Por su letra» en la página de búsqueda, el buscador flotante (solo en Todo y Música) y el de la tele; «la canción que dice qué harás con to este veneno» → Lo Vas A Olvidar con su línea; «dime si me echas de menos» encuentra «meno'»; «la canción que dice» sola no busca; tocarla la reproduce y cierra el buscador; con el control llega con la flecha derecha; ~7,000 letras de LRCLIB en un índice que se prepara 5 min tras arrancar (la primera vez tardó 65 s), 40–270 ms; lint, tipos, 366 pruebas web y 1,220 del servidor ✅; de paso: el buscador flotante pedía «También te puede gustar» sin sesión (401), sus categorías salían sin traducir y tenía 18 errores de lint; falta WIN y la BRAVIA con voz; las letras que vienen dentro de los archivos de música no entran todavía) | 3ceca2b284 (web); 68ed395cd3, dd356d65ee (servidor) |
| Error · Sube el volumen antes de cambiar de canción | jellyfin-web | Hecho en simulación (la mezcla DJ ponía la copia de la canción que termina a volumen 1 sin normalización ni ecualizador; ahora 0.16 con −9 dB y graves, igual que la canción; el puente sin pausa ahora baja lo del ecualizador; falta que el usuario lo confirme al oído) | ec322853ba |
| ME5 · Calificación y «no me gusta» | jellyfin + jellyfin-web | Hecho en simulación (computadora, celular y tele simulados: «No me gusta» en ⋯ del reproductor pasa a la siguiente, avisa y guarda la calificación; en el menú de la canción aparece «Quitar «No me gusta»» y lo deshace; servidor: 10 canciones marcadas, 0 de 533 en radios y 0 en listas inteligentes, al quitarla vuelven; las mezclas ya hechas la quitan al abrirse; lint, tipos, 366 pruebas web, 1,220 unitarias y 129 de integración del servidor ✅; se hizo «no me gusta», no estrellas; falta AND) | 4423d7393c (web); 59f1c3d7eb (servidor) |
