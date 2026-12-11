<<<<<<< HEAD
import { supabase } from './supabase.js';
import { aplicarAvatar, obtenerPerfilActual } from './auth-profile.js';

const MAX_BYTES_IMAGEN = 8 * 1024 * 1024;
const TAMANO_AVATAR = 512;
const CALIDAD_JPEG = 0.85;

// Recorta la imagen a un cuadrado centrado y la reduce a 512x512 en JPEG.
async function procesarImagenAvatar(archivo) {
	const esTipoImagen = archivo.type
		? archivo.type.startsWith('image/')
		: /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(archivo.name || '');

	if (!esTipoImagen) {
		throw new Error('Selecciona un archivo de imagen válido (JPG, PNG o WebP).');
	}
	if (archivo.size > MAX_BYTES_IMAGEN) {
		throw new Error('La imagen supera el límite de 8 MB. Elige una foto más ligera.');
	}

	let bitmap;
	try {
		bitmap = await createImageBitmap(archivo);
	} catch {
		throw new Error(
			'No se pudo leer la imagen seleccionada. Algunos formatos (como fotos HEIC de iPhone) no son compatibles con el navegador; prueba con JPG, PNG o WebP.'
		);
	}

	try {
		const lado = Math.min(bitmap.width, bitmap.height);
		if (lado <= 0) {
			throw new Error('La imagen seleccionada no tiene dimensiones válidas.');
		}
		const origenX = Math.floor((bitmap.width - lado) / 2);
		const origenY = Math.floor((bitmap.height - lado) / 2);

		const canvas = document.createElement('canvas');
		canvas.width = TAMANO_AVATAR;
		canvas.height = TAMANO_AVATAR;
		const ctx = canvas.getContext('2d');
		if (!ctx) {
			throw new Error('Tu navegador no pudo procesar la imagen.');
		}

		// Fondo blanco para evitar fondos negros al convertir imágenes con transparencia a JPEG.
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(0, 0, TAMANO_AVATAR, TAMANO_AVATAR);
		ctx.drawImage(bitmap, origenX, origenY, lado, lado, 0, 0, TAMANO_AVATAR, TAMANO_AVATAR);

		const blob = await new Promise((resolve) => {
			canvas.toBlob(resolve, 'image/jpeg', CALIDAD_JPEG);
		});
		if (!blob) {
			throw new Error('No se pudo convertir la imagen a formato JPEG.');
		}
		return blob;
	} finally {
		bitmap.close();
	}
}

