import { supabase } from './supabase.js';
import { crearUrlConInvitacion, obtenerInvitacionAmigo } from './invitacion-amigo.js';
import { mensajeErrorUsuario } from './mensajes-usuario.js';

const formRegistro = document.querySelector('.form-registro');
const idPerfilInvitador = obtenerInvitacionAmigo();
const mensajeCorreoRegistrado = 'No se pudo completar el registro. Si ya tienes una cuenta, inicia sesión o recupera tu contraseña.';

if (formRegistro) {
    formRegistro.addEventListener('submit', async (e) => {
        e.preventDefault();

        const nombre = formRegistro.querySelector('input[name="nombre"]').value;
        const apellidos = formRegistro.querySelector('input[name="apellidos"]').value;
        const apodo = formRegistro.querySelector('input[name="apodo"]').value;
        const email = formRegistro.querySelector('input[name="correo"]').value;
        const contraseña = formRegistro.querySelector('input[name="contrasena"]').value;

        try {
            const { data, error } = await supabase.auth.signUp({
                email,
                password: contraseña,
                options: {
                    data: { nombre, apellido: apellidos, apodo }
                }
            });

            if (error) throw error;

            if (data.user?.identities?.length === 0) {
                alert(mensajeCorreoRegistrado);
                return;
            }

            if (data.session) {
                window.location.href = crearUrlConInvitacion(
                    './principal.html',
                    idPerfilInvitador
                ).href;
                return;
            }

            alert('Cuenta creada. Revisa tu correo para confirmar el registro.');
            window.location.href = crearUrlConInvitacion(
                './index.html',
                idPerfilInvitador
            ).href;

        } catch (error) {
            console.error('Error durante el registro:', error.message);
            const esCorreoRegistrado = ['user_already_exists', 'email_exists', 'email_already_exists']
                .includes(error?.code);
            alert(esCorreoRegistrado
                ? mensajeCorreoRegistrado
                : 'No se pudo crear la cuenta: ' + mensajeErrorUsuario(error, 'Revisa los datos e inténtalo de nuevo.'));
        }
    });
}