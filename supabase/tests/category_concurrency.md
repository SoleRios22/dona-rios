# Prueba de concurrencia en base aislada

Con la migración aplicada en una base desechable, preparar un producto ficticio con varias categorías y una subcategoría. Usar dos conexiones independientes y capturar en el formulario la instantánea de categorías anterior al cambio. No ejecutar esta prueba en producción.

1. En la sesión A iniciar una transacción y ejecutar el guardado del producto con su instantánea; dejar la transacción abierta después de que retorne la función.
2. En la sesión B, dentro de otra transacción, intentar cambiar `is_active` de una categoría existente. Confirmar que el `UPDATE` espera el fin de la transacción A.
3. Confirmar A y verificar que B puede terminar; confirmar B. Revisar que el producto y sus asignaciones se mantengan.
4. Abrir un segundo formulario mientras la categoría está inactiva, reactivarla desde otra sesión y enviar el formulario anterior omitiendo la categoría y su subcategoría. Debe obtener `category_state_changed`; confirmar que ninguna modificación del producto ni de sus vínculos se guardó.
5. Repetir con la categoría aún inactiva y comprobar que sus vínculos se conservan; recargar con la categoría activa y comprobar que se puede quitar deliberadamente.

Usar solo fixtures de prueba y descartar la base aislada al finalizar.