export function iniciarEdicionPerfil(root = document) {
	const formulario = root.querySelector('.form-registro');
	if (!formulario || formulario.dataset.inicializado === 'true') return;
	formulario.dataset.inicializado = 'true';

	const campoNombre = formulario.querySelector('[name="nombre"]');
	const campoApellido = formulario.querySelector('[name="apellidos"]');
	const campoApodo = formulario.querySelector('[name="apodo"]');
	const campoCorreo = formulario.querySelector('[name="correo"]');
	const campoContrasena = formulario.querySelector('[name="contrasena"]');
	const botonGuardar = formulario.querySelector('[type="submit"]');
	const botonesEditarFoto = [...root.querySelectorAll('[data-editar-foto]')];
	const botonQuitarFoto = root.querySelector('[data-quitar-foto]');
	const inputFoto = root.querySelector('[data-input-foto]');

	function actualizarControlesFoto(deshabilitado) {
		botonesEditarFoto.forEach((boton) => {
			boton.disabled = deshabilitado;
			boton.setAttribute('aria-busy', String(deshabilitado));
		});
		if (botonQuitarFoto) {
			botonQuitarFoto.disabled = deshabilitado;
			botonQuitarFoto.setAttribute('aria-busy', String(deshabilitado));
		}
	}

	function mostrarBotonQuitarFoto(avatarUrl) {
		if (botonQuitarFoto) {
			botonQuitarFoto.hidden = !avatarUrl;
		}
	}

	async function cargarDatos() {
		try {
			const sesion = await obtenerPerfilActual();
			if (!sesion) {
				window.location.replace('./index.html');
				return null;
			}

			campoNombre.value = sesion.perfil.nombre || '';
			campoApellido.value = sesion.perfil.apellido || '';
			campoApodo.value = sesion.perfil.apodo || '';
			campoCorreo.value = sesion.authUser.email || sesion.perfil.email || '';
			const nombreVisible = sesion.perfil.apodo?.trim()
				|| sesion.perfil.nombre?.trim()
				|| sesion.authUser.email
				|| 'Usuario';
			document.querySelectorAll('[data-usuario-nombre]').forEach((elemento) => {
				elemento.textContent = nombreVisible;
			});
			document.querySelectorAll('[data-usuario-inicial]').forEach((elemento) => {
				elemento.textContent = nombreVisible.charAt(0).toUpperCase() || 'U';
			});
			mostrarBotonQuitarFoto(sesion.perfil.avatar_url);
			return sesion;
		} catch (error) {
			console.error('No se pudo cargar el perfil para editarlo:', error);
			alert('No se pudo cargar el perfil: ' + error.message);
			return null;
		}
	}

	let sesionActual;
	const sesionLista = cargarDatos().then((sesion) => {
		sesionActual = sesion;
		return sesion;
	});

	if (inputFoto && botonesEditarFoto.length > 0) {
		botonesEditarFoto.forEach((boton) => {
			boton.addEventListener('click', () => {
				if (boton.disabled) return;
				inputFoto.click();
			});
		});

		inputFoto.addEventListener('change', async () => {
			const archivo = inputFoto.files?.[0];
			if (!archivo) return;

			actualizarControlesFoto(true);
			try {
				const sesion = sesionActual || await sesionLista;
				if (!sesion) return;

				const blob = await procesarImagenAvatar(archivo);
				const rutaArchivo = `${sesion.authUser.id}/avatar.jpg`;

				const { error: uploadError } = await supabase.storage
					.from('avatares')
					.upload(rutaArchivo, blob, {
						upsert: true,
						contentType: 'image/jpeg'
					});
				if (uploadError) throw uploadError;

				const { data: urlData } = supabase.storage
					.from('avatares')
					.getPublicUrl(rutaArchivo);
				if (!urlData?.publicUrl) {
					throw new Error('No se pudo obtener la URL pública de la foto.');
				}

				const urlPublica = `${urlData.publicUrl}?v=${Date.now()}`;
				const { error: rpcError } = await supabase.rpc('actualizar_avatar', {
					p_url: urlPublica
				});
				if (rpcError) throw rpcError;

				sesionActual = {
					...sesion,
					perfil: { ...sesion.perfil, avatar_url: urlPublica }
				};
				aplicarAvatar(urlPublica);
				mostrarBotonQuitarFoto(urlPublica);
			} catch (error) {
				console.error('No se pudo actualizar la foto de perfil:', error);
				alert('No se pudo actualizar la foto de perfil: ' + error.message);
			} finally {
				inputFoto.value = '';
				actualizarControlesFoto(false);
			}
		});
	}

	if (botonQuitarFoto) {
		botonQuitarFoto.addEventListener('click', async () => {
			if (botonQuitarFoto.disabled) return;
			if (!window.confirm('¿Quieres quitar tu foto de perfil?')) return;

			actualizarControlesFoto(true);
			try {
				const sesion = sesionActual || await sesionLista;
				if (!sesion) return;

				const rutaArchivo = `${sesion.authUser.id}/avatar.jpg`;
				const { error: removeError } = await supabase.storage
					.from('avatares')
					.remove([rutaArchivo]);
				if (removeError) throw removeError;

				const { error: rpcError } = await supabase.rpc('actualizar_avatar', {
					p_url: null
				});
				if (rpcError) throw rpcError;

				sesionActual = {
					...sesion,
					perfil: { ...sesion.perfil, avatar_url: null }
				};
				aplicarAvatar(null);
				mostrarBotonQuitarFoto(null);
			} catch (error) {
				console.error('No se pudo quitar la foto de perfil:', error);
				alert('No se pudo quitar la foto de perfil: ' + error.message);
			} finally {
				actualizarControlesFoto(false);
			}
		});
	}

	formulario.addEventListener('submit', async (evento) => {
		evento.preventDefault();
		botonGuardar.disabled = true;

		try {
			const sesion = sesionActual || await sesionLista;
			if (!sesion) return;

			const nombre = campoNombre.value.trim();
			const apellido = campoApellido.value.trim();
			const apodo = campoApodo.value.trim();
			const email = campoCorreo.value.trim();
			const contrasena = campoContrasena.value;

			if (!nombre || !apellido || !apodo || !email) {
				alert('Completa nombre, apellido, apodo y correo electrónico.');
				return;
			}

			const cambios = {
				data: { nombre, apellido, apodo }
			};
			const cambioCorreo = email.toLowerCase() !== (sesion.authUser.email || '').toLowerCase();
			if (cambioCorreo) cambios.email = email;
			if (contrasena) cambios.password = contrasena;

			const { error } = await supabase.auth.updateUser(cambios);
			if (error) throw error;

			campoContrasena.value = '';
			sesionActual = await obtenerPerfilActual();
			if (!sesionActual
				|| sesionActual.perfil.nombre !== nombre
				|| sesionActual.perfil.apellido !== apellido
				|| sesionActual.perfil.apodo !== apodo) {
				throw new Error('El perfil de la base de datos no se sincronizó. Ejecuta supabase-tickets-auth.sql en el editor SQL de Supabase y vuelve a intentarlo.');
			}

			const nombreVisible = apodo || nombre;
			document.querySelectorAll('[data-usuario-nombre]').forEach((elemento) => {
				elemento.textContent = nombreVisible;
			});
			document.querySelectorAll('[data-usuario-inicial]').forEach((elemento) => {
				elemento.textContent = nombreVisible.charAt(0).toUpperCase() || 'U';
			});
			mostrarBotonQuitarFoto(sesionActual.perfil.avatar_url);
			alert(cambioCorreo
				? 'Perfil actualizado. Confirma el cambio de correo desde el mensaje que te enviamos.'
				: 'Perfil actualizado correctamente.');
		} catch (error) {
			console.error('No se pudo actualizar el perfil:', error);
			alert('No se pudo actualizar el perfil: ' + error.message);
		} finally {
			botonGuardar.disabled = false;
		}
	});
}
=======
import { supabase } from './supabase.js';
import { aplicarAvatar, obtenerPerfilActual } from './auth-profile.js';

