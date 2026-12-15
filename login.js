import { supabase } from './supabase.js';
import { obtenerPerfilActual } from './auth-profile.js';
import { crearUrlConInvitacion, obtenerInvitacionAmigo } from './invitacion-amigo.js';
import { ErrorUsuario, mensajeErrorUsuario } from './mensajes-usuario.js';

const formLogin = document.querySelector('.formIniciar-sesion');
const idPerfilInvitador = obtenerInvitacionAmigo();
const enlaceRegistro = document.querySelector('.link-crearCuenta a');

if (enlaceRegistro && idPerfilInvitador) {
    enlaceRegistro.href = crearUrlConInvitacion('./registro.html', idPerfilInvitador).href;
}

if (formLogin) {
    supabase.auth.getSession().then(async ({ data, error }) => {
        if (error) throw error;
        if (!data.session) return;

        const sesion = await obtenerPerfilActual();
        if (!sesion) return;
        window.location.replace(crearUrlConInvitacion(
            './principal.html',
            idPerfilInvitador
        ).href);
    }).catch((error) => {
        console.error('No se pudo revisar la sesión activa:', error);
    });
}

if (formLogin) {
    formLogin.addEventListener('submit', async (e) => {
        e.preventDefault(); // Detiene el envío nativo del formulario

        // Capturamos los camposA
        const correoInput = formLogin.querySelector('input[name="correo"]');
        const contrasenaInput = formLogin.querySelector('input[name="contraseña"]') || formLogin.querySelector('input[name="contrasena"]');

        if (!correoInput || !contrasenaInput) {
            console.error('No se encontraron los inputs en el HTML');
            alert('No se pudo cargar el formulario. Recarga la página e inténtalo de nuevo.');
            return;
        }

        const correoIngresado = correoInput.value.trim();
        const contrasenaIngresada = contrasenaInput.value.trim();

        try {
            const { error: authError } = await supabase.auth.signInWithPassword({
                email: correoIngresado,
                password: contrasenaIngresada
            });

            if (authError) throw authError;

            const sesion = await obtenerPerfilActual();
            if (!sesion) {
                await supabase.auth.signOut();
                console.error('La cuenta se autenticó, pero no se encontró su perfil. Revisa la migración de Supabase y el registro del perfil.');
                throw new ErrorUsuario('No encontramos un perfil de TRENDSfer asociado a esta cuenta. Verifica que ingresaste con la cuenta correcta.');
            }

            localStorage.removeItem('usuarioSesion');
            alert('¡Bienvenido ' + (sesion.perfil.apodo || sesion.perfil.nombre) + '! Redirigiendo...');
            window.location.href = crearUrlConInvitacion(
                './principal.html',
                idPerfilInvitador
            ).href;

        } catch (error) {
            await supabase.auth.signOut();
            console.error('Error durante el inicio de sesión:', error);
            alert('No se pudo iniciar sesión: ' + mensajeErrorUsuario(error, 'Revisa tu correo y contraseña e inténtalo de nuevo.'));
        }
    });
}