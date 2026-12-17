# Tabletop Forge

Plataforma web modular para jugar juegos de mesa y cartas estilo *The Binding of Isaac: Four Souls* o *Función Maldita* directamente desde el navegador, en modo **Local (Pass & Play)** o **Online P2P (WebRTC)**.

## Cómo probarlo localmente

Al usar módulos ES (`<script type="module">`), necesitás servir la carpeta con un servidor HTTP estático. Con Python 3:

```powershell
cd tabletop-forge
python -m http.server 8080
```

Luego abrí `http://localhost:8080` en tu navegador.

## Cómo subirlo a la web (100% portable y gratis)

Es una app estática pura (HTML + CSS + JS, sin backend ni build step):
- **GitHub Pages**: subí la carpeta `tabletop-forge` a un repositorio y activá GitHub Pages en la rama `main`.
- **Netlify / Vercel**: arrastrá la carpeta `tabletop-forge` en Netlify Drop o conectá el repo.

Una vez online, un jugador crea una sala P2P, copia el link (`?room=TF-XXXX`) y los demás se conectan desde su celular o PC.

## Cómo agregar más juegos o expansiones

Podés crear archivos `.json` con la misma estructura que `src/games/almas-malditas.js` y cargarlos desde el botón **"+ Cargar Juego / Expansión (.json)"** en el lobby.
