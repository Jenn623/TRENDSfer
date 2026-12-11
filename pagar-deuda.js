import { supabase } from './supabase.js';
import { obtenerPerfilActual } from './auth-profile.js';

const totalElemento = document.querySelector('[data-pago-total]');
const abonadoElemento = document.querySelector('[data-pago-abonado]');
const saldoElemento = document.querySelector('[data-pago-monto]');
const conceptoElemento = document.querySelector('[data-pago-concepto]');
const avisoPagoElemento = document.querySelector('[data-aviso-pago]');
const inputMonto = document.querySelector('[data-input-monto]');
const botonPagarTodo = document.querySelector('[data-pagar-todo]');
const botonAbonar = document.querySelector('[data-abonar]');
const estadoCobroElemento = document.querySelector('[data-estado-cobro]');
const contenedorQr = document.querySelector('[data-contenedor-qr]');
const canvasQr = document.querySelector('[data-qr-canvas]');
const montoQrElemento = document.querySelector('[data-qr-monto]');
const expiracionQrElemento = document.querySelector('[data-qr-expiracion]');
const botonRegenerarQr = document.querySelector('[data-regenerar-qr]');
const historialContenedor = document.querySelector('[data-historial-abonos]');

const formatoMoneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const formatoFechaHora = new Intl.DateTimeFormat('es-MX', {
	dateStyle: 'short',
	timeStyle: 'short'
});

let idTicketActual = null;
let usuarioActualId = null;
let saldoDisponible = 0;
let abonadoPrevio = null;
let cantidadPagosPrevia = null;
let ultimoMontoSolicitado = null;
let expiraEnTimestamp = null;
let intervaloCuentaRegresiva = null;
let intervaloSondeo = null;
let redirigiendo = false;
let generandoQr = false;

function redondearCentavos(valor) {
	return Math.round((Number(valor) || 0) * 100) / 100;
}

function mostrarErrorCobro(mensaje) {
	if (!mensaje) {
		estadoCobroElemento.hidden = true;
		estadoCobroElemento.textContent = '';
		return;
	}
	estadoCobroElemento.textContent = mensaje;
	estadoCobroElemento.hidden = false;
}

function actualizarBotonesAccion(habilitado) {
	const activo = Boolean(habilitado) && !generandoQr && !redirigiendo && saldoDisponible >= 0.01;
	inputMonto.disabled = !activo;
	botonPagarTodo.disabled = !activo;
	botonAbonar.disabled = !activo;
}

function detenerCuentaRegresiva() {
	if (intervaloCuentaRegresiva) {
		clearInterval(intervaloCuentaRegresiva);
		intervaloCuentaRegresiva = null;
	}
}

function formatearSegundos(segundosTotales) {
	const minutos = Math.floor(segundosTotales / 60);
	const segundos = segundosTotales % 60;
	return `${String(minutos).padStart(2, '0')}:${String(segundos).padStart(2, '0')}`;
}

function iniciarCuentaRegresiva(expiraEnIso) {
	detenerCuentaRegresiva();
	expiraEnTimestamp = Date.parse(expiraEnIso);
	botonRegenerarQr.hidden = true;

	const actualizarReloj = () => {
		if (!Number.isFinite(expiraEnTimestamp)) {
			expiracionQrElemento.textContent = '';
			return;
		}
		const restantes = Math.max(0, Math.ceil((expiraEnTimestamp - Date.now()) / 1000));
		if (restantes <= 0) {
			detenerCuentaRegresiva();
			expiracionQrElemento.textContent = 'El código QR ha expirado.';
			botonRegenerarQr.hidden = false;
			return;
		}
		expiracionQrElemento.textContent = `Expira en ${formatearSegundos(restantes)}`;
	};

	actualizarReloj();
	intervaloCuentaRegresiva = setInterval(actualizarReloj, 1000);
}

function renderizarHistorialAbonos(pagos) {
	historialContenedor.replaceChildren();

	if (!pagos || pagos.length === 0) {
		const vacio = document.createElement('p');
		vacio.className = 'abonos-vacio';
		vacio.textContent = 'Aún no hay abonos registrados para esta deuda.';
		historialContenedor.append(vacio);
		return;
	}

	pagos.forEach((pago) => {
		const fila = document.createElement('div');
		const fechaTexto = document.createElement('span');
		const montoTexto = document.createElement('strong');

		fila.className = 'abono-item';
		const fecha = pago.fecha_pago ? new Date(pago.fecha_pago) : null;
		fechaTexto.className = 'abono-fecha';
		fechaTexto.textContent = fecha && !Number.isNaN(fecha.getTime())
			? formatoFechaHora.format(fecha)
			: 'Pago confirmado';
		montoTexto.className = 'abono-monto';
		montoTexto.textContent = formatoMoneda.format(Number(pago.monto) || 0);

		fila.append(fechaTexto, montoTexto);
		historialContenedor.append(fila);
	});
}

