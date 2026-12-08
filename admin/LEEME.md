# Panel de control · ProEvidence El Salvador

Sistema para llevar inventario, ventas, compras, devoluciones, gastos, ganancias y reparto entre socios. Es HTML/CSS/JS puro (igual que tu tienda), sin instalar nada.

## Qué incluye

| Sección | Qué hace |
|---|---|
| **Resumen** | Ventas netas, utilidad bruta y neta, gastos, valor del inventario, por cobrar, efectivo y patrimonio estimados. Gráfica de 6 meses, stock bajo, productos más rentables, gastos por categoría. Filtro por periodo. |
| **Inventario** | Productos con stock, costo promedio, precio, margen y valor. Historial por producto, ajustes (mermas, conteo físico) y alertas de stock bajo. |
| **Ventas** | Varias líneas por venta, descuento, envío cobrado, pagado/pendiente (con enlace de cobro por WhatsApp). Edita o elimina; el stock se recalcula solo. |
| **Compras** | Entrada de mercadería con envío/aduana incluidos en el costo real por unidad. |
| **Devoluciones** | Desde una venta: cuánto se reembolsa y si el producto vuelve al inventario. |
| **Gastos** | Publicidad, envíos, empaque, comisiones, etc. |
| **Socios y capital** | Porcentajes, aportes, retiros y cuánto le toca a cada socio de la utilidad (del periodo y acumulada). |
| **Respaldo** | Descarga/restaura todo en JSON y exporta a CSV (Excel). |

## Cómo se calcula

- **Costo del producto**: promedio ponderado de tus compras (incluye envío/aduana).
- **Utilidad bruta** = ventas netas (menos devoluciones) − costo de lo vendido.
- **Utilidad neta** = utilidad bruta − gastos − mermas.
- **Reparto a socios** = utilidad neta × porcentaje de cada socio. "Por retirar" = lo que le tocó − lo que ya retiró.
- **Efectivo estimado** = aportes + ventas cobradas − compras − gastos − reembolsos − retiros. Es una estimación según lo que registres, no un saldo bancario.

## Paso 1 · Subirlo a tu GitHub

1. En tu repositorio `Suplementos-Deportivos`, crea la carpeta `admin/` y copia dentro **todo el contenido de esta carpeta** (index.html, styles.css, app.js, calc.js, store.js, config.js).
2. Haz commit y push.
3. Si tu sitio ya se publica con GitHub Pages en `proevidencesupps.com`, el panel quedará en **`proevidencesupps.com/admin/`**.

> El panel incluye `noindex` para que Google no lo muestre, pero la dirección es pública. **No guardes datos reales en modo local en un equipo compartido, y activa el paso 2–4 para tener contraseña.**

## Paso 2 · Probarlo (modo local)

Con `config.js` vacío, el panel funciona de inmediato y guarda todo **en el navegador de ese dispositivo**. Sirve para probar, pero:

- Si borras los datos del navegador o cambias de equipo, **se pierden**.
- Los datos no se comparten entre tu teléfono y tu computadora.

Por eso conviene pasar a Supabase antes de usarlo en serio.

## Paso 3 · Guardar en la nube con Supabase

1. Entra a tu proyecto de Supabase (o crea uno gratis en supabase.com).
2. Abre **SQL Editor**, pega el contenido de `supabase-schema.sql` y ejecútalo. Crea la tabla y activa la seguridad (solo usuarios con sesión pueden leer/escribir).
3. En **Authentication → Users**, crea tu usuario con tu correo y una contraseña fuerte (marca la confirmación automática si te la ofrece).
4. En **Authentication**, en la configuración de proveedores/registro, **desactiva el registro abierto de nuevos usuarios** ("Allow new users to sign up"). Así nadie más puede crear una cuenta.
5. En **Project Settings → API**, copia la **Project URL** y la clave **anon / publishable** y pégalas en `config.js`:

   ```js
   SUPABASE_URL: 'https://xxxx.supabase.co',
   SUPABASE_ANON_KEY: 'eyJ...',
   ```
   La clave `anon` es pública por diseño; la protección real son las reglas de seguridad del paso 2 y tu contraseña. **Nunca pegues aquí la clave `service_role`.**
6. Sube `config.js` a GitHub. Al abrir `/admin/` te pedirá correo y contraseña.

Para pasar tus datos del modo local a la nube: antes de editar `config.js`, entra a **Respaldo → Descargar respaldo**. Después de conectar Supabase, inicia sesión y usa **Restaurar respaldo**.

## Cuidar tus datos

- Descarga un **respaldo JSON cada semana** (o después de días con muchas ventas) y guárdalo en tu correo o Drive. Es tu seguro, aunque uses Supabase.
- Los proyectos del plan gratuito de Supabase pueden pausarse si pasa mucho tiempo sin uso; se reactivan desde su panel. Si dejas de usarlo por semanas, revisa que siga activo.
- Orden recomendado para arrancar: (1) registra tu capital en **Socios** (aporte), (2) crea tus productos con stock inicial y costo, (3) registra ventas y gastos día a día.

## Notas

- Si vendes algo que cobras después, usa "Pendiente de pago" y luego "Marcar pagada".
- Para devolver dinero de una venta pendiente, pon reembolso 0.
- Un producto con movimientos no se elimina: desmarca "Producto activo" para archivarlo.
