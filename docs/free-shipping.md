# Promoción manual de envío gratis

## Instalación y compatibilidad

Ejecutar **solo** `supabase/migrations/20261107_free_shipping_promotion.sql` en Supabase cuando se autorice. No ejecutar `tests/free-shipping.sql` allí: esa fixture crea un esquema mínimo y solo sirve para PostgreSQL local vacío y descartable.

La migración requiere la tabla `shipping_settings`, `is_admin()` y las migraciones existentes de checkout atómico, cotización manual y checkout invitado. La definición original de `shipping_settings` no está en `supabase/schema.sql` ni en las migraciones previas del repositorio; ya era una dependencia de la aplicación. No se recrea esa tabla ni se reemplazan sus valores. Verificar que exista en la instalación antes de ejecutar esta migración. La prueba local reproduce sus columnas necesarias para las funciones SQL.

Se agrega `free_shipping_enabled boolean not null default false`. Todas las filas existentes quedan con la promoción desactivada, aunque tengan `free_shipping_threshold`. El mínimo guardado se conserva. Activarla requiere un mínimo positivo y finito. La tabla permanece privada: escritura de administradores mediante RLS, `is_admin()` y una política restrictiva; nunca se expone la Service Role Key al cliente.

Se actualizan, sin borrar funciones ni cambiar firmas o resultados, estas cuatro RPC:

- `create_order_from_cart`
- `create_guest_order_from_cart`
- `create_shipping_quote_from_cart`
- `confirm_shipping_quote_order`

Se conservan las validaciones de stock, variantes, carrito, descuentos y permisos de ejecución exclusivos de `service_role`. Si la instalación remota tiene versiones de esas funciones distintas de las versionadas, revisar esas diferencias antes de aplicar la migración. Aplicar la migración antes de publicar el código; el código anterior no consulta el interruptor y no debe mantenerse como versión definitiva después del cambio.

## Regla y alcance

`getFreeShippingStatus` centraliza la regla en TypeScript para checkout y calculadora. `shipping_promotion_applies` aplica la misma condición dentro de todas las RPC, con el subtotal recalculado en la base. La configuración se bloquea con `FOR SHARE` hasta terminar la transacción para evitar cambios a mitad de una orden.

La regla solo aplica al envío a domicilio si el interruptor está activo y el subtotal de productos alcanza el mínimo, **antes** de envío y descuento de efectivo. No depende de fechas. El retiro sigue sin costo y sin mensajes de promoción. El carrito no necesitó cambios: su subtotal ya suma únicamente productos y variantes; el costo se resuelve al elegir entrega en checkout.

La calculadora normal por distancia conserva su fórmula. La proyección pública solo entrega el interruptor y el mínimo, sin exponer combustible, margen ni otros parámetros privados. Las Server Actions vuelven a obtener precios y configuración desde el servidor e ignoran cualquier costo de envío que se agregue al payload del navegador.

Para cotización manual:

- Si ya corresponde envío gratis al crear, se crea un pedido normal, sin envío pendiente y reservando stock, incluso si falla la geocodificación o se solicita cotización manual.
- Si no corresponde, se conserva el flujo existente: envío pendiente, costo provisional cero y stock sin reservar hasta confirmar.
- Al confirmar desde administración se evalúa la promoción vigente contra los precios guardados del pedido. Si corresponde, el costo ingresado se reemplaza por cero; si no, se utiliza la cotización del administrador, incluido un cero ingresado expresamente, como ya permitía el sistema.
- Los pedidos con costo definitivo no se recalculan al activar/desactivar la promoción. El aviso de confirmación existente toma el costo y total guardados; el mensaje inicial de solicitud de cotización sigue siendo el historial de esa solicitud.

Los mensajes iniciales de WhatsApp consultan el costo y estado efectivamente guardados por SQL. Si una cotización automática gratuita queda desactualizada porque se desactiva la promoción, se solicita refrescar checkout antes de confirmar, en lugar de cobrar silenciosamente un envío adicional.

## Prueba manual con mínimo de $30.000

1. En Admin → Envíos → **Promoción de envío gratis**, activar el interruptor, ingresar `30000` y guardar. El estado muestra el mínimo con formato argentino.
2. En checkout, probar envío a domicilio con $30.000 y $35.000 de productos: debe decir **Envío gratis**, con costo cero. Con efectivo, $30.000 sigue calificando aunque el total con descuento sea $27.000.
3. Con subtotal $24.500 debe decir **Agregá $5.500 más para obtener envío gratis**. Calcular una dirección: el costo normal debe sumarse al subtotal menos el descuento correspondiente.
4. Cambiar a retiro: costo cero y ningún mensaje promocional.
5. Desactivar y guardar; el mínimo debe seguir en $30.000. Con subtotal $35.000 debe cobrarse el cálculo normal y no mostrarse cuánto falta. Reactivar y comprobar que no hace falta reingresar el mínimo.
6. Repetir con usuario registrado y como invitado, incluyendo los datos de invitado y el flujo de WhatsApp.
7. Probar una dirección que no se encuentre: por debajo del mínimo o con promoción inactiva, guardar la cotización y confirmar desde administración. Si se activa la promoción antes de confirmar y el subtotal alcanza el mínimo, debe guardarse envío cero y total correcto.
8. Revisar en `orders` `shipping_cost`, `shipping_pending`, `total` y la suma de `order_items.unit_price * quantity`. Un costo cero en una cotización pendiente es provisional, no una concesión de envío gratis.
9. Cambiar la promoción mientras hay un checkout abierto: si antes mostraba gratis y ahora no corresponde, debe pedir actualizar antes de confirmar.

## Verificación realizada

- `node tests/free-shipping.test.mjs`: 7 pruebas de regla, calculadora, permisos, conservación del mínimo, renderizado del resumen y Server Actions de ambos tipos de cliente, incluyendo costo manipulado, cotización manual y promoción desactualizada.
- `tests/free-shipping.sql` en PostgreSQL 17 local descartable: migración, 96 combinaciones de checkout, confirmaciones manuales para registrado/invitado, totales, subtotal guardado en ítems, stock, carrito, RPC privadas, RLS, mínimo conservado y promoción desactivada por defecto.
- Chrome sobre build de producción, con Supabase y geocodificación simulados: 12 combinaciones de subtotal/estado/identidad y sus 12 cambios a retiro; cálculo normal, mensajes, totales y guardado del interruptor. Revisión visual en 375 y 1440 px sin desbordamiento.
- `git diff --check`, `npm run lint`, TypeScript y `npm run build`: correctos. Next.js informa el aviso existente sobre un lockfile fuera del repositorio; no impide compilar.

No se ejecutaron migraciones remotas ni se probaron pedidos reales en Supabase. Los cambios pendientes del banner se conservaron sin alterarlos. Sin modificaciones en contacto, mensajes, autenticación, productos, reseñas o favoritos. Sin commit, push ni despliegue.
