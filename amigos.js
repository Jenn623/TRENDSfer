import { supabase } from './supabase.js';
import { obtenerPerfilActual } from './auth-profile.js';

const listaAmigos = document.querySelector('.list-friends');
const listaSolicitudes = document.querySelector('.list-solicitud');
const entradaBusqueda = document.getElementById('barra-busqueda');
let amigos = [];
let solicitudes = [];
let usuarios = [];
let relaciones = [];
let idUsuarioActual;
let temporizadorActualizacion;

function programarActualizacionAmigos() {
	clearTimeout(temporizadorActualizacion);
	temporizadorActualizacion = setTimeout(() => {
		cargarAmigosYSolicitudes(idUsuarioActual)
			.catch((error) => console.error('No se pudieron actualizar amigos y solicitudes:', error));
	}, 150);
}

	function crearAvatar(nombre, avatarUrl) {
		const avatar = document.createElement('div');
		const inicial = document.createElement('p');

		avatar.className = 'avatar';
		inicial.className = 'profile-info';
		inicial.textContent = nombre.trim().charAt(0).toUpperCase() || 'U';

		if (avatarUrl) {
			const imagen = document.createElement('img');
			imagen.className = 'avatar-img';
			imagen.src = avatarUrl;
			imagen.alt = `Foto de perfil de ${nombre}`;
			imagen.decoding = 'async';
			imagen.loading = 'lazy';
			imagen.addEventListener('error', () => {
				imagen.remove();
				inicial.hidden = false;
			});
			inicial.hidden = true;
			avatar.append(imagen);
		}

		avatar.append(inicial);
		return avatar;
	}

	function renderizarAmigos() {
		const busqueda = entradaBusqueda.value.trim().toLocaleLowerCase();
		const amigosFiltrados = amigos.filter((amigo) => amigo.busqueda.includes(busqueda));

		listaAmigos.replaceChildren();
		listaAmigos.classList.toggle('estado-vacio', amigosFiltrados.length === 0);
		if (amigosFiltrados.length === 0) {
			listaAmigos.textContent = busqueda ? 'No se encontraron amigos.' : 'Aún no tienes amigos.';
			return;
		}

		amigosFiltrados.forEach((amigo) => {
			const elemento = document.createElement('div');
			const informacion = document.createElement('div');
			const nombre = document.createElement('p');
			const acciones = document.createElement('div');
			const eliminar = document.createElement('button');

			elemento.className = 'avatar-container';
			informacion.className = 'friend-info';
			nombre.textContent = amigo.nombre;
			acciones.className = 'friend-actions';
			eliminar.className = 'btn-opciones btn-eliminar-amigo';
			eliminar.type = 'button';
			eliminar.textContent = 'Eliminar';
			eliminar.dataset.amigoId = amigo.id;
			eliminar.dataset.amigoNombre = amigo.nombre;
			eliminar.setAttribute('aria-label', `Eliminar a ${amigo.nombre} de tus amigos`);
			informacion.append(nombre);
			acciones.append(eliminar);
			elemento.append(crearAvatar(amigo.nombre, amigo.avatarUrl), informacion, acciones);
			listaAmigos.append(elemento);
		});
	}

	function renderizarSolicitudes() {
		const busqueda = entradaBusqueda.value.trim().toLocaleLowerCase();
		const solicitudesFiltradas = solicitudes.filter((solicitud) => solicitud.busqueda.includes(busqueda));
		const personasEncontradas = busqueda
			? usuarios.filter((usuario) => {
				if (usuario.id === idUsuarioActual) return false;
				const coincide = usuario.busqueda.includes(busqueda);
				const relacion = relaciones.find((item) => (
					item.id_solicitante === idUsuarioActual && item.id_receptor === usuario.id
					|| item.id_receptor === idUsuarioActual && item.id_solicitante === usuario.id
				));
				return coincide && relacion?.estado !== 'aceptado'
					&& !(relacion?.estado === 'pendiente' && relacion.id_receptor === idUsuarioActual);
			})
			: [];

		listaSolicitudes.replaceChildren();
		listaSolicitudes.classList.toggle(
			'estado-vacio',
			solicitudesFiltradas.length === 0 && personasEncontradas.length === 0
		);
		if (solicitudesFiltradas.length === 0 && personasEncontradas.length === 0) {
			listaSolicitudes.textContent = busqueda
				? 'No se encontraron personas ni solicitudes.'
				: 'No tienes solicitudes pendientes.';
			return;
		}

		if (solicitudesFiltradas.length > 0) {
			const titulo = document.createElement('h2');
			titulo.className = 'titulo-lista-solicitudes';
			titulo.textContent = 'Solicitudes recibidas';
			listaSolicitudes.append(titulo);
		}

		solicitudesFiltradas.forEach((solicitud) => {
			const elemento = document.createElement('div');
			const informacion = document.createElement('div');
			const nombre = document.createElement('div');
			const textoNombre = document.createElement('h3');
			const botones = document.createElement('div');
			const confirmar = document.createElement('button');
			const eliminar = document.createElement('button');

			elemento.className = 'solicitud';
			informacion.className = 'info';
			nombre.className = 'nombre';
			textoNombre.textContent = solicitud.nombre;
			nombre.append(textoNombre);
			botones.className = 'btn-solicitud';
			confirmar.className = 'btn-opciones btn-confirmar';
			confirmar.type = 'button';
			confirmar.textContent = 'Aceptar';
			confirmar.dataset.solicitudAccion = 'aceptado';
			eliminar.className = 'btn-opciones btn-eliminar';
			eliminar.type = 'button';
			eliminar.textContent = 'Rechazar';
			eliminar.dataset.solicitudAccion = 'denegado';
			[confirmar, eliminar].forEach((boton) => {
				boton.dataset.solicitudId = solicitud.id;
			});
			botones.append(confirmar, eliminar);
			informacion.append(nombre, botones);
			elemento.append(crearAvatar(solicitud.nombre, solicitud.avatarUrl), informacion);
			listaSolicitudes.append(elemento);
		});

		if (personasEncontradas.length > 0) {
			const titulo = document.createElement('h2');
			titulo.className = 'titulo-lista-solicitudes';
			titulo.textContent = 'Personas';
			listaSolicitudes.append(titulo);
		}

		personasEncontradas.forEach((usuario) => {
			const elemento = document.createElement('div');
			const informacion = document.createElement('div');
			const nombre = document.createElement('div');
			const textoNombre = document.createElement('h3');
			const botones = document.createElement('div');
			const enviar = document.createElement('button');
			const relacion = relaciones.find((item) => (
				item.id_solicitante === idUsuarioActual && item.id_receptor === usuario.id
				|| item.id_receptor === idUsuarioActual && item.id_solicitante === usuario.id
			));
			const solicitudEnviada = relacion?.estado === 'pendiente';

			elemento.className = 'solicitud';
			informacion.className = 'info';
			nombre.className = 'nombre';
			textoNombre.textContent = usuario.nombre;
			nombre.append(textoNombre);
			botones.className = 'btn-solicitud';
			enviar.className = 'btn-opciones btn-enviar';
			enviar.type = 'button';
			enviar.textContent = solicitudEnviada ? 'Solicitud enviada' : 'Enviar solicitud';
			enviar.disabled = solicitudEnviada;
			enviar.dataset.personaId = usuario.id;
			botones.append(enviar);
			informacion.append(nombre, botones);
			elemento.append(crearAvatar(usuario.nombre, usuario.avatarUrl), informacion);
			listaSolicitudes.append(elemento);
		});
	}

	async function cargarTodosLosUsuarios() {
		const usuariosCargados = [];
		const tamanoPagina = 500;

		for (let desde = 0; ; desde += tamanoPagina) {
			const { data, error } = await supabase
				.from('Usuarios')
				.select('id_usuarios, nombre, apellido, apodo, avatar_url')
				.order('id_usuarios', { ascending: true })
				.range(desde, desde + tamanoPagina - 1);

			if (error) throw error;
			usuariosCargados.push(...data);
			if (data.length < tamanoPagina) return usuariosCargados;
		}
	}

	async function cargarAmigosYSolicitudes(idUsuarioActual) {
		const [
			{ data: relacionesCargadas, error: relacionesError },
			usuariosCargados
		] = await Promise.all([
			supabase
				.from('Amigos')
				.select('id-amigo, id_solicitante, id_receptor, estado')
				.or(`id_solicitante.eq.${idUsuarioActual},id_receptor.eq.${idUsuarioActual}`),
			cargarTodosLosUsuarios()
		]);

		if (relacionesError) throw relacionesError;

		relaciones = relacionesCargadas;
		usuarios = usuariosCargados.map((usuario) => ({
			id: usuario.id_usuarios,
			nombre: usuario.apodo?.trim()
				|| [usuario.nombre, usuario.apellido].filter(Boolean).join(' ').trim()
				|| 'Usuario',
			busqueda: [usuario.apodo, usuario.nombre, usuario.apellido]
				.filter(Boolean).join(' ').toLocaleLowerCase(),
			avatarUrl: usuario.avatar_url || null
		}));
		const usuariosPorId = new Map(usuarios.map((usuario) => [
			usuario.id,
			{
				nombre: usuario.nombre,
				busqueda: usuario.busqueda,
				avatarUrl: usuario.avatarUrl
			}
		]));

		amigos = relaciones
			.filter((relacion) => relacion.estado === 'aceptado')
			.map((relacion) => {
				const idAmigo = relacion.id_solicitante === idUsuarioActual
					? relacion.id_receptor : relacion.id_solicitante;
				return {
					id: relacion['id-amigo'],
					...(usuariosPorId.get(idAmigo) || { nombre: 'Usuario', busqueda: 'usuario', avatarUrl: null })
				};
			});
		solicitudes = relaciones
			.filter((relacion) => relacion.estado === 'pendiente' && relacion.id_receptor === idUsuarioActual)
			.map((relacion) => ({
				id: relacion['id-amigo'],
				...(usuariosPorId.get(relacion.id_solicitante) || { nombre: 'Usuario', busqueda: 'usuario', avatarUrl: null })
			}));

		renderizarAmigos();
		renderizarSolicitudes();
	}

	async function actualizarSolicitud(idUsuarioActual, idSolicitud, estado) {
		const { data, error } = await supabase
			.from('Amigos')
			.update({ estado })
			.eq('id-amigo', idSolicitud)
			.eq('id_receptor', idUsuarioActual)
			.eq('estado', 'pendiente')
			.select('id-amigo')
			.maybeSingle();

		if (error) throw error;
		if (!data) throw new Error('La solicitud ya no está pendiente o no tienes permiso para modificarla.');
		await cargarAmigosYSolicitudes(idUsuarioActual);
	}

	async function enviarSolicitud(idUsuarioActual, idUsuarioDestino) {
		const { error } = await supabase.rpc('enviar_solicitud_amigo', {
			p_id_receptor: idUsuarioDestino
		});
		if (error) throw error;

		await cargarAmigosYSolicitudes(idUsuarioActual);
	}

	async function iniciarPagina() {
		try {
			const sesion = await obtenerPerfilActual();
			if (!sesion) {
				window.location.replace('index.html');
				return;
			}

			const nombrePerfil = sesion.perfil.apodo || sesion.perfil.nombre || sesion.authUser.email || 'Usuario';
			const inicial = nombrePerfil.trim().charAt(0).toUpperCase() || 'U';
			document.querySelectorAll('[data-usuario-inicial]').forEach((elemento) => {
				elemento.textContent = inicial;
			});

			idUsuarioActual = sesion.perfil.id_usuarios;
			if (new URLSearchParams(window.location.search).get('seccion') === 'solicitudes') {
				document.getElementById('tab-solicitudes').checked = true;
			}
			await cargarAmigosYSolicitudes(idUsuarioActual);
			entradaBusqueda.addEventListener('input', () => {
				if (entradaBusqueda.value.trim()) {
					document.getElementById('tab-solicitudes').checked = true;
				}
				renderizarAmigos();
				renderizarSolicitudes();
			});

			listaSolicitudes.addEventListener('click', async (evento) => {
				const boton = evento.target.closest('button[data-solicitud-accion]');
				if (!boton) return;

				boton.disabled = true;
				try {
					await actualizarSolicitud(
						sesion.perfil.id_usuarios,
						boton.dataset.solicitudId,
						boton.dataset.solicitudAccion
					);
				} catch (error) {
					console.error('No se pudo actualizar la solicitud de amistad:', error);
					alert('No se pudo actualizar la solicitud. Inténtalo de nuevo.');
					boton.disabled = false;
				}
			});
			listaSolicitudes.addEventListener('click', async (evento) => {
				const boton = evento.target.closest('button[data-persona-id]');
				if (!boton || boton.disabled) return;

				boton.disabled = true;
				boton.textContent = 'Enviando...';
				try {
					await enviarSolicitud(idUsuarioActual, boton.dataset.personaId);
				} catch (error) {
					console.error('No se pudo enviar la solicitud de amistad:', error);
					alert('No se pudo enviar la solicitud. Inténtalo de nuevo más tarde.');
					boton.disabled = false;
					boton.textContent = 'Enviar solicitud';
				}
			});
			listaAmigos.addEventListener('click', async (evento) => {
				const boton = evento.target.closest('button[data-amigo-id]');
				if (!boton || boton.disabled) return;

				if (!window.confirm(`¿Eliminar a ${boton.dataset.amigoNombre} de tus amigos?`)) return;

				boton.disabled = true;
				boton.textContent = 'Eliminando...';
				try {
					const { error } = await supabase.rpc('eliminar_amigo_si_sin_deudas', {
						p_id_amigo: boton.dataset.amigoId
					});
					if (error) throw error;
				} catch (error) {
					console.error('No se pudo eliminar al amigo:', error);
					await cargarAmigosYSolicitudes(idUsuarioActual).catch((errorCarga) => {
						console.error('No se pudo actualizar la lista de amigos:', errorCarga);
					});
					if (boton.isConnected) {
						boton.disabled = false;
						boton.textContent = 'Eliminar';
					}
					const mensajeDeudaPendiente = /ticket con saldo pendiente/i.test(error.message || '');
					alert(mensajeDeudaPendiente
						? `No puedes eliminar a ${boton.dataset.amigoNombre} porque tienen una deuda pendiente. Liquídala primero e inténtalo de nuevo.`
						: `No se pudo eliminar a ${boton.dataset.amigoNombre}. Inténtalo de nuevo.`);
					return;
				}

				try {
					await cargarAmigosYSolicitudes(idUsuarioActual);
				} catch (error) {
					console.error('Se eliminó al amigo, pero no se pudo actualizar la lista:', error);
					alert('El amigo se eliminó, pero no se pudo actualizar la lista. Recarga la página para verla actualizada.');
				}
			});

			const canalAmigos = supabase
				.channel(`amigos-${idUsuarioActual}`)
				.on('postgres_changes', {
					event: '*',
					schema: 'public',
					table: 'Amigos'
				}, programarActualizacionAmigos)
				.on('postgres_changes', {
					event: '*',
					schema: 'public',
					table: 'Tickets'
				}, programarActualizacionAmigos)
				.on('postgres_changes', {
					event: '*',
					schema: 'public',
					table: 'Pagos'
				}, programarActualizacionAmigos)
				.subscribe((estado, error) => {
					if (estado === 'SUBSCRIBED') {
						programarActualizacionAmigos();
					} else if (estado === 'CHANNEL_ERROR' || estado === 'TIMED_OUT') {
						console.error('No se pudo mantener actualizada la lista de amigos:', error);
					}
				});
			window.addEventListener('beforeunload', () => {
				clearTimeout(temporizadorActualizacion);
				supabase.removeChannel(canalAmigos);
			}, { once: true });
		} catch (error) {
			console.error('No se pudieron cargar amigos y solicitudes:', error);
			alert('No se pudo cargar la información de Amigos. Inténtalo de nuevo más tarde.');
		}
	}

	document.getElementById('form-busqueda').addEventListener('submit', (evento) => evento.preventDefault());
	iniciarPagina();