<<<<<<< HEAD
import { supabase } from './supabase.js';

export function aplicarAvatar(url) {
	const urlLimpia = typeof url === 'string' ? url.trim() : '';

	document.querySelectorAll('[data-usuario-inicial]').forEach((inicial) => {
		const contenedor = inicial.parentElement;
		if (!contenedor) return;

		const imagenExistente = contenedor.querySelector(':scope > img.avatar-img');

		if (!urlLimpia) {
			if (imagenExistente) imagenExistente.remove();
			inicial.hidden = false;
			return;
		}

		let imagen = imagenExistente;
		if (!imagen) {
			imagen = document.createElement('img');
			imagen.className = 'avatar-img';
			imagen.alt = 'Foto de perfil';
			imagen.decoding = 'async';
			contenedor.append(imagen);
		}

		imagen.onerror = () => {
			imagen.remove();
			inicial.hidden = false;
		};
		imagen.src = urlLimpia;
		inicial.hidden = true;
	});
}

export async function obtenerPerfilActual() {
	const { data: authData, error: authError } = await supabase.auth.getUser();
	if (authError) throw authError;
	if (!authData.user) return null;

	const { data: perfil, error: perfilError } = await supabase
		.from('Usuarios')
		.select('id_usuarios, nombre, apellido, apodo, email, avatar_url')
		.eq('email', authData.user.email)
		.maybeSingle();

	if (perfilError) throw perfilError;
	if (perfil) {
		aplicarAvatar(perfil.avatar_url);
	}
	return perfil ? { authUser: authData.user, perfil } : null;
=======
import { supabase } from './supabase.js';

export function aplicarAvatar(url) {
	const urlLimpia = typeof url === 'string' ? url.trim() : '';

	document.querySelectorAll('[data-usuario-inicial]').forEach((inicial) => {
		const contenedor = inicial.parentElement;
		if (!contenedor) return;

		const imagenExistente = contenedor.querySelector(':scope > img.avatar-img');

		if (!urlLimpia) {
			if (imagenExistente) imagenExistente.remove();
			inicial.hidden = false;
			return;
		}

		let imagen = imagenExistente;
		if (!imagen) {
			imagen = document.createElement('img');
			imagen.className = 'avatar-img';
			imagen.alt = 'Foto de perfil';
			imagen.decoding = 'async';
			contenedor.append(imagen);
		}

		imagen.onerror = () => {
			imagen.remove();
			inicial.hidden = false;
		};
		imagen.src = urlLimpia;
		inicial.hidden = true;
	});
}

export async function obtenerPerfilActual() {
	const { data: authData, error: authError } = await supabase.auth.getUser();
	if (authError) throw authError;
	if (!authData.user) return null;

	const { data: perfil, error: perfilError } = await supabase
		.from('Usuarios')
		.select('id_usuarios, nombre, apellido, apodo, email, avatar_url')
		.eq('email', authData.user.email)
		.maybeSingle();

	if (perfilError) throw perfilError;
	if (perfil) {
		aplicarAvatar(perfil.avatar_url);
	}
	return perfil ? { authUser: authData.user, perfil } : null;
>>>>>>> adfa7dc76d79bc187689a8c9642c6ad84aa0e8fa
}