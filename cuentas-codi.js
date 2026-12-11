<<<<<<< HEAD
import { supabase } from './supabase.js';
import { obtenerPerfilActual } from './auth-profile.js';

const formatoClabe = (clabe) => `${clabe.slice(0, 3)} ••••••••••••• ${clabe.slice(-2)}`;
const estadosPey = {
	SIN_REGISTRAR: 'Sin registrar en PEY',
	PENDING: 'Pendiente de registro CoDi',
	PROCESSING: 'Registro CoDi en proceso',
	ACTIVE: 'Activa para recibir pagos',
	ERROR: 'Error en el registro CoDi'
};

async function obtenerMensajeErrorFuncion(error) {
	const mensaje = error?.message || 'Error al comunicarse con el servicio.';
	const contexto = error?.context;
	if (!contexto) return mensaje;

	try {
		const texto = typeof contexto.clone === 'function'
			? await contexto.clone().text()
			: typeof contexto.text === 'function'
				? await contexto.text()
				: '';
		if (texto) {
			try {
				const cuerpo = JSON.parse(texto);
				return cuerpo?.error || cuerpo?.message || mensaje;
			} catch {
				return texto;
			}
		}
	} catch {
		if (typeof contexto.json === 'function') {
			try {
				const cuerpo = await contexto.json();
				return cuerpo?.error || cuerpo?.message || mensaje;
			} catch {
				return mensaje;
			}
		}
	}
	return mensaje;
}

