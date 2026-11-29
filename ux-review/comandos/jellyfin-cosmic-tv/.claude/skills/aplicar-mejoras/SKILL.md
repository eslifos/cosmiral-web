---
name: aplicar-mejoras
description: Aplica en la app de TV (repositorio jellyfin-cosmic-tv) las mejoras de los informes de revisión de Jellyfin Cosmic, una por una - toma la siguiente pendiente para la app de TV, la implementa, la comprueba con Gradle (compilación, pruebas, detekt y lint), hace commit y la marca como hecha. Úsalo con /aplicar-mejoras, opcionalmente seguido del informe y de qué mejoras hacer (por ejemplo "/aplicar-mejoras tv P18" o "/aplicar-mejoras musica").
---

Aplica en la app de Android TV de Jellyfin Cosmic las mejoras de los informes de revisión.

Lo que pidió el usuario: $ARGUMENTS

## 1. Conseguir el informe y el avance

Los informes viven en el repositorio de la web (`eslifos/jellyfin-web`, rama `feature/cosmic-dark-v12.4`, carpeta `ux-review/`), no en este.

1. **Si existe `../jellyfin-web`:** haz `git -C ../jellyfin-web pull` y léelos de ahí.
2. **Si no existe:** descárgalos a la carpeta temporal (el repositorio es público):
   ```bash
   B=https://raw.githubusercontent.com/eslifos/jellyfin-web/feature/cosmic-dark-v12.4/ux-review
   curl -fsSL $B/progreso.md -o /tmp/progreso.md
   curl -fsSL https://api.github.com/repos/eslifos/jellyfin-web/contents/ux-review/informes?ref=feature/cosmic-dark-v12.4
   ```
   y luego el informe que corresponda con `curl -fsSL $B/informes/<archivo>.md`.
3. **Informe:** si el usuario nombró uno ("tv", "musica", "auditoria"), usa el archivo cuyo nombre lo contenga; si no, el más reciente.
4. **Avance de este repositorio:** está en `.claude/progreso-tv.md`. Si no existe, créalo con una tabla por informe que liste solo las mejoras que tocan la app de TV (repositorio `jellyfin-cosmic-tv`), con las columnas Mejora, Estado y Commit.
5. **Qué ya está hecho:** revisa `git log --oneline -40`; los commits de Cosmic citan la mejora ("informe TV, P12"). Marca como hechas las que ya aparezcan ahí.

## 2. Elegir qué hacer

- Si el usuario nombró una mejora (`P18`) o una fase, haz esa.
- Si no, toma la primera mejora pendiente del informe que diga `jellyfin-cosmic-tv` en su repositorio.
- Si un prompt toca la app y la web, haz la parte nativa: el puente `NativeInterface`, los intents, el reproductor nativo y las pantallas nativas. Deja anotado qué debe hacer la web (nombres de funciones del puente y eventos) para hacerlo con `/aplicar-mejoras` en `jellyfin-web`.
- Las mejoras solo de web o de servidor no se hacen aquí; si son las siguientes, díselo al usuario.

## 3. Hacerla

0. **Lee la matriz de dispositivos** (`ux-review/matriz-dispositivos.md` en `jellyfin-web`, o descárgala con `curl -fsSL $B/matriz-dispositivos.md`): la fila de la mejora en la sección 6 dice qué comprobar y en qué aparatos. Para la app de TV importan sobre todo:
   - **TVG:** la BRAVIA con Google TV, el aparato de referencia;
   - **CCG:** un Chromecast con Google TV de 2 GB, gama baja;
   - **FTV:** Fire TV, **sin servicios de Google**; lo que dependa de Google debe ocultarse o tener alternativa, nunca fallar;
   - **ATV:** Android TV antiguo;
   - **APP:** la app en un celular Android.

   Lo que agregues no debe romper el uso en el celular.
