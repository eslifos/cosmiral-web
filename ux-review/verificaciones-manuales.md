# Verificaciones manuales en aparatos reales

Registro de las pruebas a mano de la matriz (`ux-review/matriz-dispositivos.md`, secciones 7 y 9). Una sección por prueba, la más reciente arriba. `/aplicar-mejoras` lee este archivo para saber qué aparatos ya se probaron en cada mejora.

Formato:

```markdown
## AAAA-MM-DD · <ID de la mejora o "lista 7.x"> · <aparato, sistema y navegador o app>
- [x] Paso que funcionó
- [ ] Paso que falló ← FALLA: qué pasó
- Notas: …
- Resultado: pasa / falla → estado de la mejora
```

---

## 2026-11-29 · MD2 · TV Sony BRAVIA (Android TV), app Cosmic, con el control remoto
- [x] #333 (Paty Cantú): "Álbum · 16 pistas · 58m · 2018" y "Sello: Universal Music Group"; Satellite (P.O.D.): "Sello: Atlantic"
- [x] Mariposas, #Natural y Miento llevan la marca de las más escuchadas (25, 15 y 11 reproducciones)
- [x] OK en Miento la reproduce con las siguientes; de vuelta en el álbum, su fila resaltada con el ecualizador en lugar del número
- [ ] Menú de una canción en la tele ← FALLA: no había forma de abrirlo (la fila es un botón y Android se quedaba la tecla de menú); corregido (e09c12957d, app 9fe46f4e): la tecla de menú lo abre con Reproducir, Reproducir todos desde aquí, Agregar a la cola, Reproducir a continuación, Iniciar radio y Agregar a lista de reproducción
- [x] Reproducir a continuación sin nada sonando la reproduce (Boom); Agregar a lista abre su diálogo con el foco en la lista; Atrás lo cierra y el foco vuelve a la canción
- [x] Te puede gustar al final (antes "Más como esto"); artistas "By Giuseppe Verdi - Il Volo & …" separados en Il Volo y Plácido Domingo (servidor 976f771416)
- Resultado: pasa → MD2 "Hecho (falta AND e iPhone)"

## 2026-11-29 · Errores de foco vistos al probar MD1 · TV Sony BRAVIA (Android TV), app Cosmic, con el control remoto
- [x] Inicio de Música: abajo desde Radio de tu biblioteca enfoca Satellite y se ve (antes el borde quedaba recortado y el foco parecía perdido); derecha recorre #333 y Mar De Colores, abajo Tini Tini Tini, izquierda Lay Me Down (b2316e8653)
- [x] Derecha al final de una fila se queda ahí (antes saltaba a otra sección, fuera de la pantalla); izquierda desde Mezcla diaria 1 abre el menú y Atrás devuelve el foco a la mezcla
- [x] Pestañas de Música: el borde del foco se ve completo (Radio, Artistas)
- [x] Artistas del Álbum: Pabllo Vittar → abajo Pacho → izquierda Paces → Pablo Nouvelle → derecha Paces, Pacho → derecha el índice alfabético; ya no sube de fila (c980972790)
- Resultado: pasa

## 2026-11-29 · MD1 · TV Sony BRAVIA (Android TV), app Cosmic, con el control remoto
- [x] Paty Cantú: Populares con 5 canciones y sus reproducciones (25, 15, 11…); "Mostrar más" abre 10 (con "1 reproducción" en singular) y "Mostrar menos" las cierra; el foco se queda en el botón
- [x] OK en una canción popular (P.O.D., Alive) la reproduce con las siguientes; pausa y Atrás vuelven a la página con la mini barra
- [x] Discografía en pestañas con cuántos hay: Álbumes 4, Sencillos y EP 17, En vivo 4, Recopilaciones 1, Otras versiones 1; derecha y OK cambian de pestaña
- [x] Artistas parecidos por cómo suenan: Alvaro Soler, Cnco, Gloria Trevi, Ha-Ash…; en Prince Royce: Bad Bunny, Victor Manuelle, J Balvin, Gente De Zona…
- [x] Artista sin reproducciones (Papatinho): Populares muestra sus canciones más nuevas sin número y sin "Mostrar más" (solo 3)
- [ ] Biografía: el control no llegaba a ella, y abierta no se podía bajar a leerla ← FALLA: corregido (cd5c975748); ahora toma el foco, OK la abre y cierra, y abajo recorre los párrafos con la página desplazándose
- [x] Atrás vuelve a la lista de artistas
- Notas: Ed Sheeran no tiene reproducciones de nadie en el servidor (comprobado en la base), así que muestra sus canciones más nuevas.
- Resultado: pasa → MD1 "Hecho (falta WIN, AND e iPhone)"

