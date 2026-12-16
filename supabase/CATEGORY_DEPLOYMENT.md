# Despliegue de categorías

No aplicar hasta que la migración y las pruebas de regresión, permisos y concurrencia hayan pasado en una base aislada, y se hayan revisado los permisos efectivos de las funciones remotas con `tests/category_function_permissions_readonly.sql`.

Durante todo el despliegue, no crear ni asignar categorías, ni desactivarlas o reactivarlas. Este bloqueo es operativo: no está impuesto por una bandera. La versión anterior del sitio solo reconoce los seis slugs históricos. Con esos slugs y todas las categorías activas, la migración conserva las asignaciones y las firmas de guardado; los clientes anteriores no envían la marca de estado y siguen usando la firma anterior. La verificación del cuerpo original en la migración aborta si no coincide con la definición revisada. Esta compatibilidad se deduce del código y debe probarse en aislamiento.

1. Con el bloqueo operativo vigente, aplicar la migración aprobada. Ante cualquier error, detenerse y revisar el rollback; no continuar por aproximación.
2. Confirmar que PostgREST puede leer `public.categories` y devuelve las seis categorías esperadas activas. Esperar la actualización de caché si fuera necesario; `PGRST205` no prueba que falte la tabla.
3. Publicar la aplicación nueva y verificar, en todas las instancias, la portada, catálogo y fichas. Antes de volver a usar el panel, cerrar todos los formularios de producto abiertos y abrirlos de nuevo: los formularios anteriores no envían la instantánea que detecta cambios de estado. Verificar la edición de productos con categorías históricas.
4. Recién después de verificar la aplicación nueva en todas las instancias y cerrar los formularios abiertos, volver a permitir la creación y asignación de categorías y los cambios de estado. Comprobar que una categoría desactivada conserva productos y vínculos y que al reactivarla reaparecen.

No publicar la aplicación nueva antes de confirmar el paso 2: una tabla inexistente o no disponible en la caché puede provocar un error de lectura en el encabezado de toda la tienda. No ejecutar los scripts de prueba transaccionales en producción.