1. **Lee el prompt completo** del informe y trátalo como la instrucción principal. Si el código cambió desde que se escribió, adáptate al código actual y anota la diferencia.
2. **Sigue el estilo del proyecto:** Kotlin, inyección con Koin, Compose donde ya se use y las reglas de `detekt.yaml` y `android-lint.xml`.
3. **TV y celular:**
   - lo de TV se activa con `context.isTelevision()` (`utils/TelevisionUtils.kt`); en el celular todo debe seguir igual;
   - todo lo nuevo debe usarse solo con el D-pad: foco visible, OK, Atrás;
   - en TV, nada debe depender del tacto.
4. **Puente con la web:** las funciones nuevas para la web van en `bridge/NativeInterface.kt` con `@JavascriptInterface`, documentadas, y la web las usa solo si existen (`window.NativeInterface?.funcion`).
5. **Pruebas:** agrega pruebas unitarias en `app/src/test` para la lógica nueva.
6. **Tamaño:** un cambio del tamaño del prompt. Si ves otra cosa, anótala para el usuario.

## 4. Comprobarla

No la des por hecha si algo falla. Si un fallo no tiene que ver con tu cambio, dilo con la salida.

1. **Compilación y pruebas:**
   ```bash
   ./gradlew :app:assembleDebug
   ./gradlew :app:testDebugUnitTest
   ./gradlew detekt
   ./gradlew :app:lintDebug
   ```
   Si no hay Android SDK o JDK disponibles, dilo y no la marques como hecha.
2. **Verificación de la web en modo TV:** si la mejora cambia algo que la web muestra (puente nativo, voz, teclado, arranque), corre desde `jellyfin-web`:
   ```bash
   node ux-review/scripts/verificar.cjs --area tv,legibilidad --disp tv,tv-barata
   ```
3. **En la tele real (obligatorio para lo nativo):** con un aparato conectado por `adb` (`adb devices`):
   - instala con `./gradlew :app:installDebug`;
   - recorre la lista de la sección 7.5 (BRAVIA) o 7.6 (tele económica) de la matriz que corresponda a la mejora, con `adb shell input keyevent DPAD_UP|DPAD_DOWN|DPAD_LEFT|DPAD_RIGHT|DPAD_CENTER|BACK|MEDIA_PLAY_PAUSE` y capturas (`adb exec-out screencap -p > paso.png`);
   - mide la memoria tras el uso (`adb shell dumpsys meminfo org.jellyfin.cosmic`) y el arranque (`adb shell am start -W org.jellyfin.cosmic/org.jellyfin.mobile.MainActivity`).
4. **Aparatos que faltan:** Fire TV, Android TV antiguo y la app en un celular. Si la mejora los afecta y no están conectados, deja los pasos exactos para el usuario y anótalos en `jellyfin-web/ux-review/verificaciones-manuales.md`.

## 5. Cerrar

1. **Commit** en la rama actual, con un mensaje en español que diga qué cambia y que mencione la mejora (por ejemplo "TV: el celular como control y teclado (informe TV, P18)").
2. **Avance:** marca la mejora en `.claude/progreso-tv.md` con los estados de la sección 8 de la matriz, en el mismo commit o en uno inmediato:
   - **"Hecho en simulación":** compila y pasa las pruebas, pero falta la tele real;
   - **"Hecho":** probado en los aparatos obligatorios;
   - **"Hecho (falta X)":** solo falta el aparato X;
   - **"Parcial":** falta parte, con el motivo.

   Agrega el hash del commit.
3. **Push:** sube la rama solo si el usuario lo pidió en esta sesión.
4. **Responde al usuario con:**
   - qué cambió en la tele;
   - qué comprobaste y en qué aparatos, y el resultado;
   - las pruebas manuales que faltan, por aparato (BRAVIA, Chromecast, Fire TV, celular);
   - lo que necesita la web (para pegar en `/aplicar-mejoras` de `jellyfin-web`);
   - cómo instalar la nueva versión en la tele;
   - cuál es la siguiente mejora de la app de TV.

Haz **una mejora por vez** salvo que el usuario pida varias, con un commit por mejora.
