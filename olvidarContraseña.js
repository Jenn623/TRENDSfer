import { supabase } from './supabase.js';

const form = document.querySelector('.form-recuperarContraseña');
const mensaje = document.querySelector('[data-mensaje-recuperacion]');
const rateLimitStorageKey = 'trendsfer:recovery-email-rate-limit-until';
const recoveryCompletedStorageKey = 'trendsfer:password-recovery-completed';
const estimatedRateLimitMs = 60 * 60 * 1000;
let rateLimitCountdown;

window.addEventListener('storage', (event) => {
    if (event.key === recoveryCompletedStorageKey) {
        window.location.replace('./index.html');
    }
});

function formatoTiempo(ms) {
    const segundosTotales = Math.ceil(ms / 1000);
    const horas = Math.floor(segundosTotales / 3600);
    const minutos = Math.floor((segundosTotales % 3600) / 60);
    const segundos = segundosTotales % 60;
    return `${horas} h ${minutos} min ${segundos} s`;
}

function iniciarCuentaRegresiva(until) {
    if (rateLimitCountdown) window.clearInterval(rateLimitCountdown);

    const informarTiempoRestante = () => {
        const restante = until - Date.now();
        if (restante <= 0) {
            window.clearInterval(rateLimitCountdown);
            rateLimitCountdown = null;
            localStorage.removeItem(rateLimitStorageKey);
            console.info('Terminó el tiempo de espera estimado. Puedes intentar solicitar otro enlace; el límite puede seguir activo si se enviaron más correos desde el proyecto.');
            return;
        }

        console.info(`Tiempo estimado antes de volver a solicitar el enlace: ${formatoTiempo(restante)}. Es una estimación basada en el límite predeterminado; Supabase no informa el tiempo exacto y el contador no incluye otros correos enviados por el proyecto.`);
    };

    informarTiempoRestante();
    rateLimitCountdown = window.setInterval(informarTiempoRestante, 60 * 1000);
}

function iniciarEsperaEstimada() {
    const guardado = Number(localStorage.getItem(rateLimitStorageKey));
    const hasta = Number.isFinite(guardado) && guardado > Date.now()
        ? guardado
        : Date.now() + estimatedRateLimitMs;

    localStorage.setItem(rateLimitStorageKey, String(hasta));
    iniciarCuentaRegresiva(hasta);
}

function limpiarEsperaEstimada() {
    if (rateLimitCountdown) window.clearInterval(rateLimitCountdown);
    rateLimitCountdown = null;
    localStorage.removeItem(rateLimitStorageKey);
}

function esLimiteDeCorreo(error) {
    return error?.code === 'over_email_send_rate_limit'
        || /email rate limit exceeded/i.test(error?.message || '');
}

const esperaGuardada = Number(localStorage.getItem(rateLimitStorageKey));
if (Number.isFinite(esperaGuardada) && esperaGuardada > Date.now()) {
    iniciarCuentaRegresiva(esperaGuardada);
} else {
    localStorage.removeItem(rateLimitStorageKey);
}

if (form && mensaje) {
    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        const correo = form.querySelector('input[name="correo"]').value.trim();
        const boton = form.querySelector('button[type="submit"]');

        try {
            boton.disabled = true;
            mensaje.textContent = '';

            const { error } = await supabase.auth.resetPasswordForEmail(correo, {
                redirectTo: new URL('./NuevaContraseña.html', window.location.href).href
            });

            if (error) throw error;

            limpiarEsperaEstimada();
            mensaje.textContent = 'Si existe una cuenta asociada a este correo, recibirás un enlace para restablecer la contraseña.';
        } catch (error) {
            console.error('No se pudo enviar el enlace de recuperación:', error);
            if (esLimiteDeCorreo(error)) iniciarEsperaEstimada();
            mensaje.textContent = 'No se pudo enviar el enlace. Inténtalo de nuevo más tarde.';
        } finally {
            boton.disabled = false;
        }
    });
}