## 2026-11-29 · MC4 · TV Sony BRAVIA (Android TV), app Cosmic, con el control remoto
- [x] Tus listas muestra Me gusta y las 4 listas de ejemplo con ✨ y collage: Para correr (100), Agregadas este mes (200), Tus 100 más escuchadas (100), Nunca escuchadas de tus artistas favoritos (100), y Nueva lista inteligente
- [x] OK en Para correr la reproduce
- [x] Editar abre las reglas de la lista (BPM 150–175); Atrás cierra sin guardar y el foco vuelve a Editar
- [ ] Editor: Energía salía Cualquiera y la etiqueta Ánimo tapaba el valor; Me gusta cubría la primera lista ← FALLA: corregido (08e2180bad)
- Notas: en la tele, entrar a un campo numérico abre el teclado de números de Android; la matriz pide solo reproducir en TV, el editor se prueba en la computadora.
- Resultado: pasa en TV (reproducir) → MC4 "Hecho (falta WIN: crear, editar y borrar una lista)"


## 2026-11-29 · MC3 · TV Sony BRAVIA (Android TV), app Cosmic, con el control remoto
- [x] Música abre en Inicio; orden: Radio de tu biblioteca en el saludo, Escuchado recientemente, Tus mezclas, Según tu estado de ánimo, Radios de tus artistas, En repetición, Novedades de tus artistas, Viaje en el tiempo, Tus listas, Géneros principales
- [x] Tus mezclas: 6 mezclas diarias con collage de 4 portadas y sus artistas ("Paty Cantú, #TocoParaVos y Alvaro Soler"…); OK en una la reproduce con sus 50 canciones en la cola
- [x] Radios de tus artistas: los más escuchados, con foto
- [ ] Géneros principales: salían en orden alfabético ← FALLA: corregido (3d2605a5d4); ahora Pop in Spanish, Dance, Cumbia, Trance, Techno, Latin
- Notas: "Redescubre" no apareció (nadie tiene favoritas sin escuchar en 6 meses). El perfil admin tiene el idioma en inglés en su configuración: las capturas salen en inglés.
- Resultado: pasa en TV → MC3 "Hecho (falta WIN y AND)"


## 2026-11-29 · MB1 · TV Sony BRAVIA (Android TV), app Cosmic, con el control remoto
- [x] Música → Álbumes abre en "Álbumes": 3,306 de 14,807 (sin sencillos); el filtro se recuerda al volver a abrir la app
- [x] Con el control: Abajo llega a los filtros, Izquierda/Derecha los recorre, OK filtra (Sencillos y EP 3,642 → 11,027 con todo clasificado, contando remixes; En vivo 72 → 215; Todo 14,782)
- [x] Atrás desde un álbum vuelve a la lista con el filtro y el foco donde estaban
- [x] Álbum "÷": fila "Otras versiones" con "÷ (Deluxe)", y "Más de Ed Sheeran" sin ella
- [x] Artista Ed Sheeran: Álbumes, Sencillos y EP, En vivo, Remixes, Otras versiones (÷ Deluxe, X Deluxe Edition), Aparece en
- [x] Revisión de 20 artistas al azar sobre la base real: correctos salvo "Complete Clapton", "Concierto Virtual…" y "Todo Lo Que Soy En Vivo" (etiqueta solo "Album"); corregidos y reclasificados
- Notas: falta ver la pestaña y la página del artista en la computadora (WIN) y en el celular.
- Resultado: pasa en TV → MB1 "Hecho (falta WIN y celular)"

