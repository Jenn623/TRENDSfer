<<<<<<< HEAD
# TRENDSfer
Repositorio de la aplicación TRENDSfer

## Cobros CoDi a la cuenta del acreedor

La función `crear-cobro-codi` usa la cuenta CoDi predeterminada del acreedor de la deuda. Antes de probar este flujo:

1. Ejecuta [`../supabase/pagos-pey.sql`](../supabase/pagos-pey.sql) y después [`../supabase/pey-cuentas-destino.sql`](../supabase/pey-cuentas-destino.sql) en Supabase.
2. Configura `PEY_API_KEY` y `PEY_WEBHOOK_SECRET` como secretos de las Edge Functions; nunca los guardes en el frontend.
3. Despliega `registrar-cuenta-codi`, `crear-cobro-codi` y `pey-webhook`.
4. Cada acreedor registra una CLABE cuyo titular autorizó su uso. PEY registra estas cuentas como personales (`PERSON`); el registro CoDi puede tardar hasta 5 días hábiles.
5. Cuando PEY marque la cuenta como `ACTIVE`, el acreedor la selecciona como predeterminada en la página de cuentas. Solo entonces podrá generarse un QR para esa deuda.

El webhook `bank.account.updated` actualiza el estado de la cuenta y `codi.qr.payment_received` confirma los pagos.
=======
# TRENDSfer

TRENDSfer es una aplicación web para registrar y administrar deudas entre personas. Permite crear tickets de deuda, dar seguimiento a su aceptación y pago, y consultar los saldos pendientes. La aplicación también incluye funciones para gestionar amistades, notificaciones y pagos mediante CoDi.

## Funcionalidades

- Registro e inicio de sesión con correo electrónico.
- Perfil de usuario con opción para editar información y avatar.
- Búsqueda de usuarios, solicitudes de amistad e invitaciones para compartir el perfil.
- Creación de tickets de deuda y confirmación por parte de la persona deudora.
- Consulta de deudas, saldos pendientes, abonos e historial de pagos.
- Notificaciones y actualización en tiempo real de los cambios en tickets y pagos.
- Registro de cuentas bancarias para CoDi y selección de una cuenta predeterminada.
- Generación de códigos QR para pagar una deuda completa o realizar un abono.

## Tecnologías

- **Interfaz:** HTML, CSS y JavaScript con módulos nativos del navegador.
- **Autenticación y datos:** Supabase Auth y PostgreSQL.
- **Actualizaciones:** Supabase Realtime.
- **Archivos de perfil:** Supabase Storage.
- **Pagos CoDi:** funciones Edge de Supabase y la integración con PEY.

El frontend es estático y no requiere un proceso de compilación. La biblioteca de Supabase se carga como módulo desde jsDelivr.

## Estructura del proyecto

- `index.html`, `registro.html`: inicio de sesión y creación de cuenta.
- `principal.html`, `ticket.html`, `AceptarDeuda.html`, `PagarDeuda.html`: resumen, creación, aceptación y pago de deudas.
- `amigos.html`, `CompartirPerfil.html`: amistades e invitaciones.
- `cuenta.html`, `EditarPerfil.html`, `AgregarTarjeta.html`: perfil y cuentas CoDi.
- `Notificaciones.html`: notificaciones de la cuenta.
- `olvidarcontraseña.html`, `NuevaContraseña.html`: solicitud de enlace y cambio de contraseña mediante Supabase Auth.
- `styles/`, `img/`: estilos e imágenes de la interfaz.
- `supabase.js`: inicialización del cliente de Supabase.
- `supabase-tickets-auth.sql` y `supabase/`: scripts SQL presentes en el proyecto.

## Puesta en marcha local

Se necesita un proyecto de Supabase con el esquema, las políticas de seguridad y los servicios que utiliza la aplicación. La configuración del cliente se encuentra en `supabase.js`; debe apuntar al proyecto correspondiente y usar su clave publicable.

Para servir los archivos localmente, abre una terminal en la carpeta que contiene `index.html` y ejecuta:

```bash
python -m http.server 8000
```

