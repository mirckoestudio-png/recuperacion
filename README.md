# Rodillas 🦵

App para acompañar la recuperación tras una **reconstrucción de LCA con cirugía de menisco en las dos rodillas, operadas en fechas distintas** (por ejemplo, con 3 meses de diferencia). Cada rodilla tiene su propia cirugía, fase, ejercicios, precauciones y progreso.

Es una app web instalable en el móvil (PWA): funciona sin conexión, no necesita cuenta ni servidor y **tus datos se quedan en tu teléfono**.

> ⚠️ Es una guía general basada en protocolos habituales de rehabilitación. Tu cirujano y tu fisioterapeuta conocen tu operación y **tienen la última palabra**. Si algo de la app no coincide con lo que te han dicho, haz caso a ellos y ajústalo en la app.

## Qué hace

- **Hoy**: una tarjeta por rodilla (1.ª y 2.ª cirugía, día, semana y fase) y los ejercicios del día en tres bloques:
  - **Con las dos piernas** (caminar, bici, sentadillas, correr, saltar): van al ritmo de la rodilla operada más tarde.
  - **Rodilla izquierda** y **Rodilla derecha**: ejercicios con una sola pierna, según la fase de cada una.
  - **Esperando a la otra rodilla**: lo que le tocaría a la rodilla más avanzada pero usa las dos piernas, con la fecha aproximada en que se desbloquea.

  Toca el círculo de cada ejercicio cada vez que hagas una sesión; toca el nombre para ver cómo se hace, por qué y los avisos según la cirugía de esa rodilla. Con las flechas puedes ir a días anteriores (hasta 30) y marcar lo que se te olvidó.
- **Temporizador guiado**: para los isométricos, la extensión pasiva, el equilibrio, la bici, etc., con pitidos y vibración (repeticiones, tiempo de aguante y descanso).
- **Sesión guiada**: un botón en «Hoy» te lleva ejercicio por ejercicio (primero tumbado/sentado, luego de pie y el hielo al final) con su explicación y el temporizador. «Hecho» lo marca, «Saltar» pasa sin marcar; si el temporizador termina, se marca solo. Al final, un resumen.
- **Medir los ángulos con el móvil**: en el Registro de cada rodilla, «Medir con el móvil» te guía para apoyar el móvil en el muslo y luego en la espinilla; con sus sensores calcula la flexión o la extensión (aprox. ±5°) y la guarda. En iPhone pide permiso para usar los sensores.
- **Pileta**: ejercicios en el agua según la fase de cada rodilla, con dónde hacer cada uno (agua al pecho, casi al cuello, en los escalones o en la parte honda) y una sesión guiada propia que empieza caminando y va por zonas. Se desbloquea cuando confirmas que las heridas están cerradas y el cirujano te autorizó. Respeta la carga y el límite de flexión, incluye las normas de seguridad (nada de patada de braza, entrar por la escalera…) y cuenta los días de pileta de la semana (lo ideal son 2–3). En «Mi pileta» indicas qué zonas tiene, si tiene escalones y la temperatura.
- **Registro diario** de cada rodilla: dolor (0–10), hinchazón, flexión y extensión, más notas. Se guarda solo.
- **Avisos automáticos**: si registras mucho dolor o hinchazón, si a una rodilla le falta extensión, etc.
- **Progreso**: fase y mejores valores de cada rodilla; gráficos de flexión, extensión y dolor **por día de recuperación** (para comparar el día 30 de una con el día 30 de la otra, con la evolución habitual como referencia) o por fecha; racha y calendario de constancia.
- **Plan por fases** (de la protección al retorno al deporte, más una fase de preparación si una rodilla aún no está operada) con objetivos, **criterios para avanzar marcados por rodilla**, y **señales de alarma** (trombosis, infección…).
- **Se adapta a tu cirugía**:
  - *Sutura de menisco*: límite de 90° las primeras semanas, sin bici hasta las 6 semanas, sin sentadillas profundas, zancadas ni sentadilla búlgara hasta los 4 meses.
  - *Injerto de isquiotibiales*: sin peso muerto hasta las 8 semanas ni curl de isquios hasta las 10.
  - *Injerto rotuliano*: avisos al arrodillarse.
  - Cada precaución indica a qué rodilla se aplica.
  - Si no sabes el tipo, la app aplica lo más prudente.
