const mensajesAutenticacion = new Map([
	['invalid_credentials', 'El correo o la contraseña no son correctos.'],
	['email_not_confirmed', 'Confirma tu correo electrónico y vuelve a intentarlo.'],
	['email_address_invalid', 'Escribe un correo electrónico válido.'],
	['weak_password', 'La contraseña no cumple los requisitos de seguridad.'],
	['over_email_send_rate_limit', 'Has solicitado demasiados correos. Espera un momento e inténtalo de nuevo.'],
	['email_rate_limit_exceeded', 'Has solicitado demasiados correos. Espera un momento e inténtalo de nuevo.']
]);

export class ErrorUsuario extends Error {
	constructor(mensaje) {
		super(mensaje);
		this.name = 'ErrorUsuario';
	}
}

export function mensajeErrorUsuario(error, mensajePredeterminado) {
	if (error instanceof ErrorUsuario) return error.message;
	const mensajePorCodigo = mensajesAutenticacion.get(error?.code || error?.error_code);
	if (mensajePorCodigo) return mensajePorCodigo;

	const mensaje = error?.message || '';
	if (/invalid login credentials/i.test(mensaje)) {
		return 'El correo o la contraseña no son correctos.';
	}
	if (/email not confirmed/i.test(mensaje)) {
		return 'Confirma tu correo electrónico y vuelve a intentarlo.';
	}
	if (/email.*(already registered|already exists)|user.*already (registered|exists)/i.test(mensaje)) {
		return 'Ese correo ya está asociado a una cuenta. Usa otro correo o inicia sesión.';
	}
	if (/email.*(invalid|validate)|invalid.*email/i.test(mensaje)) {
		return 'Escribe un correo electrónico válido.';
	}
	if (/password.*(weak|at least|minimum|characters|length)/i.test(mensaje)) {
		return 'La contraseña no cumple los requisitos de seguridad.';
	}
	if (/email rate limit exceeded|too many requests|for security purposes/i.test(mensaje)) {
		return 'Has solicitado demasiados correos. Espera un momento e inténtalo de nuevo.';
	}
	return mensajePredeterminado;
}