Después, abre `http://localhost:8000` en el navegador. También se puede utilizar la extensión Live Server de Visual Studio Code. No abras las páginas directamente con `file://`, ya que la aplicación utiliza módulos JavaScript.

En Supabase, abre **Authentication > URL Configuration** y configura:

- **Site URL:** el dominio principal publicado en Vercel, por ejemplo `https://tu-proyecto.vercel.app` (sin `localhost`).
- **Redirect URLs:** añade `https://tu-proyecto.vercel.app/NuevaContraseña.html` y, si usas desarrollo local, la URL correspondiente al puerto que realmente utilizas, por ejemplo `http://localhost:8000/NuevaContraseña.html`.

La solicitud de recuperación devuelve al usuario a `NuevaContraseña.html` en el mismo dominio donde abrió la aplicación. Si la URL no está permitida, Supabase puede redirigir a la **Site URL** configurada; por eso, después de cambiar estos valores, solicita un correo nuevo desde la versión publicada y no reutilices un enlace anterior. Las tablas utilizadas por la aplicación incluyen `Usuarios`, `Tickets`, `Saldos_Tickets`, `Pagos`, `Amigos`, `Notificaciones` y `Cuentas_Bancarias`.

## Publicación

La interfaz puede alojarse en un servicio de sitios estáticos, como Vercel, Render Static Sites o Cloudflare Pages. En Vercel, selecciona el directorio que contiene `index.html`, el preset **Other** y deja vacío el comando de compilación. No se necesita un servidor de aplicación.

La base de datos, la autenticación, el almacenamiento y las funciones Edge se configuran y despliegan por separado en Supabase. Para los pagos CoDi se requieren las funciones `registrar-cuenta-codi`, `crear-cobro-codi` y `pey-webhook`, además de una cuenta PEY habilitada.

## Configuración de pagos CoDi

El flujo de cobro utiliza la cuenta CoDi predeterminada del acreedor asociado a la deuda. Para habilitarlo:

1. Aplica en Supabase las migraciones SQL de pagos y cuentas CoDi correspondientes al proyecto.
2. Configura `PEY_API_KEY` y `PEY_WEBHOOK_SECRET` como secretos de las funciones Edge.
3. Despliega `registrar-cuenta-codi`, `crear-cobro-codi` y `pey-webhook`.
4. Registra una CLABE cuyo titular haya autorizado su uso. La cuenta debe completar el registro de CoDi y quedar en estado `ACTIVE` antes de seleccionarla como predeterminada.
5. Configura el webhook de PEY para que los cambios de estado de la cuenta y las confirmaciones de pago lleguen a `pey-webhook`.

La activación de una cuenta puede tardar hasta cinco días hábiles. Las claves privadas de PEY deben permanecer en los secretos de Supabase y nunca incluirse en el código del navegador.

## Alcance del repositorio

El código del frontend utiliza un proyecto de Supabase ya configurado. En el entorno de desarrollo, parte de los archivos SQL y el código fuente de las funciones Edge se encuentran fuera de esta carpeta. Por ello, el contenido de este repositorio por sí solo no permite reconstruir todo el backend desde cero. Antes de compartirlo o migrarlo, incorpora y versiona los scripts y las funciones necesarios, o documenta por separado dónde se mantienen y cómo se despliegan.

## Consideraciones antes de producción

- La clave publicable de Supabase puede utilizarse en el frontend, pero el acceso a los datos debe estar protegido mediante Row Level Security y políticas adecuadas.
- No publiques claves de servicio, secretos de PEY ni otras credenciales privadas en archivos del frontend.
- La recuperación de contraseña utiliza enlaces de Supabase Auth. Configura y prueba las plantillas y el envío de correo del proyecto antes de habilitarla en producción.
- Si Supabase responde `email rate limit exceeded`, la consola muestra una espera aproximada de una hora desde el primer rechazo observado en ese navegador. No es el tiempo exacto del servidor ni considera los correos que envíen otras personas del proyecto.
>>>>>>> adfa7dc76d79bc187689a8c9642c6ad84aa0e8fa
