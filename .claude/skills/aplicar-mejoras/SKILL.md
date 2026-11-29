---
name: aplicar-mejoras
description: Aplica las mejoras de un informe de ux-review/informes una por una - toma la siguiente pendiente, la implementa, la comprueba, hace commit y la marca como hecha en ux-review/progreso.md. Úsalo con /aplicar-mejoras, opcionalmente seguido del informe y de qué mejoras hacer (por ejemplo "/aplicar-mejoras tv P2" o "/aplicar-mejoras tv fase 1").
---

Aplica mejoras de los informes de revisión de Jellyfin Cosmic.

Lo que pidió el usuario: $ARGUMENTS

## 1. Elegir qué hacer

1. **Informe:** si el usuario nombró uno ("tv", "auditoria", "2026-11-26"), usa el archivo de `ux-review/informes/` cuyo nombre lo contenga; si no, el más reciente.
2. **Avance:** lee `ux-review/progreso.md`. Si no existe, créalo con una tabla por informe que liste cada mejora con prompt (los títulos `P1`, `P2`… o `C1`, `A1`, `M1`… del informe), con las columnas Mejora, Repositorio, Estado y Commit.
3. **Qué ya está hecho:** antes de empezar, revisa `git log --oneline -30` por si alguna mejora ya se hizo en otra sesión, aunque no figure en el avance. Si el commit lo deja claro, márcala como "Hecho" con ese commit; si no estás seguro, compruébalo en el código.
4. **Qué mejora tomar:**
   - si el usuario nombró una ("P2") o una fase ("fase 1"), haz esas;
   - si no, toma **la primera pendiente** del informe en su orden.
5. **Repositorio:** cada prompt dice en qué repositorio va (jellyfin-web, jellyfin, jellyfin-cosmic-tv).
   - Haz solo las de este repositorio (`jellyfin-web`).
   - Si la siguiente es de otro, márcala "Pendiente en <repositorio>" y dile al usuario que la corra en una sesión de ese repositorio, con el prompt completo para copiar.
   - Si un prompt toca dos repositorios, haz la parte de este y deja anotada la otra.

## 2. Hacerla

0. **Lee la fila de la mejora en `ux-review/matriz-dispositivos.md`** (sección 6): qué comprobar, qué áreas automáticas deben pasar y en qué aparatos reales hay que probar. Si la mejora no está en la matriz, agrégala primero a la sección 6.6 con el mismo formato. Ten en cuenta a todas las personas de la sección 3 (adultos mayores, lector de pantalla, solo teclado, niños, otros idiomas) y los dispositivos de la sección 2: **lo que hagas debe funcionar en celular Android e iPhone, tableta, computadora (Chrome, Edge, Firefox, Safari) y TV (con el control remoto)**, salvo que la mejora sea explícitamente de un solo modo.
1. **Lee el prompt del informe completo** y trátalo como la instrucción principal. Si el código cambió desde que se escribió el informe (rutas, nombres o algo ya resuelto en parte), adáptate al código actual y anota la diferencia.
2. **Mira primero el código involucrado** y respeta el estilo del proyecto: tema Cosmic, textos con `globalize.translate` en `src/strings/en-us.json` y los cinco archivos en español (`es.json`, `es-mx.json`, `es-ar.json`, `es_419.json`, `es_DO.json`), tratando de "tú".
3. **Un cambio del tamaño del prompt.** No arregles otras cosas de paso; si ves algo, anótalo al final para el usuario.

## 3. Comprobarla

No la des por hecha si algo falla.

1. **Siempre:** `npm run lint`, `npm run build:check` y `npm test`.
2. **Verificación por dispositivo**, con las áreas y perfiles de su fila en la matriz. Por ejemplo:
   ```bash
   node ux-review/scripts/verificar.cjs --area musica
   node ux-review/scripts/verificar.cjs --area tv,legibilidad --disp tv,tv-barata
   node ux-review/scripts/verificar.cjs --area recorrido,legibilidad,accesibilidad --disp movil,iphone,tablet,escritorio,tv
   ```
   - Usa `COSMIC_URL`, `COSMIC_USER` y `COSMIC_PASS` (y `NODE_USE_ENV_PROXY=1` si hay proxy). La primera vez instala `npm i --no-save axe-core lighthouse` y `npx playwright install chromium webkit firefox`.
   - El servidor debe tener tu cambio. Si `COSMIC_URL` apunta a un servidor que todavía no lo tiene, levanta la web en local (`npm start`, con el servidor como backend) o di que la verificación queda pendiente del despliegue.
   - Lee `ux-review/salida/auditoria/verificacion.md`. **Todas las metas de las áreas de la mejora deben estar ✅**, y ninguna métrica que antes pasaba puede pasar a ❌ (compara con la última verificación si la hay).
   - Un 🟡 "pasa (simulado)" significa que el motor de ese aparato no estaba instalado (por ejemplo WebKit para iPhone): cuenta como pendiente de prueba real.
3. **Pruebas manuales:** di cuáles de la sección 7 de la matriz corresponden a esta mejora y en qué aparatos. Revisa `ux-review/verificaciones-manuales.md` para ver si ya se hicieron. Si hay un aparato conectado por `adb` (Android o la tele), haz tú la parte que se pueda (instalar, navegar con `adb shell input keyevent`, capturas). Si no, deja la lista exacta de pasos para el usuario.
4. Si una comprobación falla por algo que no tocaste, dilo con la salida, en vez de ocultarlo.

## 4. Cerrar

1. **Commit** en la rama actual, con un mensaje en español que diga qué cambia para el usuario y que mencione la mejora (por ejemplo "TV: menú único a la izquierda (informe TV, P2)").
2. **Avance:** en `ux-review/progreso.md`, usa los estados de la sección 8 de la matriz:
   - **"Hecho en simulación"** si pasó todo lo automático pero faltan las pruebas manuales obligatorias (o hubo 🟡);
   - **"Hecho"** solo con las pruebas manuales registradas en `ux-review/verificaciones-manuales.md`;
   - **"Hecho (falta X)"** si solo falta un aparato;
   - **"Parcial"** con el motivo si alguna meta no se cumple.

   Agrega el hash del commit y el resumen de la verificación (por ejemplo "musica ✅ 4/4 perfiles, iPhone 🟡"). Inclúyelo en el mismo commit o en uno inmediato.
3. **Push:** sube la rama solo si el usuario lo pidió en esta sesión.
4. **Responde al usuario con:**
   - qué cambió, en 2 o 3 líneas, desde lo que ve el usuario;
   - qué comprobaste y el resultado, con la tabla de `verificacion.md` resumida por dispositivo (✅, ❌, 🟡);
   - las pruebas manuales que faltan, por aparato, listas para hacer;
   - lo que quedó pendiente o que notaste de paso;
   - cuál es la siguiente mejora, para que solo escriba `/aplicar-mejoras` de nuevo.

Haz **una mejora por vez** salvo que el usuario pida varias o una fase completa. En ese caso, haz un commit por mejora y detente si alguna no pasa sus comprobaciones.
