# Reseñas BBPS

Tabla de solo lectura con las reseñas de Google del Bahía Blanca Plaza Shopping.

- `/`: tabla, descarga a Excel y botón ACTUALIZAR
- `/admin`: perfil a monitorear (sin contraseña)

## Puesta en marcha

1. **Token de Apify.** Crear una cuenta gratis en https://apify.com (no pide tarjeta) y copiar el token desde
   *Settings → API & Integrations*.
2. **GitHub.** Crear un repositorio y subir el contenido de esta carpeta. `package.json` y `vercel.json` tienen que
   quedar en la raíz del repositorio.
3. **Vercel.** *Add New → Project*, importar el repositorio y, antes de tocar *Deploy*, agregar en
   *Environment Variables*:

   | Nombre | Valor |
   | --- | --- |
   | `APIFY_TOKEN` | el token del paso 1 |

   Si la variable se agrega después, hay que hacer *Redeploy* para que tome efecto.
4. **Primera carga.** Abrir la web y tocar **ACTUALIZAR**.

## Costos

Apify da US$ 5 de crédito gratis por mes y cobra US$ 0,60 cada 1.000 reseñas leídas (plan gratis, diciembre de 2026).

- La primera carga trae las 5.000 reseñas más recientes: unos US$ 3.
- Cada actualización lee solo las posteriores a la última guardada, más un día de margen.

Para cambiar ese tope, agregar en Vercel la variable `MAX_RESENAS` **antes** de la primera carga. Las actualizaciones
siguientes solo buscan reseñas nuevas, así que subir el tope después no trae las más viejas.

## Dónde se guardan los datos

En la misma cuenta de Apify, en *Storage → Key-value stores → resenas-bbps*. Para empezar de cero, borrar ese almacén y
hacer *Redeploy* en Vercel.

## Logo

Está en `public/recursos/logo.png` (349 × 30 px). Se puede reemplazar por uno más grande con el mismo nombre y las
mismas proporciones.
