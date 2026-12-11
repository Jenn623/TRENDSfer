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
