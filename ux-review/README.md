# Revisión de experiencia de usuario

Herramientas para revisar Jellyfin Cosmic como lo ve un usuario final y convertir lo que se encuentra en prompts para Claude Code.

| Pieza | Para qué |
|---|---|
| `.claude/agents/revisor-ux.md` | Agente que mira capturas y código, y escribe el informe con prompts |
| `.claude/skills/revision-ux/SKILL.md` | Comando `/revision-ux` que prepara todo y llama al agente |
| `.claude/skills/aplicar-mejoras/SKILL.md` | Comando `/aplicar-mejoras` que hace las mejoras de un informe una por una |
| `ux-review/progreso.md` | Qué mejoras de cada informe están hechas y en qué commit |
| `ux-review/scripts/recorrido.mjs` | Entra con un usuario y saca capturas de cada pantalla en móvil, tablet, escritorio y TV, con avisos automáticos |
| `ux-review/informes/` | Informes de cada revisión (se guardan en git) |
| `ux-review/salida/` | Capturas de cada recorrido (no se guardan en git) |

## Cómo usarlo

1. Enciende un servidor con algo de contenido (por ejemplo con `docker compose` del repositorio `jellyfin-cosmic`) y crea un usuario de prueba.
2. Define los datos de acceso:
   ```bash
   export COSMIC_URL=http://localhost:8096 COSMIC_USER=<usuario-de-prueba> COSMIC_PASS=<contraseña>
   ```
3. En Claude Code, dentro de este repositorio:
   ```
   /revision-ux
   ```
   o solo algunas pantallas: `/revision-ux home, reproductor, inicio de sesión`.
4. Abre el informe en `ux-review/informes/` y copia los prompts, uno por sesión, empezando por los de gravedad "Bloquea".

Para hacer solo el recorrido de capturas, sin el agente:
```bash
node ux-review/scripts/recorrido.mjs --solo movil,tv --rutas home,movies
```

Si tu red sale por un proxy, agrega `NODE_USE_ENV_PROXY=1`. Para ir más rápido, corre un proceso por dispositivo en paralelo, cada uno con su carpeta `COSMIC_SALIDA`.

Conviene revisar dos veces: con un usuario administrador (ve el panel) y con uno normal (ve lo que ve la familia).

## Verificar que funcione en todos los dispositivos

- `ux-review/matriz-dispositivos.md`: dispositivos, personas, redes, metas y, para **cada mejora** de los informes, qué comprobar, qué áreas automáticas deben pasar y en qué aparatos reales probarla.
- `ux-review/metas.json`: las metas medibles por dispositivo.
- `ux-review/scripts/verificar.cjs`: corre las pruebas de un área en cada perfil de dispositivo (celular, celular de gama baja, iPhone, tableta, iPad, computadora, Firefox, Safari, TV y TV económica) y dice qué pasa ✅, qué falla ❌ y qué fue simulado 🟡.
  ```bash
  node ux-review/scripts/verificar.cjs --area musica
  node ux-review/scripts/verificar.cjs --area todo --completo
  ```
- `ux-review/verificaciones-manuales.md`: registro de las pruebas a mano en aparatos reales.

Los tres comandos `/aplicar-mejoras` (web, servidor y app de TV) usan la matriz y solo marcan **"Hecho"** cuando pasan las metas automáticas y las pruebas manuales obligatorias. Si solo pasó lo automático, marcan **"Hecho en simulación"**.
