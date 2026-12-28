# NOTA AI · La Tercer Nota

## Activación en producción

1. En https://platform.openai.com crea un proyecto exclusivo y configura la facturación de la API. Crea una clave de servidor para ese proyecto. Guárdala en un gestor de contraseñas.
2. En Vercel abre tatan11 → latercernota → Settings → Environment Variables. Selecciona Production y agrega OPENAI_API_KEY como Sensitive con la clave, OPENAI_MODEL con gpt-5.4-mini y AI_ENABLED con true. Conserva las variables DB existentes. Nunca pongas la clave en public, Git ni capturas.
3. En Deployments elige el despliegue de producción que contiene nota.js y usa Redeploy. Espera Ready.
4. En /#admin/asistente revisa Consumo y ajustes como propietario. Define el presupuesto mensual en USD, las cuotas diarias y el tono. La estimación local no garantiza el importe de la factura. Comprueba también el consumo en https://platform.openai.com/usage.
5. Prueba el chat con un presupuesto, compara recomendaciones y revisa los precios reales. Prueba una foto de producto sin personas ni datos personales. La identificación es orientativa. Confirma cualquier cambio en la bolsa.
6. Investiga una ficha. Comprueba en las fuentes que marca, edición y concentración coincidan antes de aprobar. Para lotes deja la pestaña abierta. Revisa cada borrador. Las búsquedas y los tokens tienen costo.
7. Revisa duplicados y campos pendientes. Para proveedores usa la primera hoja XLSX o CSV y verifica SKU, costo y precio antes de guardar. Los márgenes necesitan costos reales. Confirma existencias antes de ofrecer disponibilidad.
8. Revisa análisis y campañas antes de usar las propuestas. El envío de correos necesita el servicio de correo configurado.

Para volver al modo local cambia AI_ENABLED a false y vuelve a desplegar. Para ocultar el asistente usa los ajustes del propietario. Si falla una consulta revisa la clave, saldo, acceso al modelo, cuotas y los registros de Vercel sin compartir secretos.