async function consultarEstadoYSaldo({ esInicial = false } = {}) {
	if (!idTicketActual || !usuarioActualId || redirigiendo) return;

	const [
		{ data: ticket, error: ticketError },
		{ data: saldoFila, error: saldoError },
		{ data: pagos, error: pagosError }
	] = await Promise.all([
		supabase
			.from('Tickets')
			.select('id_ticket, id_deudor, monto, concepto, estado')
			.eq('id_ticket', idTicketActual)
			.eq('id_deudor', usuarioActualId)
			.maybeSingle(),
		supabase
			.from('Saldos_Tickets')
			.select('id_ticket, monto, abonado, saldo')
			.eq('id_ticket', idTicketActual)
			.maybeSingle(),
		supabase
			.from('Pagos')
			.select('id_pago, monto, fecha_pago, estado')
			.eq('id_ticket', idTicketActual)
			.order('fecha_pago', { ascending: false })
	]);

	if (ticketError) throw ticketError;
	if (saldoError) throw saldoError;
	if (pagosError) throw pagosError;

	if (!ticket) {
		throw new Error('La deuda no existe o no está asociada a tu cuenta.');
	}

	if (esInicial && ticket.estado !== 'Aceptada' && ticket.estado !== 'Pagada') {
		throw new Error('Esta deuda todavía no ha sido aceptada.');
	}

	const montoTotal = redondearCentavos(saldoFila?.monto ?? ticket.monto ?? 0);
	const abonadoActual = redondearCentavos(
		saldoFila?.abonado ?? (pagos || []).reduce((acc, p) => acc + Number(p.monto || 0), 0)
	);
	const saldoActual = redondearCentavos(
		saldoFila?.saldo ?? Math.max(montoTotal - abonadoActual, 0)
	);
	const cantidadPagosActual = (pagos || []).length;

	totalElemento.textContent = formatoMoneda.format(montoTotal);
	abonadoElemento.textContent = formatoMoneda.format(abonadoActual);
	saldoElemento.textContent = formatoMoneda.format(saldoActual);
	conceptoElemento.textContent = `Concepto: ${ticket.concepto?.trim() || 'Sin concepto'}`;

	renderizarHistorialAbonos(pagos || []);

	const huboNuevoPago = (
		abonadoPrevio !== null && abonadoActual > abonadoPrevio + 0.005
	) || (
		cantidadPagosPrevia !== null && cantidadPagosActual > cantidadPagosPrevia
	);

	const saldoCambio = saldoDisponible !== saldoActual;
	saldoDisponible = saldoActual;
	abonadoPrevio = abonadoActual;
	cantidadPagosPrevia = cantidadPagosActual;

	inputMonto.max = saldoActual > 0 ? saldoActual.toFixed(2) : '0.00';

	if (esInicial || ( huboNuevoPago && saldoActual >= 0.01 )) {
		inputMonto.value = saldoActual > 0 ? saldoActual.toFixed(2) : '';
	} else if (saldoCambio && Number(inputMonto.value) > saldoActual) {
		inputMonto.value = saldoActual > 0 ? saldoActual.toFixed(2) : '';
	}

	if (huboNuevoPago || ticket.estado === 'Pagada' || saldoActual < 0.005) {
		avisoPagoElemento.textContent = 'Pago recibido';
		avisoPagoElemento.hidden = false;
		detenerCuentaRegresiva();
		contenedorQr.hidden = true;
	}

	if (ticket.estado === 'Pagada' || saldoActual < 0.005) {
		redirigiendo = true;
		actualizarBotonesAccion(false);
		if (intervaloSondeo) {
			clearInterval(intervaloSondeo);
			intervaloSondeo = null;
		}
		setTimeout(() => {
			window.location.replace('./principal.html');
		}, 1200);
		return;
	}

	actualizarBotonesAccion(true);
}