export function iniciarCuentasCodi(root = document) {
	const formulario = root.querySelector('.Form-AgregarTarjeta');
	if (!formulario || formulario.dataset.inicializado === 'true') return;
	formulario.dataset.inicializado = 'true';

	const botonGuardar = formulario.querySelector('[type="submit"]');
	const lista = root.querySelector('[data-tarjetas-guardadas]');
	let usuarioId = null;

	async function sincronizarEstado(cuenta, { mostrarError = false } = {}) {
		if (!cuenta.pey_bank_account_id) return cuenta;
		try {
			const { data, error } = await supabase.functions.invoke('registrar-cuenta-codi', {
				body: { id_tarjeta: cuenta.id_tarjeta, accion: 'consultar' }
			});
			if (error) throw error;
			return { ...cuenta, pey_codi_status: data.codiStatus || cuenta.pey_codi_status };
		} catch (error) {
			console.error('No se pudo consultar el estado CoDi de la cuenta:', error);
			if (mostrarError) throw error;
			return cuenta;
		}
	}

	async function registrarEnPey(cuenta) {
		const { data, error } = await supabase.functions.invoke('registrar-cuenta-codi', {
			body: { id_tarjeta: cuenta.id_tarjeta }
		});
		if (error) throw error;
		return data;
	}

	async function cargarCuentas() {
		const { data, error } = await supabase
			.from('Cuentas_Bancarias')
			.select('id_tarjeta, clabe_interbancaria, banco, nombre_titular, alias, numero_celular, id_registro_codi, tipo_cuenta, pey_bank_account_id, pey_codi_status, es_predeterminada')
			.eq('id_usuarios', usuarioId)
			.order('creado_en', { ascending: false });
		if (error) throw error;

		lista.replaceChildren();
		if (!data.length) {
			const vacio = document.createElement('p');
			vacio.textContent = 'Aún no tienes cuentas CoDi guardadas.';
			lista.append(vacio);
			return;
		}

		const cuentas = await Promise.all(data.map(sincronizarEstado));
		cuentas.forEach((cuenta) => {
			const articulo = document.createElement('article');
			const titulo = document.createElement('h2');
			const detalle = document.createElement('p');
			const estado = document.createElement('p');
			const acciones = document.createElement('div');
			const eliminar = document.createElement('button');

			articulo.className = 'cuenta-codi-guardada';
			titulo.textContent = cuenta.alias?.trim() || cuenta.banco || 'Cuenta CoDi';
			const datos = [
				cuenta.banco,
				cuenta.nombre_titular,
				cuenta.clabe_interbancaria ? formatoClabe(cuenta.clabe_interbancaria) : null,
				cuenta.numero_celular,
				cuenta.id_registro_codi
			].filter(Boolean);
			detalle.textContent = datos.join(' · ');
			estado.className = 'estado-cuenta-codi';
			const estadoPey = estadosPey[cuenta.pey_codi_status] || 'Estado CoDi desconocido';
			estado.textContent = cuenta.es_predeterminada
				? `Predeterminada · ${estadoPey}`
				: estadoPey;
			acciones.className = 'acciones-cuenta-codi';

			if (!cuenta.pey_bank_account_id) {
				const registrar = document.createElement('button');
				registrar.type = 'button';
				registrar.textContent = 'Registrar en PEY';
				registrar.addEventListener('click', async () => {
					registrar.disabled = true;
					try {
						const resultado = await registrarEnPey(cuenta);
						alert(`Cuenta registrada en PEY: ${resultado.codiStatus || 'PENDING'}. La activación puede tardar hasta 5 días hábiles.`);
						await cargarCuentas();
					} catch (error) {
						console.error('No se pudo registrar la cuenta CoDi en PEY:', error);
						alert('No se pudo registrar la cuenta en PEY: ' + await obtenerMensajeErrorFuncion(error));
						registrar.disabled = false;
					}
				});
				acciones.append(registrar);
			}

			if (cuenta.pey_bank_account_id && cuenta.pey_codi_status !== 'ACTIVE') {
				const consultar = document.createElement('button');
				consultar.type = 'button';
				consultar.textContent = 'Consultar estado';
				consultar.addEventListener('click', async () => {
					consultar.disabled = true;
					try {
						const actualizada = await sincronizarEstado(cuenta, { mostrarError: true });
						alert(`Estado CoDi: ${estadosPey[actualizada.pey_codi_status] || 'desconocido'}.`);
						await cargarCuentas();
					} catch (error) {
						alert('No se pudo consultar el estado en PEY: ' + await obtenerMensajeErrorFuncion(error));
					} finally {
						consultar.disabled = false;
					}
				});
				acciones.append(consultar);
			}

			if (cuenta.pey_codi_status === 'ACTIVE' && !cuenta.es_predeterminada) {
				const predeterminada = document.createElement('button');
				predeterminada.type = 'button';
				predeterminada.textContent = 'Usar para recibir pagos';
				predeterminada.addEventListener('click', async () => {
					predeterminada.disabled = true;
					try {
						const { error: predeterminadaError } = await supabase.rpc(
							'establecer_cuenta_codi_predeterminada',
							{ p_id_tarjeta: cuenta.id_tarjeta }
						);
						if (predeterminadaError) throw predeterminadaError;
						await cargarCuentas();
					} catch (error) {
						console.error('No se pudo establecer la cuenta CoDi predeterminada:', error);
						alert('No se pudo establecer la cuenta predeterminada: ' + error.message);
						predeterminada.disabled = false;
					}
				});
				acciones.append(predeterminada);
			}

			eliminar.type = 'button';
			eliminar.textContent = 'Eliminar';
			eliminar.addEventListener('click', async () => {
				if (!window.confirm('¿Quieres eliminar esta cuenta CoDi?')) return;
				eliminar.disabled = true;
				try {
					const { error: borrarError } = await supabase
						.from('Cuentas_Bancarias')
						.delete()
						.eq('id_tarjeta', cuenta.id_tarjeta);
					if (borrarError) throw borrarError;
					await cargarCuentas();
				} catch (error) {
					console.error('No se pudo eliminar la cuenta CoDi:', error);
					alert('No se pudo eliminar la cuenta: ' + error.message);
					eliminar.disabled = false;
				}
			});
			acciones.append(eliminar);
			articulo.append(titulo, detalle, estado, acciones);
			lista.append(articulo);
		});
	}

	async function iniciar() {
		try {
			const sesion = await obtenerPerfilActual();
			if (!sesion) {
				window.location.replace('./index.html');
				return;
			}
			usuarioId = sesion.perfil.id_usuarios;

			const nombre = sesion.perfil.apodo?.trim()
				|| sesion.perfil.nombre?.trim()
				|| sesion.authUser.email
				|| 'Usuario';
			document.querySelectorAll('[data-usuario-nombre]').forEach((elemento) => {
				elemento.textContent = nombre;
			});
			document.querySelectorAll('[data-usuario-inicial]').forEach((elemento) => {
				elemento.textContent = nombre.charAt(0).toUpperCase() || 'U';
			});
			await cargarCuentas();
			return true;
		} catch (error) {
			console.error('No se pudieron cargar las cuentas CoDi:', error);
			alert('No se pudieron cargar las cuentas CoDi: ' + error.message);
			return false;
		}
	}

	const listo = iniciar();
	formulario.addEventListener('submit', async (evento) => {
		evento.preventDefault();
		botonGuardar.disabled = true;

		try {
			if (!await listo) return;
			const clabe = formulario.elements.clabeInterbancaria.value.trim();
			const banco = formulario.elements.banco.value.trim();
			const nombreTitular = formulario.elements.nombreTitular.value.trim();
			const celular = formulario.elements.numeroCelular.value.trim();
			const idRegistro = formulario.elements.idRegistroCodi.value.trim();
			const alias = formulario.elements.alias.value.trim();

			if (!/^\d{18}$/.test(clabe)) {
				throw new Error('La CLABE interbancaria debe contener exactamente 18 dígitos.');
			}
			if (!banco || !nombreTitular) {
				throw new Error('Completa el banco y el nombre del titular.');
			}
			if (celular && !/^\+?[0-9]{10,15}$/.test(celular)) {
				throw new Error('El celular debe tener entre 10 y 15 dígitos; puedes anteponer +.');
			}

			const { data: cuentaGuardada, error } = await supabase
				.from('Cuentas_Bancarias')
				.insert({
					id_usuarios: usuarioId,
					clabe_interbancaria: clabe,
					banco,
					nombre_titular: nombreTitular,
					alias: alias || null,
					numero_celular: celular || null,
					id_registro_codi: idRegistro || null
				})
				.select('id_tarjeta, clabe_interbancaria, nombre_titular, alias')
				.single();
			if (error) throw error;
			if (!cuentaGuardada) throw new Error('No se pudo recuperar la cuenta guardada.');

			formulario.reset();
			await cargarCuentas();
			try {
				const registro = await registrarEnPey(cuentaGuardada);
				alert(`Cuenta guardada. Registro CoDi en PEY: ${registro.codiStatus || 'PENDING'}. La activación puede tardar hasta 5 días hábiles.`);
				await cargarCuentas();
			} catch (error) {
				console.error('La cuenta se guardó, pero no se pudo registrar en PEY:', error);
				alert('La cuenta se guardó, pero PEY no pudo registrarla: ' + error.message);
			}
		} catch (error) {
			console.error('No se pudo guardar la cuenta CoDi:', error);
			alert('No se pudo guardar la cuenta CoDi: ' + error.message);
		} finally {
			botonGuardar.disabled = false;
		}
	});
}
=======
import { supabase } from './supabase.js';
import { obtenerPerfilActual } from './auth-profile.js';

