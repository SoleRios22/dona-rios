# Google Analytics 4 — Doña Ríos

ID: `G-YQDBHN7CBT`. Integración con `next/script` y `usePathname` en el layout raíz. No requiere paquetes ni variables de entorno adicionales. Vercel Web Analytics permanece intacto.

## Configuración necesaria en GA4 antes de publicar

En Administrar → Flujos de datos → flujo web correspondiente al ID:

1. Desactivar **Medición mejorada** completa. Esta integración envía `page_view` manualmente. `send_page_view: false` impide la vista inicial automática, pero **no** las vistas automáticas por historial de Medición mejorada. Desactivarla también evita recolección automática de búsquedas, enlaces salientes (como WhatsApp), formularios y descargas.
2. En la configuración de la etiqueta, mantener desactivada la recopilación de datos proporcionados por usuarios y no agregar etiquetas, eventos ni parámetros que extraigan datos del DOM. No instalar otra etiqueta GA4/GTM para este mismo flujo.

Estas opciones pertenecen a la cuenta de Google y no se pueden verificar desde este repositorio. La validación de ausencia de duplicados y datos personales en los envíos reales depende de esta configuración.

## Datos y alcance

- Se mide la entrada y cada cambio de pathname público, incluidos Atrás/Adelante. Los renders repetidos no suman vistas. Cambiar solo parámetros o fragmentos no suma vistas.
- Solo se admiten inicio, contacto, sobre nosotros, guías, privacidad, términos, carrito, favoritos y rutas de productos/categorías. Los slugs se reemplazan por `/producto/[slug]` y `/categoria/[tag]`: se cuentan visitas pero no se distingue cada producto/categoría en los informes.
- Se excluyen admin, login, auth, pedidos, checkout (incluida confirmación) y rutas desconocidas. Una entrada privada no carga el script; al navegar a una ruta privada se desactiva la recolección de GA4 y se limpian los metadatos globales. No cambia el funcionamiento de esas pantallas.
- Se usan títulos fijos, URLs sin parámetros ni fragmentos y solo el origen del referente externo. No se leen formularios, sesión, Supabase, carrito ni pedidos, ni se envían nombres, emails, teléfonos, direcciones, IDs de usuario/pedido o tokens. No se conservan UTM ni identificadores publicitarios. GA4 usa sus identificadores de navegador/cookies para estadísticas; no equivale a navegación anónima sin cookies.
- Google Signals, personalización publicitaria y almacenamiento/datos publicitarios desactivados en el código. No se agregan eventos de ecommerce ni conversiones.

## Comprobaciones locales

Con Node 22.16 o posterior:

```sh
node --experimental-strip-types tests/ga4.test.mjs
npx --no-install tsc --noEmit --incremental false
npm run lint
npm run build
npm run start
```

Las pruebas automatizadas verifican los comandos generados (no contactan Google): inicialización única, navegación, Atrás/Adelante, exclusión de rutas privadas, limpieza de URLs/referente y desactivación publicitaria.

También se verificó el build de producción en Chrome sin ventana, interceptando la descarga de Google: cuatro vistas al recorrer guías → contacto → Atrás → Adelante sin recargar el documento, una sola carga de etiqueta, eliminación de parámetros/fragmentos y ninguna carga de Google al entrar directamente a login. Esto confirma el comportamiento local de la integración, no la recepción por el servicio real ni la configuración del flujo.

## Verificación en navegador antes del despliegue

Usar datos ficticios: las visitas locales también llegan al flujo real si no hay un filtro de tráfico de desarrolladores/interno. Sin bloqueadores, abrir `http://localhost:3000` con DevTools → Network → Preserve log y filtrar `collect`. También puede usarse Google Tag Assistant para habilitar depuración y ver los eventos en GA4 → DebugView.

1. Recargar inicio: un solo `page_view` (`en=page_view`, `tid=G-YQDBHN7CBT`). La etiqueta `gtag/js` debe cargarse una sola vez por documento.
2. Navegar con enlaces internos a guías, contacto, productos/categorías y usar Atrás/Adelante: un `page_view` por cambio. Revisar todos los eventos dentro de peticiones agrupadas; una petición puede contener más de un evento.
3. Abrir `/?email=prueba@example.invalid#token-ficticio` y navegar desde ahí. En las peticiones, `dl` (page_location), `dr` (page_referrer) y `dt` (page_title) deben estar limpios. Los slugs de producto/categoría deben estar reemplazados por sus plantillas. No enviar datos reales durante la prueba.
4. Entrar a checkout, login, pedidos o admin: no debe haber eventos de GA4 en esas rutas. Al volver a inicio debe aparecer una sola vista, sin URL privada como referente. Abrir login directamente en una pestaña nueva: no debe cargar `gtag/js`.
5. Interactuar con formularios usando datos ficticios: no deben aparecer `form_start`, `form_submit`, `view_search_results` ni datos de campos. Si aparecen vistas duplicadas o eventos automáticos, revisar Medición mejorada y otras etiquetas del flujo antes de publicar.

`window.dataLayer` permite inspeccionar la cola local de comandos. Esa cola por sí sola no confirma recepción por Google.

## Después del despliegue

Repetir la misma secuencia en el dominio público con Tag Assistant/DebugView y comprobar visitantes y páginas en Tiempo real. Probar una entrada desde otro sitio para verificar la procedencia; el referente se limita al origen. Los informes estándar pueden demorar 24–48 horas. No es necesario ni conveniente agregar una segunda etiqueta desde Vercel, GTM o el panel de Google.

Referencias: [Next.js Script](https://nextjs.org/docs/app/api-reference/components/script), [vistas manuales y duplicación](https://developers.google.com/analytics/devguides/collection/ga4/views), [medición mejorada](https://support.google.com/analytics/answer/9216061).