<<<<<<< HEAD
async function solicitarQrCodi(montoSolicitado) {
=======
async function solicitarQrCodi(montoSolicitado, regenerar = false) {
>>>>>>> adfa7dc76d79bc187689a8c9642c6ad84aa0e8fa
	if (!idTicketActual || generandoQr || redirigiendo) return;

	const montoRedondeado = redondearCentavos(montoSolicitado);
	if (!Number.isFinite(montoRedondeado) || montoRedondeado < 0.01) {
		mostrarErrorCobro('Ingresa un monto válido de al menos $0.01.');
		return;
	}
	if (montoRedondeado > saldoDisponible + 0.005) {
		mostrarErrorCobro(`El monto no puede superar el saldo pendiente (${formatoMoneda.format(saldoDisponible)}).`);
		return;
	}

	const montoFinal = Math.min(montoRedondeado, saldoDisponible);
	ultimoMontoSolicitado = montoFinal;
	inputMonto.value = montoFinal.toFixed(2);
	mostrarErrorCobro('');
	avisoPagoElemento.hidden = true;

	generandoQr = true;
	actualizarBotonesAccion(false);
	botonRegenerarQr.disabled = true;

	try {
		const { data, error } = await supabase.functions.invoke('crear-cobro-codi', {
			body: {
				id_ticket: idTicketActual,
<<<<<<< HEAD
				monto: montoFinal
=======
				monto: montoFinal,
				regenerar
>>>>>>> adfa7dc76d79bc187689a8c9642c6ad84aa0e8fa
			}
		});

		if (error) {
			let detalleError = error.message || 'No se pudo generar el código QR.';
			if (error.context && typeof error.context.json === 'function') {
				try {
					const cuerpoError = await error.context.json();
					if (cuerpoError?.error) detalleError = cuerpoError.error;
				} catch {
					// Se conserva el mensaje original
				}
			}
			throw new Error(detalleError);
		}

		if (!data?.qrString) {
			throw new Error(data?.error || 'El servidor no devolvió el código QR de CoDi.');
		}

		const moduloQr = await import('https://cdn.jsdelivr.net/npm/qrcode@1.5.4/+esm');
		const generadorQr = moduloQr.default || moduloQr;
		await generadorQr.toCanvas(canvasQr, data.qrString, {
			width: 240,
			margin: 2,
			color: { dark: '#111111', light: '#ffffff' }
		});

		montoQrElemento.textContent = `QR por ${formatoMoneda.format(Number(data.monto ?? montoFinal))}`;
		contenedorQr.hidden = false;
		iniciarCuentaRegresiva(data.expiraEn);
	} catch (error) {
		console.error('Error generando cobro CoDi:', error);
		mostrarErrorCobro(error.message || 'No se pudo generar el código QR de CoDi.');
	} finally {
		generandoQr = false;
		botonRegenerarQr.disabled = false;
		actualizarBotonesAccion(true);
	}
}

botonPagarTodo.addEventListener('click', () => {
	if (saldoDisponible < 0.01) return;
	inputMonto.value = saldoDisponible.toFixed(2);
	solicitarQrCodi(saldoDisponible);
});

botonAbonar.addEventListener('click', () => {
	const monto = Number(inputMonto.value);
	solicitarQrCodi(monto);
});

botonRegenerarQr.addEventListener('click', () => {
	const montoReintento = ultimoMontoSolicitado && ultimoMontoSolicitado <= saldoDisponible
		? ultimoMontoSolicitado
		: Number(inputMonto.value) || saldoDisponible;
<<<<<<< HEAD
	solicitarQrCodi(montoReintento);
=======
	solicitarQrCodi(montoReintento, true);
>>>>>>> adfa7dc76d79bc187689a8c9642c6ad84aa0e8fa
});

async function iniciarPaginaPago() {
	try {
		const idTicket = new URLSearchParams(window.location.search).get('id');
		if (!idTicket) throw new Error('Falta el identificador de la deuda.');
		idTicketActual = idTicket;

		const sesion = await obtenerPerfilActual();
		if (!sesion) {
			window.location.replace('./index.html');
			return;
		}

		usuarioActualId = sesion.perfil.id_usuarios;
		const nombre = sesion.perfil.apodo?.trim() || sesion.perfil.nombre?.trim() || 'Usuario';
		document.querySelectorAll('[data-usuario-inicial]').forEach((elemento) => {
			elemento.textContent = nombre.charAt(0).toUpperCase() || 'U';
		});

		await consultarEstadoYSaldo({ esInicial: true });

		// Consultar el saldo y el estado cada 3 segundos
		intervaloSondeo = setInterval(() => {
			consultarEstadoYSaldo({ esInicial: false }).catch((error) => {
				console.error('Error al consultar actualización del pago:', error);
			});
		}, 3000);

		window.addEventListener('beforeunload', () => {
			detenerCuentaRegresiva();
			if (intervaloSondeo) clearInterval(intervaloSondeo);
		}, { once: true });
	} catch (error) {
		console.error('No se pudo cargar la página de pago:', error);
		conceptoElemento.textContent = error.message || 'No se pudo cargar la deuda.';
		mostrarErrorCobro(error.message || 'No se pudo cargar la deuda.');
		actualizarBotonesAccion(false);
	}
}

iniciarPaginaPago();