const MAX_BYTES_IMAGEN = 8 * 1024 * 1024;
const TAMANO_AVATAR = 512;
const CALIDAD_JPEG = 0.85;

// Recorta la imagen a un cuadrado centrado y la reduce a 512x512 en JPEG.
async function procesarImagenAvatar(archivo) {
	const esTipoImagen = archivo.type
		? archivo.type.startsWith('image/')
		: /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(archivo.name || '');

	if (!esTipoImagen) {
		throw new Error('Selecciona un archivo de imagen válido (JPG, PNG o WebP).');
	}
	if (archivo.size > MAX_BYTES_IMAGEN) {
		throw new Error('La imagen supera el límite de 8 MB. Elige una foto más ligera.');
	}

	let bitmap;
	try {
		bitmap = await createImageBitmap(archivo);
	} catch {
		throw new Error(
			'No se pudo leer la imagen seleccionada. Algunos formatos (como fotos HEIC de iPhone) no son compatibles con el navegador; prueba con JPG, PNG o WebP.'
		);
	}

	try {
		const lado = Math.min(bitmap.width, bitmap.height);
		if (lado <= 0) {
			throw new Error('La imagen seleccionada no tiene dimensiones válidas.');
		}
		const origenX = Math.floor((bitmap.width - lado) / 2);
		const origenY = Math.floor((bitmap.height - lado) / 2);

		const canvas = document.createElement('canvas');
		canvas.width = TAMANO_AVATAR;
		canvas.height = TAMANO_AVATAR;
		const ctx = canvas.getContext('2d');
		if (!ctx) {
			throw new Error('Tu navegador no pudo procesar la imagen.');
		}

		// Fondo blanco para evitar fondos negros al convertir imágenes con transparencia a JPEG.
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(0, 0, TAMANO_AVATAR, TAMANO_AVATAR);
		ctx.drawImage(bitmap, origenX, origenY, lado, lado, 0, 0, TAMANO_AVATAR, TAMANO_AVATAR);

		const blob = await new Promise((resolve) => {
			canvas.toBlob(resolve, 'image/jpeg', CALIDAD_JPEG);
		});
		if (!blob) {
			throw new Error('No se pudo convertir la imagen a formato JPEG.');
		}
		return blob;
	} finally {
		bitmap.close();
	}
}

