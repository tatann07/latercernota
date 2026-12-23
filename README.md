# LA TERCER NOTA · Obsidian

## Abrir en Windows

1. Después de configurar TiDB, abre Iniciar.cmd desde la carpeta del proyecto. Requiere Node.js 24 o posterior. La primera ejecución desde el ZIP instala las dependencias mediante npm. Deja abierta la consola.
2. Entra en [la tienda local](http://127.0.0.1:4827/) y en [Business Suite](http://127.0.0.1:4827/#admin). Usa siempre el mismo host.
3. En la pantalla Crear propietario pega la clave privada del archivo data/inicio.txt generado en el primer arranque. Registra un correo nuevo y una contraseña de al menos 12 caracteres. El archivo desaparece al completar el alta. No compartas la clave ni la carpeta data.
4. En Mi cuenta configura el doble factor con una aplicación TOTP. Guarda la clave de configuración en un lugar privado. El resto del equipo crea cuentas de cliente y el propietario les asigna el rol en Usuarios y permisos. Cambiar permisos cierra las sesiones.
5. Para detener el servidor, pulsa Ctrl+C en la consola que lo inició. Otra opción de arranque es ejecutar npm ci --ignore-scripts y npm start desde esta carpeta. No abras public/index.html directamente.

## Primer recorrido

- El catálogo contiene tres fragancias ficticias y seis variantes. Elige Santal Minuit de 75 ml. En Bolsa usa NOTA10 para probar el descuento de 10 % desde $1,500. Con envío estándar el total de ejemplo es $2,961 MXN.
- Reserva registra el pedido sin cobrar. Guarda la clave de seguimiento del invitado. En Pedidos puedes ver el detalle, imprimir, añadir guía y pasar una reserva a pago confirmado solo después de verificar el ingreso externo. La reserva sin pago caduca en una hora. Las órdenes entregadas habilitan reseñas y devoluciones. Una devolución reincorpora la pieza al stock. Si está dañada, registra la salida en Inventario.
- En Productos exporta primero el catálogo para obtener la plantilla CSV o XLSX. Cada fila representa un SKU. Comparte el grupo entre variantes de un mismo perfume. Modificar el SKU crea otra variante. La columna stock representa el saldo físico total. Usa archivos de confianza. Sube imágenes JPG, PNG o WebP de hasta 5 MB. Añade varios ángulos a la galería cuando tengas fotografías reales.
- En Proveedores registra las compras y pulsa Recibir al tener las piezas. Una recepción incrementa existencias una sola vez. Los lotes se registran como referencia. En Inventario usa cantidades negativas para salidas y positivas para entradas. La disponibilidad se comprueba otra vez en la transacción de compra.
- En Configuración revisa el envío estándar de $99, exprés de $199 y envío estándar gratuito desde $2,500. La fidelidad concede un punto por $100 de pedidos entregados y permite canjear cada punto por $1. Son reglas de ejemplo configurables o desactivables.
- En Editor visual conserva los nombres de las secciones, separados por comas. Puedes reordenarlas u omitirlas. Guarda borrador, revisa ambas vistas y publica. Completa WhatsApp con prefijo, redes, datos de contacto, políticas y términos comerciales. Sustituye los ejemplos antes de quitar el aviso de demostración.
- Los reportes distinguen ingresos, costo histórico, margen de mercancía y gastos. Las ventas se agrupan por fecha del pedido en Ciudad de México y se excluyen devueltos y reembolsados. Los gastos y los impuestos se registran manualmente. No generan contabilidad auditada, CFDI ni conciliación bancaria.
- Analítica registra hasta 20,000 eventos voluntarios desde Privacidad de uso en el pie. Para medir conversiones y abandono se necesita actividad consentida. El panel muestra los datos al cargar cada vista. Las fechas son inclusivas. Las recomendaciones locales por reglas usan datos del periodo elegido. Las alertas de producto se consultan en Mi cuenta.

## Conectar servicios

Copia .env.example como .env y reinicia el proceso. Conserva .env fuera del cliente, del repositorio y del ZIP. Para acceder desde Internet se requiere una infraestructura propia con HTTPS, dominio y proxy que preserve Host. El proceso escucha solo en 127.0.0.1. Define PUBLIC_URL con la URL HTTPS sin diagonal final. Comienza con entornos de prueba y verifica los eventos firmados antes de recibir dinero.

- Stripe Checkout usa STRIPE_KEY y STRIPE_WEBHOOK_SECRET. Configura /webhook/stripe con checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, checkout.session.expired y charge.refunded. El regreso del navegador no confirma pagos. Apple Pay y Google Pay dependen de la configuración y elegibilidad de Checkout. [Documentación](https://docs.stripe.com/payments/checkout)
- Mercado Pago usa MP_TOKEN y MP_WEBHOOK_SECRET. Configura notificaciones de pagos hacia /webhook/mp. El servidor valida la firma y consulta el pago. [Notificaciones](https://www.mercadopago.com.mx/developers/es/docs/your-integrations/notifications/webhooks)
- PayPal usa PAYPAL_CLIENT_ID y PAYPAL_SECRET. PAYPAL_LIVE=no selecciona sandbox. Al regresar a /paypal-return se requiere confirmar la captura en la tienda. [Orders](https://developer.paypal.com/api/orders/v2)
- Configura SMTP_URL y MAIL_FROM para recuperación de contraseña, avisos de pedidos y suscripciones. Los envíos de campañas requieren confirmación expresa en Marketing y URL HTTPS. La recuperación de bolsa requiere un usuario con recordatorios habilitados, suscripción confirmada y 30 minutos de inactividad.
- LOCAL_MODEL admite el nombre de un modelo ya instalado en un servidor Ollama local en el puerto 11434. El análisis opcional utiliza datos agregados por SKU de 30 días y no ejecuta cambios. Sin ese servicio se usan reglas deterministas.

## Alcance y puesta en producción

Esta entrega se probó localmente. Los conectores de servicios externos carecen de credenciales y pruebas de extremo a extremo. Antes de abrir ventas hay que validar en sandbox los importes, rechazos, cancelaciones, pagos tardíos, duplicados y reembolsos. Un pago externo pendiente se debe conciliar con su proveedor. Las reservas de Stripe dependen del evento de vencimiento y las de Mercado Pago sin confirmación requieren conciliación manual. Los reembolsos reales se gestionan en el proveedor. No hay emisión automática de guías, timbrado fiscal, cálculo de impuestos, imágenes 360°, atribución publicitaria ni integración bancaria. Las etiquetas son internas. Las campañas de correo se ejecutan de forma manual.

La base de datos remota requiere su propia copia de seguridad. Detén el servidor y respalda toda la carpeta data, incluidos uploads, antes de una actualización. Mantén la máquina y los respaldos protegidos. Para producción de alto volumen faltan normalización de tablas, migraciones, copias verificadas, colas de envío, monitorización, pruebas de carga, revisión de permisos y protección de datos, y procedimientos de recuperación y conciliación. No compartas data, .env o credenciales por chat.

Ejecuta npm test para probar el servidor con datos temporales. Usa npm audit --omit=dev para revisar dependencias. El archivo de pruebas no utiliza las credenciales de .env.