const formatoClabe = (clabe) => `${clabe.slice(0, 3)} ••••••••••••• ${clabe.slice(-2)}`;
const estadosPey = {
	SIN_REGISTRAR: 'Sin registrar en PEY',
	PENDING: 'Pendiente de registro CoDi',
	PROCESSING: 'Registro CoDi en proceso',
	ACTIVE: 'Activa para recibir pagos',
	ERROR: 'Error en el registro CoDi'
};
const clasesEstadoPey = {
	SIN_REGISTRAR: 'estado-cuenta-codi--critico',
	PENDING: 'estado-cuenta-codi--pendiente',
	PROCESSING: 'estado-cuenta-codi--pendiente',
	ACTIVE: 'estado-cuenta-codi--activo',
	ERROR: 'estado-cuenta-codi--critico'
};

async function obtenerMensajeErrorFuncion(error) {
	const mensaje = error?.message || 'Error al comunicarse con el servicio.';
	const contexto = error?.context;
	if (!contexto) return mensaje;

	try {
		const texto = typeof contexto.clone === 'function'
			? await contexto.clone().text()
			: typeof contexto.text === 'function'
				? await contexto.text()
				: '';
		if (texto) {
			try {
				const cuerpo = JSON.parse(texto);
				return cuerpo?.error || cuerpo?.message || mensaje;
			} catch {
				return texto;
			}
		}
	} catch {
		if (typeof contexto.json === 'function') {
			try {
				const cuerpo = await contexto.json();
				return cuerpo?.error || cuerpo?.message || mensaje;
			} catch {
				return mensaje;
			}
		}
	}
	return mensaje;
}

