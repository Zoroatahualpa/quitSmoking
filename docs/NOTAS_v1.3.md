# SmokeFree v1.3: editar el plan

Fecha: 2026-12-10 · Versión: 1.3 (versionCode 4) · Sobre la v1.2

## Qué pidió el usuario

"Retroceder los días" (el contador del plan sigue avanzando solo) y poder cambiar el plan para dejarlo en menos o más tiempo.
Se interpretó como **mover el día del plan** y **cambiar el plazo**. No borra registros ni días.

## Cómo quedó

- **Pantalla *Editar plan*** (botón de ajustes del encabezado, o el enlace *Cambiar plazo o día del plan* del banner del plan y de la pantalla Durmiendo).
  Campos: **plazo** (1, 2, 3, 4, 6, 9 o 12 meses) y **día del plan** (1 a N; "N" = días del plazo elegido).
- **Retroceder el día = mover `planStartDate`** a una fecha más reciente: el tope sube. Avanzar lo baja. `planStartDate = fecha del día de referencia − (día − 1)`.
- **Vista previa antes de guardar:** tope de hoy, espera y fecha en la que el tope llega a 0.
- **Mantener mi tope de hoy:** calcula el primer día del plan nuevo cuyo tope es igual o menor al de hoy. Sin él, alargar el plazo con el mismo número de día **sube** el tope
  (por ejemplo, día 11 de 30 → tope 14, pero día 11 de 90 → tope 18), y la pantalla lo muestra en la vista previa.
- **Con un día abierto**, el cambio rige desde ahora: se recalculan el `target` y el `intervalMin` de ese día (la espera cambia al instante). **Con el día cerrado**, rige desde el próximo *Desperté*.
- **Los días cerrados no se tocan:** conservan su instantánea (base, tope, costo, horas despierto, espera), así que el ahorro histórico no cambia.
- El guardado es un solo batch: `users/{uid}` (`monthsToQuit`, `planStartDate`) y, si hay un día abierto, `days/{dayKey}` (`target`, `intervalMin`).
- No hay cambios en las reglas de Firestore ni en el modelo de datos. No hace falta volver a publicar nada.

## Decisiones y límites

1. El día del plan debe estar entre 1 y N (días del plazo). Si el plan ya terminó (día mayor que N), hay que elegir un día válido o un plazo mayor para poder guardar.
2. Guardar sin cambios está deshabilitado (evita modificar el plan por accidente).
3. La base (consumo habitual) y el precio de la caja **no** se editan aquí todavía; sigue la corrección del punto de partida por la pregunta de la primera semana.
4. Los plazos de 15 días o menores no están disponibles (el mínimo es 1 mes). Fáciles de añadir si se necesitan.
5. No queda historial de cambios del plan (solo el estado actual).

## Verificación

112 pruebas unitarias (se añadieron las de `planStartForDay`, `planDayForTarget` y `previewPlan`, incluida la propiedad "mantener el tope" para todos los plazos y topes)
y 32 pruebas del flujo completo con Firebase simulado (7 nuevas: retroceder, alargar con *Mantener mi tope*, acortar, validación del día, día cerrado, enlace del banner y error de guardado).
**No verificado en el teléfono.**

## Para el handoff

- Sección 8: fila *1.3* (editar plan).
- Sección 10 (hoja de ruta): marcar "pantalla para editar el plan" como hecha (plazo y día); queda pendiente editar el hábito base y el precio de la caja.
- Sección 9: añadir pruebas de QA para retroceder el día, alargar con *Mantener mi tope* y editar con el día cerrado.
