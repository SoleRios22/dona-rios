# Banner administrable del header

## Instalación

Ejecutar en Supabase la migración `supabase/migrations/20261107_site_settings.sql` antes de utilizar Configuración. No ejecutar `tests/site-settings-rls.sql` allí: es una fixture exclusiva para una base local vacía y descartable.

La migración crea una única fila (`id = 1`), inicialmente desactivada y sin texto. El servidor puede leer la configuración con el cliente Supabase habitual. Solamente usuarios autenticados para los que `public.is_admin()` devuelve verdadero pueden actualizar `banner_enabled` y `banner_text`. No se conceden permisos para insertar, borrar ni cambiar el ID o la fecha; un trigger actualiza `updated_at`.

La Server Action comprueba nuevamente sesión y rol, valida tipos y límite de 160 caracteres, y escribe usando el cliente de sesión sujeto a RLS. No utiliza Service Role Key. Después de guardar revalida el layout raíz para actualizar el header.

Si falta la tabla o falla su lectura, la tienda sigue sin banner y Configuración muestra un error en lugar de un formulario vacío que pueda sobrescribir datos guardados.

## Prueba manual

1. Iniciar sesión como administrador y entrar a **Configuración** desde el panel.
2. Escribir un texto, activar el banner y comprobar la vista previa. No se publica hasta guardar.
3. Guardar, abrir la tienda y recargar: el mensaje debe aparecer encima de la navegación, dentro del header sticky.
4. Revisar celular y escritorio, desplazar la página y probar un mensaje de 160 caracteres, incluso una palabra larga. Debe ajustarse sin desbordar horizontalmente.
5. Desactivar y guardar. No debe quedar espacio vacío. Recargar Configuración: el texto debe conservarse. Reactivar y guardar para recuperarlo.
6. Editar el mensaje y guardar. Activar con texto vacío o espacios: no debe aparecer el banner.
7. Probar pegar más de 160 caracteres: el campo los limita. La Server Action y la base también rechazan entradas que superan el límite si se evita la validación del navegador.
8. Probar con sesión de cliente y sin sesión: no se debe poder administrar la configuración. Las escrituras directas a Supabase también están protegidas por RLS.

## Verificación realizada

- `node tests/site-settings.test.mjs`: cinco pruebas de renderizado, escape de HTML, autorización y validación de la Server Action, conservación del texto, revalidación y manejo de errores. El cliente Supabase se simula en estas pruebas.
- Migración y `tests/site-settings-rls.sql` ejecutadas en PostgreSQL 17 local descartable: lectura anónima, denegación de escritura para visitantes/clientes, actualización de administrador, límite de longitud, timestamp, conservación del texto y protección de fila única. La fixture reproduce `is_admin()` del esquema del proyecto.
- Chrome contra el build de producción, interceptando Supabase con datos locales simulados: vista previa, guardado con la Server Action real, recarga con texto conservado, banner oculto sin espacio, texto vacío oculto y acceso de cliente denegado. Se revisaron capturas y ausencia de desbordamiento en 1440, 375 y 320 px, y posición sticky al desplazar.
- ESLint, TypeScript, build y `git diff --check` correctos. Next.js informa un aviso por un `package-lock.json` externo al repositorio, sin impedir el build.

No se ejecutaron migraciones remotas. La prueba con el Supabase real queda para después de aplicar la migración. No se implementaron promociones ni reglas de envío gratis.