export function iniciarCuentasCodi(root = document) {
	const formulario = root.querySelector('.Form-AgregarTarjeta');
	if (!formulario || formulario.dataset.inicializado === 'true') return;
	formulario.dataset.inicializado = 'true';

	const botonGuardar = formulario.querySelector('[type="submit"]');
	const lista = root.querySelector('[data-tarjetas-guardadas]');
	let usuarioId = null;

	async function sincronizarEstado(cuenta, { mostrarError = false } = {}) {
		if (!cuenta.pey_bank_account_id) return cuenta;
		try {
			const { data, error } = await supabase.functions.invoke('registrar-cuenta-codi', {
				body: { id_tarjeta: cuenta.id_tarjeta, accion: 'consultar' }
			});
			if (error) throw error;
			return { ...cuenta, pey_codi_status: data.codiStatus || cuenta.pey_codi_status };
		} catch (error) {
			console.error('No se pudo consultar el estado CoDi de la cuenta:', error);
			if (mostrarError) throw error;
			return cuenta;
		}
	}

	async function registrarEnPey(cuenta) {
		const { data, error } = await supabase.functions.invoke('registrar-cuenta-codi', {
			body: { id_tarjeta: cuenta.id_tarjeta }
		});
		if (error) throw error;
		return data;
	}

	async function cargarCuentas() {
		const { data, error } = await supabase
			.from('Cuentas_Bancarias')
			.select('id_tarjeta, clabe_interbancaria, banco, nombre_titular, alias, numero_celular, id_registro_codi, tipo_cuenta, pey_bank_account_id, pey_codi_status, es_predeterminada')
			.eq('id_usuarios', usuarioId)
			.order('creado_en', { ascending: false });
		if (error) throw error;

		lista.replaceChildren();
		if (!data.length) {
			const vacio = document.createElement('p');
			vacio.textContent = 'Aún no tienes cuentas CoDi guardadas.';
			lista.append(vacio);
			return;
		}

		const cuentas = await Promise.all(data.map(sincronizarEstado));
		cuentas.forEach((cuenta) => {
			const articulo = document.createElement('article');
			const titulo = document.createElement('h2');
			const detalle = document.createElement('p');
			const estado = document.createElement('p');
			const acciones = document.createElement('div');
			const eliminar = document.createElement('button');

			articulo.className = 'cuenta-codi-guardada';
			titulo.textContent = cuenta.alias?.trim() || cuenta.banco || 'Cuenta CoDi';
			const datos = [
				cuenta.banco,
				cuenta.nombre_titular,
				cuenta.clabe_interbancaria ? formatoClabe(cuenta.clabe_interbancaria) : null,
				cuenta.numero_celular,
				cuenta.id_registro_codi
			].filter(Boolean);
			detalle.textContent = datos.join(' · ');
			estado.className = 'estado-cuenta-codi';
			const claseEstado = clasesEstadoPey[cuenta.pey_codi_status];
			if (claseEstado) estado.classList.add(claseEstado);
			const estadoPey = estadosPey[cuenta.pey_codi_status] || 'Estado CoDi desconocido';
			estado.textContent = cuenta.es_predeterminada
				? `Predeterminada · ${estadoPey}`
				: estadoPey;
			acciones.className = 'acciones-cuenta-codi';

			if (!cuenta.pey_bank_account_id) {
				const registrar = document.createElement('button');
				registrar.type = 'button';
				registrar.textContent = 'Registrar en PEY';
				registrar.addEventListener('click', async () => {
					registrar.disabled = true;
					try {
						const resultado = await registrarEnPey(cuenta);
						alert(`Cuenta registrada en PEY: ${resultado.codiStatus || 'PENDING'}. La activación puede tardar hasta 5 días hábiles.`);
						await cargarCuentas();
					} catch (error) {
						console.error('No se pudo registrar la cuenta CoDi en PEY:', error);
						alert('No se pudo registrar la cuenta en PEY: ' + await obtenerMensajeErrorFuncion(error));
						registrar.disabled = false;
					}
				});
				acciones.append(registrar);
			}

			if (cuenta.pey_bank_account_id && cuenta.pey_codi_status !== 'ACTIVE') {
				const consultar = document.createElement('button');
				consultar.type = 'button';
				consultar.textContent = 'Consultar estado';
				consultar.addEventListener('click', async () => {
					consultar.disabled = true;
					try {
						const actualizada = await sincronizarEstado(cuenta, { mostrarError: true });
						alert(`Estado CoDi: ${estadosPey[actualizada.pey_codi_status] || 'desconocido'}.`);
						await cargarCuentas();
					} catch (error) {
						alert('No se pudo consultar el estado en PEY: ' + await obtenerMensajeErrorFuncion(error));
					} finally {
						consultar.disabled = false;
					}
				});
				acciones.append(consultar);
			}

			if (cuenta.pey_codi_status === 'ACTIVE' && !cuenta.es_predeterminada) {
				const predeterminada = document.createElement('button');
				predeterminada.type = 'button';
				predeterminada.textContent = 'Usar para recibir pagos';
				predeterminada.addEventListener('click', async () => {
					predeterminada.disabled = true;
					try {
						const { error: predeterminadaError } = await supabase.rpc(
							'establecer_cuenta_codi_predeterminada',
							{ p_id_tarjeta: cuenta.id_tarjeta }
						);
						if (predeterminadaError) throw predeterminadaError;
						await cargarCuentas();
					} catch (error) {
						console.error('No se pudo establecer la cuenta CoDi predeterminada:', error);
						alert('No se pudo establecer la cuenta predeterminada: ' + error.message);
						predeterminada.disabled = false;
					}
				});
				acciones.append(predeterminada);
			}

			eliminar.type = 'button';
			eliminar.textContent = 'Eliminar';
			eliminar.addEventListener('click', async () => {
				if (!window.confirm('¿Quieres eliminar esta cuenta CoDi?')) return;
				eliminar.disabled = true;
				try {
					const { error: borrarError } = await supabase
						.from('Cuentas_Bancarias')
						.delete()
						.eq('id_tarjeta', cuenta.id_tarjeta);
					if (borrarError) throw borrarError;
					await cargarCuentas();
				} catch (error) {
					console.error('No se pudo eliminar la cuenta CoDi:', error);
					alert('No se pudo eliminar la cuenta: ' + error.message);
					eliminar.disabled = false;
				}
			});
			acciones.append(eliminar);
			articulo.append(titulo, detalle, estado, acciones);
			lista.append(articulo);
		});
	}

	async function iniciar() {
		try {
			const sesion = await obtenerPerfilActual();
			if (!sesion) {
				window.location.replace('./index.html');
				return;
			}
			usuarioId = sesion.perfil.id_usuarios;

			const nombre = sesion.perfil.apodo?.trim()
				|| sesion.perfil.nombre?.trim()
				|| sesion.authUser.email
				|| 'Usuario';
			document.querySelectorAll('[data-usuario-nombre]').forEach((elemento) => {
				elemento.textContent = nombre;
			});
			document.querySelectorAll('[data-usuario-inicial]').forEach((elemento) => {
				elemento.textContent = nombre.charAt(0).toUpperCase() || 'U';
			});
			await cargarCuentas();
			return true;
		} catch (error) {
			console.error('No se pudieron cargar las cuentas CoDi:', error);
			alert('No se pudieron cargar las cuentas CoDi: ' + error.message);
			return false;
		}
	}

	const listo = iniciar();
	formulario.addEventListener('submit', async (evento) => {
		evento.preventDefault();
		botonGuardar.disabled = true;

		try {
			if (!await listo) return;
			const clabe = formulario.elements.clabeInterbancaria.value.trim();
			const banco = formulario.elements.banco.value.trim();
			const nombreTitular = formulario.elements.nombreTitular.value.trim();
			const celular = formulario.elements.numeroCelular.value.trim();
			const idRegistro = formulario.elements.idRegistroCodi.value.trim();
			const alias = formulario.elements.alias.value.trim();

			if (!/^\d{18}$/.test(clabe)) {
				throw new Error('La CLABE interbancaria debe contener exactamente 18 dígitos.');
			}
			if (!banco || !nombreTitular) {
				throw new Error('Completa el banco y el nombre del titular.');
			}
			if (celular && !/^\+?[0-9]{10,15}$/.test(celular)) {
				throw new Error('El celular debe tener entre 10 y 15 dígitos; puedes anteponer +.');
			}

			const { data: cuentaGuardada, error } = await supabase
				.from('Cuentas_Bancarias')
				.insert({
					id_usuarios: usuarioId,
					clabe_interbancaria: clabe,
					banco,
					nombre_titular: nombreTitular,
					alias: alias || null,
					numero_celular: celular || null,
					id_registro_codi: idRegistro || null
				})
				.select('id_tarjeta, clabe_interbancaria, nombre_titular, alias')
				.single();
			if (error) throw error;
			if (!cuentaGuardada) throw new Error('No se pudo recuperar la cuenta guardada.');

			formulario.reset();
			await cargarCuentas();
			try {
				const registro = await registrarEnPey(cuentaGuardada);
				alert(`Cuenta guardada. Registro CoDi en PEY: ${registro.codiStatus || 'PENDING'}. La activación puede tardar hasta 5 días hábiles.`);
				await cargarCuentas();
			} catch (error) {
				console.error('La cuenta se guardó, pero no se pudo registrar en PEY:', error);
				alert('La cuenta se guardó, pero PEY no pudo registrarla: ' + error.message);
			}
		} catch (error) {
			console.error('No se pudo guardar la cuenta CoDi:', error);
			alert('No se pudo guardar la cuenta CoDi: ' + error.message);
		} finally {
			botonGuardar.disabled = false;
		}
	});
}
>>>>>>> adfa7dc76d79bc187689a8c9642c6ad84aa0e8fa
