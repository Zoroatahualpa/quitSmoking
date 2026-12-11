# SmokeFree v1.2: cómo quedó implementada

Fecha: 2026-12-07 · Versión: 1.2 (versionCode 3) · Base: handoff v2, secciones 15 a 17

Este documento es para el proyecto de QA: dice **qué se implementó, en qué se desvió de la especificación y qué falta
verificar en el teléfono**. Pégalo (o súbelo) al conocimiento del proyecto y pide que actualice las secciones 8, 9 y 15 del handoff.

## 1. Estado por bug

| ID | Qué pedía | Estado |
|---|---|---|
| QA-004 | Espera fija = horas despierto ÷ tope, contada desde el cigarrillo real | Implementado (`plan.ts`, `cycle.ts`). Por verificar en el Redmi |
| QA-005 | Ahorro en dólares reales, contra la meta y contra el hábito, en centavos enteros | Implementado. Por verificar |
| QA-007 | El día lo define el *Desperté*; botón *Me voy a dormir*; sueño inferido de respaldo | Implementado. Por verificar el ciclo completo |
| QA-008 | Superar el tope: pausa de 60 s + Coach firme, sin restricciones | Implementado. Por verificar con Gemini real |
| QA-009 | Primera semana: el plan parte del consumo real, con confirmación | Implementado. Por verificar |
| QA-001 / QA-003 | Reinicio a medianoche / quedarse despierto pasada la medianoche | Sustituidos: el día ya no depende del calendario |
| QA-002 | Lista con barra de desplazamiento | Sin cambios respecto a la 1.1 (sigue por verificar) |
| QA-006 | Avisos con la app cerrada en HyperOS | Por verificar. Se añadió la tarjeta de ayuda de batería (17.3) |

## 2. Qué se implementó, punto a punto

**15.2 El día por Desperté.** La clave del día es la fecha local del *Desperté* (`2026-12-07`, con sufijo `-2`, `-3` si ya existe).
Un nuevo *Desperté* cierra el anterior (su ahorro pasa a definitivo). *Me voy a dormir* pide confirmación, guarda `sleepAt`,
cancela el aviso 1001, muestra el resumen y deja la pantalla **Durmiendo** con la meta y la espera del día siguiente.
Sueño inferido: la fecha local de hoy es posterior a la del día **y** pasaron al menos `max(4 h, espera + 1 h)` sin actividad; el sueño empieza
en el último registro. El cierre inferido **no se guarda** (se deriva). Registrar un cigarrillo con el día cerrado pregunta
**¿Te acabas de despertar?**: *Sí* abre un día nuevo con ese cigarrillo como el primero; *No* reabre el día (borra `sleepAt` si lo había).

**15.3 Espera fija.** `H = 24 h − sueño estimado`; `I = ceil(H ÷ tope)`, mínimo 5 min; `H` e `I` se congelan al pulsar *Desperté*.
Sueño estimado = promedio de las últimas 7 noches cerradas con el botón (mínimo 3); si no hay, el del perfil. Las noches fuera de 3 a 12 h se descartan una a una
y el resultado final también se limita a ese rango. Antes del primer cigarrillo no hay cuenta ni aviso (la pantalla muestra solo cuánto
llevas sin fumar). El aviso se programa solo si queda cupo y cae antes de `Desperté + H`. Se muestra la espera del día ("cada 48 min").
Tope 0: "día libre de tabaco".

**15.5 Ahorro.** Costo por cigarrillo = precio de la caja ÷ cigarrillos de la caja. Contra la meta = `(tope − fumados) × costo`; contra el hábito = `(base − fumados) × costo`;
nunca negativos. El total suma el segundo de los días **cerrados**. El día abierto muestra un ahorro **provisional**. Formato `Intl.NumberFormat('es-US', USD)`.

**15.6 Datos.** `users/{uid}/days/{dayKey}` con instantánea (base, tope, costo, horas despierto, espera); los registros ya no llevan `savings`.
Los contadores del día se actualizan con `increment` en el mismo batch que el registro (y se revierten en *Deshacer último*). Sin índices compuestos.
Reglas ampliadas a `days/{dayId}`. Sin migración: los datos de la 1.0/1.1 se ignoran.

**15.11 Superar el tope.** Con el tope alcanzado, registrar abre una **pausa de 60 s** con el mensaje del Coach (*Esperar* no registra; *Registrar de todos modos* guarda un
`over` y está siempre disponible). A Gemini solo viajan cifras y el marcador `{{nombre}}`. Máximo un mensaje por cigarrillo de más y mínimo 15 min entre mensajes de Gemini:
dentro de ese lapso se usa un mensaje firme local. Sin restricciones adicionales.

