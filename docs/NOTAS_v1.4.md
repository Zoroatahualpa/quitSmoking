# SmokeFree v1.4: icono nuevo, pantalla de inicio y guía del código

Fecha: 2026-12-19 · Versión: 1.4 (versionCode 5) · Sobre la v1.3 (editar plan)

## Qué trae

- **Icono de la app** a partir del diseño del usuario (reloj con un cigarrillo como manecilla y un arco verde de progreso, sobre azul oscuro).
  El original está en `design/icono-original.jpeg` (2048 × 2048).
- **Pantalla de inicio** (la que se ve al abrir la app en Android antiguos) con el mismo diseño centrado sobre el fondo oscuro, en lugar del logo de Capacitor.
- **`docs/GUIA_DEL_CODIGO.md`**: cómo está programada la app, punto por punto, con un mapa de "¿dónde cambio...?" y ejercicios.
- Versión 1.4 (versionCode 5) en `android/app/build.gradle`. En `ExampleInstrumentedTest.java` el id de paquete de la plantilla pasó a `com.smokefree.app`.
- Sin cambios de código en `src/`, ni de datos, ni de reglas, ni de dependencias.

## Qué archivos de Android cambiaron

```
mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher.png             icono clásico (esquinas redondeadas), 48 a 192 px
mipmap-*/ic_launcher_round.png                                       icono redondo, 48 a 192 px
mipmap-*/ic_launcher_foreground.png                                  capa frontal del icono adaptable (Android 8+), 108 a 432 px
values/ic_launcher_background.xml                                    color de fondo del icono adaptable: #192D3D
drawable*/splash.png (11 archivos)                                   pantalla de inicio
```

Los XML `mipmap-anydpi-v26/ic_launcher.xml` e `ic_launcher_round.xml` no cambian: ya apuntan a `@mipmap/ic_launcher_foreground` y `@color/ic_launcher_background`.

## Cómo se hizo

- **Adaptable (Android 8 o superior, el caso de un teléfono actual):** el diseño completo, a 108 dp, es la capa frontal. El sistema recorta una ventana central de 72 dp con la forma que use el fabricante (círculo, esquinas redondeadas…).
  El aro del reloj mide el 61 % del ancho: queda dentro de la zona segura. En máscara circular se recorta apenas la punta del arco fino exterior.
- **Clásico y redondo (Android 7 o inferior):** recorte centrado de 1.588 px (77 % del diseño) para que el reloj llene el icono, con esquinas redondeadas (22 %) o círculo.
- **Pantalla de inicio:** el diseño al 62 % del lado corto, con los bordes difuminados para fundirse con el fondo (#182C3C).

## Límites

- A 48 px (los teléfonos más básicos) se pierden los detalles finos (marcas del reloj, humo); se distinguen el aro verde, el reloj y el cigarrillo.
- No se incluyó el icono "temático" monocromo de Android 13+ (los teléfonos lo muestran con el icono normal).
- No se probó en un teléfono: se revisó el tamaño de cada PNG, que los XML referencien recursos que existen y una vista previa con las máscaras circular y redondeada.

## Cómo cambiar el icono después

1. En Android Studio: clic derecho en `app` ▸ **New ▸ Image Asset** ▸ elige la imagen ▸ *Finish*. Genera todos los tamaños.
2. O pídele al proyecto de QA que regenere los PNG a partir de `design/icono-original.jpeg` (u otro diseño).

Para **volver a la pantalla de inicio de Capacitor**: `git checkout -- android/app/src/main/res/drawable*/splash.png` (solo si aún no hiciste commit).

## Para el handoff

- Sección 8: fila *1.4* (icono, pantalla de inicio, guía del código).
- Sección 10 (hoja de ruta): "icono y pantalla de inicio propios" queda hecho; pendiente el icono monocromo y una versión simplificada para tamaños pequeños.
- Sección 9: probar el icono en el lanzador (clásico y adaptable), la pantalla de inicio en frío y en modo oscuro del sistema.
