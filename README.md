# 🎧 Sincro

[Español](README.md) · [English](README.en.md) · Licencia [MIT](LICENSE)

Web app **gratis, sin cuentas y sin bots** para escuchar **lo mismo, al mismo tiempo** con tus amigos (YouTube / YT Music) mientras hablan por Discord, sin compartir pantalla. Algo así como el *Jam* de Spotify, pero con YouTube.

**Cómo funciona:** no se transmite audio. El servidor guarda el *estado* de la sala (qué video, en qué segundo, play/pausa) y cada persona lo reproduce en su navegador con el reproductor oficial de YouTube. Por eso es gratis y cada uno usa su propia cuenta (con Premium logueado en el navegador, normalmente no ves anuncios). Detalle técnico en [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md).

> **Cada grupo hospeda su propia copia** (en su PC o en un VPS). Así nadie paga un servidor central y nadie depende de nadie.

## Inicio rápido (5 minutos)

1. Instalá [Node.js](https://nodejs.org) 18 o superior.
2. Descargá este repo (botón *Code → Download ZIP*) o clonalo: `git clone https://github.com/Santiago64/Sincro-Music`
3. En la carpeta del proyecto:
   ```bash
   npm install
   npm start
   ```
4. Abrí <http://localhost:3000>, poné un nick y creá una sala.
5. **Para que tus amigos entren** desde afuera sin abrir puertos del router, usá un túnel gratuito de Cloudflare (sin cuenta):
   ```bash
   winget install Cloudflare.cloudflared      # Windows, una sola vez
   ```
   - **Windows, todo con un doble clic:** abrí **`iniciar-todo.bat`**. Arranca el servidor en una ventana y el túnel en otra, te muestra la dirección `https://algo.trycloudflare.com` y **la copia al portapapeles**. Esa es la que compartís (más el código de sala).
   - **A mano (cualquier sistema):** `cloudflared tunnel --url http://localhost:3000` en otra terminal y copiá la dirección que imprime.

   Mientras tu PC y la ventana del túnel estén abiertas, funciona. **La dirección cambia cada vez que reiniciás el túnel.**

Otras formas: [Docker](#docker), un VPS, o un túnel con dominio propio (ver [Hosting](#hosting)).

## Abrirla de nuevo cada día (resumen)

**Windows:** doble clic en **`iniciar-todo.bat`**. Si existe tu `iniciar.bat` (copia de `iniciar-EJEMPLO.bat` con tu clave y tus códigos), lo usa; si no, arranca sin buscador. Se abren dos ventanas: el servidor (tiene que decir "Sincro Music escuchando en http://localhost:3000") y el túnel, que muestra la dirección `https://….trycloudflare.com` y la copia al portapapeles. Pegásela a tus amigos junto con el código de sala.

**La dirección del túnel cambia cada vez que lo reiniciás**, así que hay que pasarla de nuevo. **Ojo con el código de búsqueda:** el navegador lo guarda *por dirección*, y como la del túnel cambia, hay que volver a pegarlo. Dos soluciones: (1) vos, que hospedás, abrí la app por **`http://localhost:3000`** (esa dirección no cambia y el código queda guardado para siempre); (2) en el botón 🔑 tocá **Copiar link con mi código**, guardalo en favoritos y cambiá el principio por la dirección del día, o simplemente agregá `#k=TU-CODIGO` al final de la dirección nueva y se carga solo.

Para actualizar la app: Ctrl + C en el servidor, reemplazá los archivos del proyecto (sin pisar tu `iniciar.bat`) y volvé a abrir `iniciar-todo.bat`. Las salas y los emotes se pierden al reiniciar.

## Lo que hace

- Salas **privadas** (se entra con código o link) y **públicas** (aparecen en una lista con nombre, oyentes y canción actual).
- Sin registro: solo elegís un **nick**.
- El **host** controla todo (play, pausa, saltar, mover la barra, quitar canciones, estilo). Puede dar **admin** ⭐ a otros, que también controlan y agregan canciones. Opcional: "todos pueden agregar" (⚙️ Sala).
- El host y los admins pueden **expulsar** (el expulsado no puede volver a esa sala).
- Si el host se va, el rol pasa solo a un admin (o al que lleva más tiempo).
- **Cola compartida**: se agregan canciones pegando el link (youtube.com, youtu.be, music.youtube.com), eligiendo si van **al final** o **siguiente**. El host/admins pueden **arrastrar** las canciones para reordenarlas (⋮⋮) o mandarlas de siguiente con ⏫.
- **Playlists**: pegá el link de una playlist y se agregan todos sus videos (hasta 50 por vez) al final o como siguientes. Se leen con el propio reproductor de YouTube, sin API key ni cuota.
- **Buscador por nombre** (opcional, necesita una API key gratis, ver más abajo).
- **Subtítulos y calidad**: el botón **CC · HD** activa los controles de YouTube solo para vos (cada uno elige los suyos). Pasá el mouse sobre el video para que aparezca la barra de YouTube (CC y ⚙). Quien **controla la sala** (host/admin) tiene además el teclado de YouTube: si adelanta el video (flechas, o **Saltar adelante** de Premium con Enter), se adelanta para todos. Los retrocesos no se propagan, y a los miembros comunes la sala los vuelve a su punto.
- **Historial** de la sala: las últimas 40 canciones; el host/admins pueden reproducirlas de nuevo (▶) o mandarlas a la cola, al final o como siguiente.
- **Pantalla completa** (⛶ sobre el video) con título, reacciones y el **chat de la sala** a un costado (se puede escribir desde ahí; el ✕ del chat lo oculta y una pestaña 💬 en el borde lo vuelve a abrir).
- **Chat** (cada uno elige el color de su **nombre** y, aparte, el de su **texto** (en 🎨 Estilo, con vista previa); si un color no se lee sobre el fondo, se aclara u oscurece solo) y **reacciones** (🔥❤️😂💀👏😭🤯👎 **más los emotes de la sala**) que flotan sobre el video y se cuentan por canción.
- **Modo oscuro** con colores personalizables y presets. El host/admins eligen el estilo de la sala; cada uno puede activar "ver mi estilo personal". Hay protección de legibilidad: no se puede aplicar a la sala un texto que casi no se lee sobre el fondo, y se avisa a todos cuando el host cambia el estilo.
- **Hora** en cada mensaje del chat (en la hora de cada persona).
- **Idiomas**: español e inglés (selector arriba a la derecha; se guarda por persona y arranca según el idioma del navegador). Para sumar otro, copiá un bloque en `public/i18n.js`.
- **Emotes personalizados**: en el chat, botón 😀 → *Agregar / administrar emotes*. Subís un PNG (el navegador lo achica solo), le ponés un nombre y se usa escribiendo `:nombre:`. Por defecto suben el host y los admins; el host puede abrirlo a todos en ⚙️ Sala. Hasta 25 por sala; se borran con la sala.
- Volumen propio de cada persona.
- Si se corta internet o se refresca la página, reconecta y conserva el rol (20 s de margen).
- Las salas se borran solas cuando se va la última persona. No hay base de datos.

## Emotes, GIFs y carpeta de emotes

- Los emotes pueden ser **PNG** (se achican solos) o **GIF animados** (hasta 300 KB y 512 px de lado; si pesa más, achicalo en ezgif.com). Se usan en el chat escribiendo `:nombre:` y como reacciones sobre el video.
- **Carpeta `packs/`:** poné tus archivos y se cargan solos en **cada sala**, sin subirlos de a uno (no hace falta reiniciar). `packs/emotes` (PNG/GIF), `packs/sounds` (soundboard 🔊 para toda la sala), `packs/backgrounds` (fondos) y `packs/fonts` (tipografías); fondos y tipografías se eligen en **Estilo**. Tus archivos no se suben a GitHub. Detalle y límites en `packs/LEEME.txt`.
- **Menciones:** escribí `@nick` (o `@todos`) en el chat: se resalta y le suena un aviso a quien mencionás. Al escribir `@` se sugieren los nombres de la sala (Tab completa).
- **Botón "Link" de la sala:** desde `localhost` copia la dirección pública del túnel (la avisa `tunel.ps1` al abrirse, o la definís con `PUBLIC_URL` en el `.env`) en vez de `localhost`.
- **Playlists:** se leen en el servidor (con la API de YouTube si hay clave; si no, desde la página pública de la playlist). Los "Mix" automáticos (`RD...`) y las playlists privadas no se pueden leer.

## Hosting

Es un servidor Node con WebSocket, así que necesita un lugar que acepte Node (no sirve GitHub Pages ni hosting estático). Opciones:

| Opción | Costo | Notas |
|---|---|---|
| **Tu PC + túnel de Cloudflare** | Gratis | Lo más simple. Funciona mientras tu PC y el túnel estén abiertos. La URL del túnel rápido cambia cada vez; con un dominio propio en Cloudflare se puede tener una URL fija. |
| **VPS barato** (cualquier proveedor) | Pago | Siempre encendido. `npm install && npm start`, con HTTPS vía Caddy/nginx o un túnel. |
| **Servicios gratis tipo Render** | Gratis | Suelen **dormir el servidor tras ~15 min sin uso** (la primera visita tarda ~1 min) y, como las salas viven en memoria, se pierden si se reinicia. Sirve para probar, no es lo ideal. Verificá las condiciones actuales del plan. |

Hace falta **HTTPS** para que los WebSockets y el reproductor funcionen bien fuera de `localhost` (el túnel de Cloudflare ya lo da).

### Docker

```bash
docker build -t sincro .
docker run -p 3000:3000 --env-file .env sincro
```

### Configuración (`.env`)

Copiá `.env.example` como `.env` y completá lo que necesites (todo es opcional). En Windows también podés usar `iniciar-EJEMPLO.bat` → `iniciar.bat`. Esos archivos **están en `.gitignore`**: tus claves nunca se suben al repo.

## Discord Rich Presence (opcional)

Muestra en **tu perfil de Discord** que estás en Sincro y qué estás escuchando (título, miniatura, tiempo, cuántos hay en la sala), con un botón para que tus amigos se unan y otro a este repo. Sirve también para que Sincro se vea en tu perfil.

Cómo funciona: el servidor le habla al **programa de Discord de escritorio de la misma PC** (no hace falta clave ni login, y no sale nada de tu PC salvo lo que Discord ya muestra). Por eso:
- Discord de escritorio tiene que estar abierto en la PC donde corre el servidor (la app web de Discord no sirve).
- Solo sigue **tu** actividad: la de la persona que abre Sincro por `http://localhost:3000`. Los invitados que entran por el túnel no cambian tu estado.

Para activarlo: abrí Sincro por `http://localhost:3000`, entrá a una sala, tocá **⚙️ Sala** y marcá **"Mostrar lo que escucho en mi perfil de Discord"**. Queda guardado en `data/settings.json` (no se sube a GitHub), así que no hay que repetirlo. Usa la aplicación "Sincro" ya creada: no tenés que crear nada. Tené abierto Discord de escritorio y, en Discord, **Ajustes → Privacidad de actividad → Compartir mi actividad detectada** activado. (Alternativa sin botón: `DISCORD_PRESENCE=1` en el `.env` o en `iniciar.bat`.)

¿Querés usar tu propia aplicación de Discord (otro nombre/ícono)? Creala en https://discord.com/developers/applications y poné su Application ID en `DISCORD_CLIENT_ID`. El ícono que usa Sincro está en `docs/icon.png`.

Notas:
- Los botones los ven los demás, **no vos** (es cosa de Discord). "Unirme a la sala" aparece solo en salas públicas y si el túnel ya está activo; en salas privadas se activa con `DISCORD_JOIN_PRIVATE=1`.
- El idioma de los textos de la actividad sigue al que elegiste en la app (ES/EN).
- Discord limita las actualizaciones (≈1 cada 15 s): al saltar de tema rápido puede tardar unos segundos en cambiar.
- La miniatura sale de YouTube y el ícono de Sincro se carga solo desde este repo (no hay que subir nada).
- Si en la consola dice que no encuentra Discord, abrilo: el servidor reintenta solo cada 15 s.

## Buscador por nombre (opcional)

Sin configurar nada, la web funciona pegando links. Si querés además buscar escribiendo el nombre, hace falta una **API key de YouTube Data API v3** y, para que nadie de afuera te gaste el cupo, **códigos de acceso** para vos y tus amigos (ver abajo). Es gratis (Google no cobra por usarla), pero tiene cupo: por defecto **~100 búsquedas por día para todos los usuarios de tu app juntos**.

1. Entrá a [console.cloud.google.com](https://console.cloud.google.com), creá un proyecto.
2. *APIs y servicios → Biblioteca* → buscá **YouTube Data API v3** → *Habilitar*.
3. *Credenciales → Crear credenciales → Clave de API*. Restringila a "YouTube Data API v3".
4. Arrancá el servidor con la clave (en CMD de Windows):
   ```
   set YOUTUBE_API_KEY=TU_CLAVE
   npm start
   ```
   En un hosting, se carga como variable de entorno `YOUTUBE_API_KEY`. **No la subas a GitHub ni la pegues en el código.**

### Búsqueda solo para tus amigos (códigos de acceso)

La búsqueda **solo funciona con un código de acceso**. Los armás vos (mínimo 8 caracteres, uno por amigo, con el nombre que quieras) y los cargás junto con la clave:

```
set YOUTUBE_API_KEY=TU_CLAVE
set SEARCH_ACCESS_CODES=ana:abc12345xyz,beto:mi-codigo-777,vos:otro-codigo-secreto
npm start
```

- Cada amigo toca el botón **🔑** al lado de "Agregar" (o busca algo y se lo pide) y pega **su** código. Queda guardado en su navegador.
- Para **sacarle el acceso** a alguien, sacás su código de la lista y reiniciás el servidor.
- Quien no tiene código sigue pudiendo pegar links de videos y playlists; lo único que no puede es buscar por nombre.
- Si definís `YOUTUBE_API_KEY` pero no `SEARCH_ACCESS_CODES`, la búsqueda queda **apagada** (el servidor lo avisa en consola).
- **El dueño no necesita código:** si abrís la app desde la misma PC donde corre, por `http://localhost:3000`, el buscador funciona directo y el 🔑 ni aparece. Lo que llega por el túnel sí pide código. (Se desactiva con `set LOCAL_OWNER_SEARCH=0`.)
- **Abrir el buscador a los invitados sin darles código:** abriendo la app por `localhost:3000`, en **⚙️ Sala** aparece "Dejar que los invitados busquen sin código" (solo lo ve el dueño). Usa tu cupo diario y se apaga solo al reiniciar el servidor. Los invitados no tienen que recargar nada.
- **Uso personal sin códigos:** si la usás solo vos y gente de confianza, podés poner `set SEARCH_PUBLIC=1` y nadie tiene que pegar código. Ojo: cualquiera que tenga tu dirección del túnel puede gastar tu cupo diario de búsquedas.
- Los intentos con código incorrecto no gastan cupo de YouTube y se bloquean tras 10 fallos en 10 minutos por IP.

Cómo cuida el cupo: guarda en memoria cada búsqueda 24 h (repetirla no gasta), tiene un tope diario propio (`SEARCH_DAILY_MAX`, por defecto 90) y un máximo de 12 búsquedas por minuto por persona. Si se agota, la web avisa y se sigue pudiendo pegar links. Solo muestra videos que permiten reproducirse fuera de YouTube.

## Archivos

```
iniciar-todo.bat     Windows: abre servidor + túnel y copia la dirección para compartir
tunel.ps1            lo usa iniciar-todo.bat
server.js            servidor: salas, permisos, sincronización, chat (solo depende de "ws")
discord-presence.js  Rich Presence de Discord (opcional, sin dependencias)
public/index.html    pantallas
public/style.css     estilos y temas (variables CSS)
public/app.js        cliente: reproductor, cola, chat, reacciones, estilos, emotes
public/i18n.js       textos en español e inglés
test/                pruebas automáticas (npm test = protocolo, npm run test:ui = interfaz)
docs/ARQUITECTURA.md cómo funciona por dentro
.env.example         plantilla de configuración
Dockerfile           para correrlo en un contenedor
```

Sin build ni frameworks: se edita un archivo y se recarga el navegador.

## Límites y cosas a saber

- **Solo PC** (en celular el navegador pausa YouTube al bloquear la pantalla o cambiar de app).
- Algunos videos (sobre todo de sellos discográficos) bloquean la reproducción fuera de YouTube. La app los rechaza al agregarlos cuando puede detectarlo y, si no, los salta sola.
- Si alguien no tiene Premium, un anuncio lo puede desfasar unos segundos; se resincroniza solo al terminar.
- Los navegadores pueden bloquear el audio automático: si pasa, aparece un botón **"Tocá para activar el audio"**.
- Playlists: se agregan los primeros 50 videos; las privadas y los "Mix" automáticos de YouTube no se pueden leer.
- La **calidad** de video no se puede forzar desde una web (YouTube lo dejó sin efecto): se cambia con el engranaje de los controles de YouTube (botón CC · HD). Con esos controles activos, si pausás o adelantás por tu cuenta, la sala te devuelve a su punto en unos segundos.
- Protecciones básicas anti-abuso: límite de salas por IP, de mensajes por segundo, de miembros (30) y de cola (100).

## Ideas para después

Soundboard (efectos de sonido en la sala, pensado para rol), bibliotecas de packs (emotes, sonidos, fondos y fuentes cargados de una carpeta), votar para saltar canción, moderar chat (silenciar) y soporte de otras plataformas (SoundCloud primero). ¡Se aceptan ideas y PRs! Ver [CONTRIBUTING.md](CONTRIBUTING.md).

## Aviso legal y uso responsable

Documentos: [Términos del servicio](docs/TERMINOS.md) · [Política de privacidad](docs/PRIVACIDAD.md).


- Sincro **no está afiliado ni respaldado por YouTube ni Google**. Reproduce videos con el reproductor oficial incrustado (IFrame API) y la búsqueda usa la YouTube Data API con **tu propia clave**. Quien hospeda es responsable de cumplir las [condiciones de YouTube](https://www.youtube.com/t/terms) y de la API.
- No se descarga, graba ni retransmite audio: cada persona ve el video en su navegador.
- Los emotes que se suban y el contenido del chat son responsabilidad de quienes usan cada sala.
- Software provisto "tal cual", sin garantías (ver [LICENSE](LICENSE)).

## 💬 Feedback, errores e ideas

Todo se habla **acá mismo, en GitHub** (hace falta una cuenta gratuita de GitHub):

- 🐛 **Un error:** pestaña [Issues](../../issues) → *New issue* → "Reportar un error". Si podés, adjuntá una captura.
- 💡 **Una idea:** [Issues](../../issues) → "Proponer una idea".
- ❓ **Dudas o charla** (cómo lo usás, qué te gustaría): pestaña [Discussions](../../discussions).
- 🔧 **Querés arreglarlo vos:** mirá [CONTRIBUTING.md](CONTRIBUTING.md) y mandá un Pull Request.

Las páginas de donación (Cafecito, Ko-fi) son solo para apoyar, no para reportar errores.

## ☕ Apoyar el proyecto

Sincro es gratis y de código abierto. Si te sirve y querés invitarme un café, es **totalmente opcional**:

- [Cafecito](https://cafecito.app/firewrathness)
- [Ko-fi](https://ko-fi.com/firewrathness)

También ayuda mucho dejar una ⭐ en el repo, reportar bugs o sumar traducciones.