- **Indicaciones de tu cirujano por rodilla**: carga al caminar (sin apoyar, parcial o total), límite de flexión y rodillera. Los ejercicios de pie aparecen según la carga que tengas (y la bici, si el límite permite doblar lo suficiente); el resto queda «en espera» con el motivo. Si no lo anotas, con sutura de menisco se supone carga parcial y 90° las primeras 6 semanas. La app pregunta en «Hoy» y, cada 2 semanas, si una restricción sigue igual. Si anotas una flexión por encima del límite, te avisa.
- **Criterios que sirven para algo**: si una rodilla cumple todos los criterios de su fase, «Hoy» te propone pasarla a la siguiente; si el calendario la pasa de fase sin haber marcado los criterios de la anterior, te avisa y puedes mantenerla unos días más.
- **Personalizable**: fija la fase de cada rodilla que te diga tu fisio, oculta ejercicios que no te tocan (en las dos rodillas o solo en una) y añade los que te mande (para las dos piernas o solo una).
- **Copia de seguridad**: exporta/importa tus datos en un archivo. En el móvil se abre el menú de compartir para guardarla en Archivos, Drive o enviártela.
- **Datos protegidos**: todo lo que se carga o se importa se revisa. Si los datos guardados se dañan, la app no se queda en blanco: conserva una copia aparte y te deja guardarla.

## Cómo usarla en el móvil

La app tiene que estar publicada en una dirección `https://` para poder instalarla.

### GitHub Pages

1. En GitHub, abre el repositorio → **Settings → Pages**.
2. En *Build and deployment → Source*, elige **Deploy from a branch**.
3. En *Branch*, elige la rama **`main`** y la carpeta **`/ (root)`**, y pulsa **Save**.
4. En 1–2 minutos estará en **<https://mirckoestudio-png.github.io/recuperacion/>**.

Con una cuenta gratuita de GitHub, Pages solo funciona si el repositorio es **público** (*Settings → General → Danger Zone → Change visibility*). Hacerlo público solo muestra el código de la app: tus registros nunca salen de tu móvil.

Cada vez que se suban cambios a `main`, la web se actualiza sola. Para que `main` sea también la rama principal del repositorio: *Settings → General → Default branch*.

### Alternativa: Netlify Drop

Entra en <https://app.netlify.com/drop> y arrastra la carpeta del proyecto.

Luego ábrela en el móvil y:

- **iPhone (Safari)**: botón Compartir → *Añadir a pantalla de inicio*.
- **Android (Chrome)**: menú ⋮ → *Instalar aplicación* o *Añadir a pantalla de inicio*.

Tras abrirla una vez, funciona sin conexión.

> Los datos se guardan en el navegador del móvil. Si borras los datos del navegador o cambias de teléfono, se pierden: usa **Ajustes → Exportar copia** de vez en cuando.

## Probarla en el ordenador

```bash
python3 -m http.server 8000
```

Y abre <http://localhost:8000>. (También funciona abriendo `index.html` directamente, pero sin modo offline.)

## Estructura

```
index.html            Página principal
css/styles.css        Estilos (modo claro y oscuro)
js/data.js            Contenido del protocolo: fases, ejercicios, señales de alarma, consejos
js/plan.js            Lógica: fase actual, ejercicios del día, precauciones, avisos, constancia
js/store.js           Fechas y almacenamiento local (export/import)
js/charts.js          Gráficos SVG
js/sensors.js         Cálculo del ángulo de la rodilla con los sensores del móvil
js/app.js             Pantallas e interacción
sw.js                 Service worker (modo sin conexión)
manifest.webmanifest  Datos para instalar la app
icons/                Iconos
tests/plan.test.js    Pruebas de la lógica (node tests/plan.test.js)
```

### Cambiar ejercicios o fases

Todo el contenido está en `js/data.js`. Cada ejercicio indica si se hace con una pierna o con las dos (`legs`), en qué fases aparece (`phases`, 0 = antes de operarse), cuántas veces al día (`perDay`), la dosis, los pasos y, si hace falta, un temporizador (`timer`) o una fecha mínima según la cirugía de cada rodilla (`gate`).

Si publicas una versión nueva, cambia `CACHE` en `sw.js` (por ejemplo `rodillas-v2`) para que los móviles descarguen los archivos nuevos.
