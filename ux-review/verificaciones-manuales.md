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