**15.12 Hábito real.** Durante los primeros 7 días con *Desperté*, un cigarrillo por encima de la base vigente se guarda como `over` con `calibrating: true`: sin pausa, sin regaño y
con un mensaje de reconocimiento del Coach; no cuenta como fallo. Al cerrar el día, si fumó más que la base, una tarjeta pregunta
"¿Tomamos X como tu punto de partida?". *Sí* → `confirmedBase`; *No* → `baseDeclined`. La base efectiva es `max(declarada, mayor confirmedBase de la ventana)` y solo sube.

**17.2 WebView.** Aviso amarillo (estilos en línea en `index.html`) si el WebView es Chrome < 111.
**17.3 Batería.** Tarjeta descartable *Para que el aviso llegue con la app cerrada* con una ayuda paso a paso y botones que abren los ajustes de la app y la optimización de batería
(plugin `capacitor-native-settings` 6.0.6). Se muestra a todos los usuarios de la app Android (no se puede saber la marca desde el WebView).

## 3. Desviaciones y añadidos (decisiones para revisar)

1. **Campos extra en el día:** `calibratingCount` (los cigarrillos de ajuste no cuentan como fallo, así que `overCount` no los incluye), `awakeMin` (H exacto; con solo `intervalMin` se perdía precisión) y `baseDeclined` (para no repetir la pregunta tras un "No").
2. **`costPerCigCents` puede tener decimales** (caja de $5,50 con 20 = 27,5 centavos) para no perder precisión; el ahorro siempre sale en centavos enteros.
3. **Botón *Día nuevo (Desperté)* en la pantalla del día abierto** (con confirmación): necesario para el caso "Desperté con el día anterior abierto" (caso 9 del protocolo), porque con esperas largas el sueño inferido puede no haberse cumplido.
4. **Sin *Deshacer último* en Durmiendo** (caso exploratorio 13): solo existe con el día abierto.
5. **Tras *No, seguía despierto* con cierre inferido, si se elige *Esperar* en la pausa**, el día sigue "cerrado" hasta que se registre un cigarrillo (no hay dónde guardar ese "No").
6. **La pregunta de punto de partida** puede referirse a un día anterior de la ventana; se muestra en ambas pantallas hasta responderla. Una respuesta tardía rige desde el siguiente *Desperté*.
7. **El ajuste `max(4 h, espera + 1 h)` del sueño inferido** se implementó tal como está en 15.2 (pendiente 1 de 15.9 sigue abierto para el usuario).
8. **Reloj del hook:** el estado del ciclo se recalcula cada 30 s (suficiente para el sueño inferido); la cuenta atrás tiene su propio reloj de 1 s.
9. **Dormir inferido y avisos:** el aviso se programa antes de que la inferencia pueda cumplirse, así que no se solapan.

## 4. Qué se verificó y qué no

Verificado con herramientas: tipos estrictos sin errores · 103 pruebas unitarias (plan, ciclo, validadores, Gemini) en varias zonas horarias, incluidas las tablas 15.4 y 15.5 ·
25 pruebas del flujo completo con Firebase simulado (Desperté, primer cigarrillo, espera desde el real, adelantado, tope con pausa, ajuste de hábito, Me voy a dormir, sueño inferido,
¿Te acabas de despertar?, cruzar la medianoche, reabrir la app, batería) · `npm run build` y `cap sync` con los dos plugins.

**No verificado (hay que probarlo en el teléfono):** compilación del APK con el plugin nuevo · llegada del aviso con la app cerrada en el Redmi · Gemini y Firebase reales ·
que las reglas con `days` estén publicadas · aspecto de la interfaz en pantallas pequeñas · apertura de los ajustes de batería en HyperOS.

## 5. Para actualizar el handoff v2

- **Sección 8:** fila *1.2*: marcar como entregada; indicar que la versión instalada será la 1.2 (versionCode 3).
- **Sección 9:** QA-004, QA-005, QA-007, QA-008 y QA-009 pasan a *Implementado, por verificar en el teléfono*; QA-001 y QA-003 a *Sustituidos por 15.2*.
- **Sección 15:** añadir las desviaciones del punto 3 y los campos de 15.6 (`calibratingCount`, `awakeMin`, `baseDeclined`).
- **Sección 16.3:** el protocolo sirve tal cual; el caso 13 se resuelve con "no hay Deshacer en Durmiendo" y hay un botón *Día nuevo (Desperté)* para el caso 9.
- **Datos que faltan (14):** si Gradle compila con `capacitor-native-settings`, y si el botón de ajustes abre la pantalla correcta en HyperOS.
