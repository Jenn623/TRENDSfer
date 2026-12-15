import { supabase } from './supabase.js';
import { ErrorUsuario, mensajeErrorUsuario } from './mensajes-usuario.js';

const form = document.querySelector('.form-recuperarContraseña');
const mensaje = document.querySelector('[data-mensaje-recuperacion]');
const recoveryMarker = 'trendsfer:password-recovery';
const recoveryCompletedStorageKey = 'trendsfer:password-recovery-completed';
let recoverySessionValid = false;

function mostrarFormulario() {
    recoverySessionValid = true;
    form.hidden = false;
    mensaje.textContent = 'El enlace es válido. Elige una contraseña nueva de al menos 8 caracteres.';
}

if (form && mensaje) {
    supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY' && session) {
            sessionStorage.setItem(recoveryMarker, 'true');
            mostrarFormulario();
        }
    });

    supabase.auth.getSession().then(({ data, error }) => {
        if (error) throw error;

        if (data.session && sessionStorage.getItem(recoveryMarker) === 'true') {
            mostrarFormulario();
            return;
        }

        mensaje.textContent = 'Abre el enlace de recuperación enviado a tu correo. Si venció, solicita uno nuevo.';
    }).catch((error) => {
        console.error('No se pudo validar la sesión de recuperación:', error);
        mensaje.textContent = 'No se pudo validar el enlace. Solicita uno nuevo e inténtalo otra vez.';
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        const nuevaContrasena = form.querySelector('input[name="contrasena"]').value;
        const confirmarContrasena = form.querySelector('input[name="confirmarContrasena"]').value;
        const boton = form.querySelector('button[type="submit"]');

        if (!recoverySessionValid) {
            mensaje.textContent = 'El enlace no es válido o ha vencido. Solicita uno nuevo.';
            return;
        }

        if (nuevaContrasena.length < 8) {
            mensaje.textContent = 'La contraseña debe tener al menos 8 caracteres.';
            return;
        }

        if (nuevaContrasena !== confirmarContrasena) {
            mensaje.textContent = 'Las contraseñas no coinciden.';
            return;
        }

        try {
            boton.disabled = true;
            const { data, error: sessionError } = await supabase.auth.getSession();
            if (sessionError) throw sessionError;
            if (!data.session) throw new ErrorUsuario('El enlace de recuperación venció. Solicita uno nuevo.');

            const { error } = await supabase.auth.updateUser({ password: nuevaContrasena });
            if (error) throw error;

            sessionStorage.removeItem(recoveryMarker);
            const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
            if (signOutError) {
                console.error('La contraseña se actualizó, pero no se pudo cerrar la sesión:', signOutError);
                mensaje.textContent = 'La contraseña se actualizó, pero no se pudo cerrar la sesión automáticamente. Vuelve al inicio e intenta cerrar sesión.';
                return;
            }

            localStorage.setItem(recoveryCompletedStorageKey, `${Date.now()}-${Math.random()}`);
            mensaje.textContent = 'La contraseña se actualizó. Inicia sesión con tu nueva contraseña.';
            window.location.replace('./index.html');
        } catch (error) {
            console.error('No se pudo actualizar la contraseña:', error);
            mensaje.textContent = mensajeErrorUsuario(error, 'No se pudo actualizar la contraseña. Inténtalo de nuevo.');
        } finally {
            boton.disabled = false;
        }
    });
}