export function iniciarEdicionPerfil(root = document) {
	const formulario = root.querySelector('.form-registro');
	if (!formulario || formulario.dataset.inicializado === 'true') return;
	formulario.dataset.inicializado = 'true';

	const campoNombre = formulario.querySelector('[name="nombre"]');
	const campoApellido = formulario.querySelector('[name="apellidos"]');
	const campoApodo = formulario.querySelector('[name="apodo"]');
	const campoCorreo = formulario.querySelector('[name="correo"]');
	const campoContrasena = formulario.querySelector('[name="contrasena"]');
	const botonGuardar = formulario.querySelector('[type="submit"]');
	const botonesEditarFoto = [...root.querySelectorAll('[data-editar-foto]')];
	const botonQuitarFoto = root.querySelector('[data-quitar-foto]');
	const inputFoto = root.querySelector('[data-input-foto]');

	function actualizarControlesFoto(deshabilitado) {
		botonesEditarFoto.forEach((boton) => {
			boton.disabled = deshabilitado;
			boton.setAttribute('aria-busy', String(deshabilitado));
		});
		if (botonQuitarFoto) {
			botonQuitarFoto.disabled = deshabilitado;
			botonQuitarFoto.setAttribute('aria-busy', String(deshabilitado));
		}
	}

	function mostrarBotonQuitarFoto(avatarUrl) {
		if (botonQuitarFoto) {
			botonQuitarFoto.hidden = !avatarUrl;
		}
	}

	async function cargarDatos() {
		try {
			const sesion = await obtenerPerfilActual();
			if (!sesion) {
				window.location.replace('./index.html');
				return null;
			}

			campoNombre.value = sesion.perfil.nombre || '';
			campoApellido.value = sesion.perfil.apellido || '';
			campoApodo.value = sesion.perfil.apodo || '';
			campoCorreo.value = sesion.authUser.email || sesion.perfil.email || '';
			const nombreVisible = sesion.perfil.apodo?.trim()
				|| sesion.perfil.nombre?.trim()
				|| sesion.authUser.email
				|| 'Usuario';
			document.querySelectorAll('[data-usuario-nombre]').forEach((elemento) => {
				elemento.textContent = nombreVisible;
			});
			document.querySelectorAll('[data-usuario-inicial]').forEach((elemento) => {
				elemento.textContent = nombreVisible.charAt(0).toUpperCase() || 'U';
			});
			mostrarBotonQuitarFoto(sesion.perfil.avatar_url);
			return sesion;
		} catch (error) {
			console.error('No se pudo cargar el perfil para editarlo:', error);
			alert('No se pudo cargar el perfil: ' + error.message);
			return null;
		}
	}

	let sesionActual;
	const sesionLista = cargarDatos().then((sesion) => {
		sesionActual = sesion;
		return sesion;
	});

	if (inputFoto && botonesEditarFoto.length > 0) {
		botonesEditarFoto.forEach((boton) => {
			boton.addEventListener('click', () => {
				if (boton.disabled) return;
				inputFoto.click();
			});
		});

		inputFoto.addEventListener('change', async () => {
			const archivo = inputFoto.files?.[0];
			if (!archivo) return;

			actualizarControlesFoto(true);
			try {
				const sesion = sesionActual || await sesionLista;
				if (!sesion) return;

				const blob = await procesarImagenAvatar(archivo);
				const rutaArchivo = `${sesion.authUser.id}/avatar.jpg`;

				const { error: uploadError } = await supabase.storage
					.from('avatares')
					.upload(rutaArchivo, blob, {
						upsert: true,
						contentType: 'image/jpeg'
					});
				if (uploadError) throw uploadError;

				const { data: urlData } = supabase.storage
					.from('avatares')
					.getPublicUrl(rutaArchivo);
				if (!urlData?.publicUrl) {
					throw new Error('No se pudo obtener la URL pública de la foto.');
				}

				const urlPublica = `${urlData.publicUrl}?v=${Date.now()}`;
				const { error: rpcError } = await supabase.rpc('actualizar_avatar', {
					p_url: urlPublica
				});
				if (rpcError) throw rpcError;

				sesionActual = {
					...sesion,
					perfil: { ...sesion.perfil, avatar_url: urlPublica }
				};
				aplicarAvatar(urlPublica);
				mostrarBotonQuitarFoto(urlPublica);
			} catch (error) {
				console.error('No se pudo actualizar la foto de perfil:', error);
				alert('No se pudo actualizar la foto de perfil: ' + error.message);
			} finally {
				inputFoto.value = '';
				actualizarControlesFoto(false);
			}
		});
	}

	if (botonQuitarFoto) {
		botonQuitarFoto.addEventListener('click', async () => {
			if (botonQuitarFoto.disabled) return;
			if (!window.confirm('¿Quieres quitar tu foto de perfil?')) return;

			actualizarControlesFoto(true);
			try {
				const sesion = sesionActual || await sesionLista;
				if (!sesion) return;

				const rutaArchivo = `${sesion.authUser.id}/avatar.jpg`;
				const { error: removeError } = await supabase.storage
					.from('avatares')
					.remove([rutaArchivo]);
				if (removeError) throw removeError;

				const { error: rpcError } = await supabase.rpc('actualizar_avatar', {
					p_url: null
				});
				if (rpcError) throw rpcError;

				sesionActual = {
					...sesion,
					perfil: { ...sesion.perfil, avatar_url: null }
				};
				aplicarAvatar(null);
				mostrarBotonQuitarFoto(null);
			} catch (error) {
				console.error('No se pudo quitar la foto de perfil:', error);
				alert('No se pudo quitar la foto de perfil: ' + error.message);
			} finally {
				actualizarControlesFoto(false);
			}
		});
	}

	formulario.addEventListener('submit', async (evento) => {
		evento.preventDefault();
		botonGuardar.disabled = true;

		try {
			const sesion = sesionActual || await sesionLista;
			if (!sesion) return;

			const nombre = campoNombre.value.trim();
			const apellido = campoApellido.value.trim();
			const apodo = campoApodo.value.trim();
			const email = campoCorreo.value.trim();
			const contrasena = campoContrasena.value;

			if (!nombre || !apellido || !apodo || !email) {
				alert('Completa nombre, apellido, apodo y correo electrónico.');
				return;
			}

			const cambios = {
				data: { nombre, apellido, apodo }
			};
			const cambioCorreo = email.toLowerCase() !== (sesion.authUser.email || '').toLowerCase();
			if (cambioCorreo) cambios.email = email;
			if (contrasena) cambios.password = contrasena;

			const { error } = await supabase.auth.updateUser(cambios);
			if (error) throw error;

			campoContrasena.value = '';
			sesionActual = await obtenerPerfilActual();
			if (!sesionActual
				|| sesionActual.perfil.nombre !== nombre
				|| sesionActual.perfil.apellido !== apellido
				|| sesionActual.perfil.apodo !== apodo) {
				throw new Error('El perfil de la base de datos no se sincronizó. Ejecuta supabase-tickets-auth.sql en el editor SQL de Supabase y vuelve a intentarlo.');
			}

			const nombreVisible = apodo || nombre;
			document.querySelectorAll('[data-usuario-nombre]').forEach((elemento) => {
				elemento.textContent = nombreVisible;
			});
			document.querySelectorAll('[data-usuario-inicial]').forEach((elemento) => {
				elemento.textContent = nombreVisible.charAt(0).toUpperCase() || 'U';
			});
			mostrarBotonQuitarFoto(sesionActual.perfil.avatar_url);
			alert(cambioCorreo
				? 'Perfil actualizado. Confirma el cambio de correo desde el mensaje que te enviamos.'
				: 'Perfil actualizado correctamente.');
		} catch (error) {
			console.error('No se pudo actualizar el perfil:', error);
			alert('No se pudo actualizar el perfil: ' + error.message);
		} finally {
			botonGuardar.disabled = false;
		}
	});
}
>>>>>>> adfa7dc76d79bc187689a8c9642c6ad84aa0e8fa
