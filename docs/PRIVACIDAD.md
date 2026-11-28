# Política de privacidad de Sincro / Privacy Policy

*Última actualización: 28/11/2026 · Last updated: 2026-11-28*

## Español

Sincro es un programa de código abierto (licencia MIT) que **cada persona corre en su propia PC**. No hay un servicio central ni cuentas de usuario: quien aloja el servidor es el único responsable de los datos que pasan por él.

**Qué datos maneja el servidor (solo en memoria, no hay base de datos):**
- Apodo, color y mensajes de chat de cada sala, mientras la sala existe. Se borran al cerrarse la sala o reiniciar el servidor.
- La dirección IP de quien se conecta, solo para aplicar límites anti-abuso. No se guarda en disco.
- Una caché de búsquedas de YouTube (24 h, en memoria).
- Los archivos de la carpeta `packs/` y los emotes que se suban, también en memoria o en tu propia carpeta.

**Qué guarda tu navegador (localStorage):** apodo, preferencias visuales y, si la usás, tu clave de búsqueda. Se pueden borrar desde el navegador.

**Archivo local opcional:** `data/settings.json` (en la PC del dueño) guarda solo si activó la actividad de Discord.

**Discord Rich Presence (opcional, lo activa el dueño del servidor):** el programa le envía al Discord de escritorio de **esa misma PC** el título del video que se está escuchando, su miniatura y el tamaño de la sala. Esa información la muestra Discord en el perfil del dueño según su configuración de privacidad. Sincro **no recibe ni guarda** datos de tu cuenta de Discord (más allá del nombre de usuario que Discord informa en la consola local) y no usa ningún token ni inicio de sesión.

**Terceros:** el video se reproduce con el reproductor oficial de YouTube en el navegador de cada persona, por lo que YouTube trata sus propios datos según su política. Los links de las salas pasan por el túnel que elija el dueño (por ejemplo, Cloudflare).

**Sin venta ni publicidad:** no se vende ni se comparte ningún dato, no hay analítica ni rastreadores.

**Contacto:** abrí un issue en https://github.com/Santiago64/Sincro-Music/issues

## English

Sincro is open-source software (MIT) that **each person runs on their own PC**. There is no central service and no user accounts: whoever hosts the server is solely responsible for the data going through it.

**Server data (memory only, no database):** nicknames, colours and chat messages while a room exists; the IP address of connected clients, only to apply anti-abuse limits (never written to disk); a 24 h cache of YouTube searches; files in `packs/` and uploaded emotes.

**Browser storage:** nickname, visual preferences and, if used, your search key. You can delete it from your browser.

**Optional local file:** `data/settings.json` on the owner's PC only records whether Discord activity is enabled.

**Discord Rich Presence (optional, enabled by the server owner):** the program sends the **Discord desktop app on that same PC** the title and thumbnail of the video being played and the room size, shown on the owner's profile according to their Discord privacy settings. Sincro does not receive or store your Discord account data and uses no token or login.

**Third parties:** videos play through the official YouTube player in each person's browser (YouTube handles its own data under its own policy). Room links go through whatever tunnel the owner chooses (e.g. Cloudflare).

**No sale, no ads:** no data is sold or shared; no analytics or trackers.

**Contact:** open an issue at https://github.com/Santiago64/Sincro-Music/issues
