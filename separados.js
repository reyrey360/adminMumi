// ==========================================
// MÓDULO DE SEPARADOS Y ÓRDENES DE PEDIDO
// Soporta prendas de inventario y confección personalizada desde cero
// ==========================================

let sepItems = [];
let separadosData = [];
let separadosFiltered = [];
let sepInitialized = false;
let sepClientResults = [];
let sepActualModal = null;
let sepAbonosActualModal = [];
let sepIdParaAbono = null;

function sepFormatDateOnly(dateStr) {
    if (!dateStr) return 'Por definir';
    const parts = String(dateStr).split('T')[0].split('-');
    if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dateStr;
}

function sepGetDefaultLimitDate(daysAhead = 30) {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function inicializarModuloSeparados() {
    cargarSelectorProductosSeparado();

    const fechaLimiteInput = document.getElementById('sepFechaLimite');
    if (fechaLimiteInput && !fechaLimiteInput.value) {
        fechaLimiteInput.value = sepGetDefaultLimitDate(30);
    }

    if (!sepInitialized) {
        sepInitialized = true;
        setupSeparadosListeners();
    }

    cargarSeparados();
}

function cargarSelectorProductosSeparado() {
    const select = document.getElementById('sepProductSelector');
    if (!select) return;
    const lista = (typeof allProductos !== 'undefined' && allProductos.length > 0) ? allProductos : (typeof productos !== 'undefined' ? productos : []);
    select.innerHTML = '<option value="">Seleccionar producto del inventario...</option>';
    lista.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.referencia;
        opt.textContent = `${p.referencia} - ${p.nombre} ($${parseInt(p.precio || 0).toLocaleString('es-CO')})`;
        select.appendChild(opt);
    });
}

function setupSeparadosListeners() {
    // Alternar modo de ítem: Inventario vs Personalizado
    document.getElementById('btnSepModoInventario')?.addEventListener('click', () => {
        document.getElementById('sepPanelInventario')?.classList.remove('hidden');
        document.getElementById('sepPanelPersonalizado')?.classList.add('hidden');
        document.getElementById('btnSepModoInventario').style.opacity = '1';
        document.getElementById('btnSepModoPersonalizado').style.opacity = '0.65';
    });

    document.getElementById('btnSepModoPersonalizado')?.addEventListener('click', () => {
        document.getElementById('sepPanelInventario')?.classList.add('hidden');
        document.getElementById('sepPanelPersonalizado')?.classList.remove('hidden');
        document.getElementById('btnSepModoPersonalizado').style.opacity = '1';
        document.getElementById('btnSepModoInventario').style.opacity = '0.65';
    });

    // Cambio de producto de inventario -> cargar tallas
    document.getElementById('sepProductSelector')?.addEventListener('change', function () {
        const ref = this.value;
        const sizeSel = document.getElementById('sepProductSize');
        if (!sizeSel) return;
        const lista = (typeof allProductos !== 'undefined' && allProductos.length > 0) ? allProductos : productos;
        const prod = lista.find(p => String(p.referencia) === String(ref));

        sizeSel.innerHTML = '<option value="">Talla...</option>';
        if (!prod) {
            sizeSel.disabled = true;
            return;
        }

        const tallas = (prod.tallas || '').split(',').map(t => t.trim()).filter(Boolean);
        if (tallas.length === 0) {
            sizeSel.innerHTML = `<option value="">Única (Stock: ${prod.stock || 0})</option>`;
            sizeSel.disabled = false;
            return;
        }

        tallas.forEach(t => {
            const key = t.replace(/[^a-zA-Z0-9]/g, '_');
            const st = parseInt(prod['stock_' + key] ?? 0);
            const pr = parseFloat(prod['precio_' + key] || prod.precio || 0);
            const opt = document.createElement('option');
            opt.value = t;
            opt.textContent = `Talla ${t} (Disp: ${st}) - $${parseInt(pr).toLocaleString('es-CO')}`;
            if (st <= 0) opt.disabled = true;
            sizeSel.appendChild(opt);
        });
        sizeSel.disabled = false;
    });

    // Agregar ítem desde inventario
    document.getElementById('btnSepAgregarInventario')?.addEventListener('click', () => {
        const ref = document.getElementById('sepProductSelector')?.value;
        const talla = document.getElementById('sepProductSize')?.value || '';
        const cant = parseInt(document.getElementById('sepProductQty')?.value || '1', 10);

        if (!ref) {
            showToast('Selecciona un producto del inventario', 'error');
            return;
        }
        const lista = (typeof allProductos !== 'undefined' && allProductos.length > 0) ? allProductos : productos;
        const prod = lista.find(p => String(p.referencia) === String(ref));
        if (!prod) return;

        const tallas = (prod.tallas || '').split(',').map(t => t.trim()).filter(Boolean);
        if (tallas.length > 0 && !talla) {
            showToast('Selecciona una talla disponible', 'error');
            return;
        }

        const key = talla ? talla.replace(/[^a-zA-Z0-9]/g, '_') : '';
        const stockDisp = talla ? parseInt(prod['stock_' + key] ?? 0) : parseInt(prod.stock || 0);
        if (stockDisp < cant) {
            showToast(`Stock insuficiente. Disponible: ${stockDisp}`, 'error');
            return;
        }

        let precio = parseFloat(prod.precio || 0);
        if (talla && prod['precio_' + key]) {
            precio = parseFloat(prod['precio_' + key]);
        }

        sepItems.push({
            es_personalizado: false,
            descuenta_stock: true,
            producto_id: prod.id || null,
            referencia: prod.referencia,
            nombre: prod.nombre,
            talla: talla || null,
            color_detalles: prod.colores || '',
            cantidad: cant,
            precio_original: precio,
            precio_unitario: precio,
            subtotal: precio * cant
        });

        renderizarSepItems();
        document.getElementById('sepProductSelector').value = '';
        document.getElementById('sepProductSize').innerHTML = '<option value="">Talla...</option>';
        document.getElementById('sepProductQty').value = 1;
        showToast(`${prod.nombre} agregado (apartará stock)`, 'success');
    });

    // Agregar ítem personalizado (confección desde cero)
    document.getElementById('btnSepAgregarPersonalizado')?.addEventListener('click', () => {
        const nombre = document.getElementById('sepPersNombre')?.value.trim();
        const tallaMedidas = document.getElementById('sepPersTalla')?.value.trim();
        const colorDetalles = document.getElementById('sepPersColor')?.value.trim();
        const cant = parseInt(document.getElementById('sepPersQty')?.value || '1', 10);
        const precioRaw = String(document.getElementById('sepPersPrecio')?.value || '').replace(/\D/g, '');
        const precio = precioRaw ? parseInt(precioRaw, 10) : 0;

        if (!nombre) {
            showToast('Escribe la descripción de la prenda personalizada', 'error');
            return;
        }
        if (precio <= 0) {
            showToast('Ingresa el precio acordado para la prenda', 'error');
            return;
        }

        sepItems.push({
            es_personalizado: true,
            descuenta_stock: false,
            producto_id: null,
            referencia: 'PERS',
            nombre: nombre,
            talla: tallaMedidas || 'Sobre medidas',
            color_detalles: colorDetalles || '',
            cantidad: cant > 0 ? cant : 1,
            precio_original: precio,
            precio_unitario: precio,
            subtotal: precio * (cant > 0 ? cant : 1)
        });

        renderizarSepItems();
        document.getElementById('sepPersNombre').value = '';
        document.getElementById('sepPersTalla').value = '';
        document.getElementById('sepPersColor').value = '';
        document.getElementById('sepPersQty').value = 1;
        document.getElementById('sepPersPrecio').value = '';
        showToast('Prenda personalizada agregada (no afecta inventario)', 'success');
    });

    // Recalcular saldo al escribir abono inicial
    document.getElementById('sepAbonoInicial')?.addEventListener('input', function () {
        if (typeof formatPriceInputLive === 'function') formatPriceInputLive(this);
        actualizarTotalesSeparado();
    });

    // Buscador de clientes en Separados
    const sepClientSearch = document.getElementById('sepClientSearchInput');
    const sepClientResultsBox = document.getElementById('sepClientSearchResults');
    let sepDebounce;
    sepClientSearch?.addEventListener('input', function () {
        clearTimeout(sepDebounce);
        const q = this.value.trim();
        if (!q) {
            if (sepClientResultsBox) sepClientResultsBox.style.display = 'none';
            return;
        }
        sepDebounce = setTimeout(async () => {
            if (typeof searchClients === 'function') {
                const res = await searchClients(q);
                if (res.success && sepClientResultsBox) {
                    sepClientResults = res.clients || [];
                    if (sepClientResults.length === 0) {
                        sepClientResultsBox.innerHTML = '<div class="no-results">No se encontraron clientes</div>';
                    } else {
                        sepClientResultsBox.innerHTML = sepClientResults.map((c, i) => `
                            <div class="client-result-item" onclick="sepSeleccionarCliente(${i})">
                                <div class="client-result-name">${escapeHtml(c.nombre)}</div>
                                <div class="client-result-details">
                                    <span><i class="fas fa-id-card"></i> ${escapeHtml(c.identificacion)}</span>
                                    ${c.telefono ? `<span><i class="fas fa-phone"></i> ${escapeHtml(c.telefono)}</span>` : ''}
                                </div>
                            </div>
                        `).join('');
                    }
                    sepClientResultsBox.style.display = 'block';
                }
            }
        }, 300);
    });

    document.addEventListener('click', (e) => {
        if (sepClientResultsBox && !sepClientResultsBox.contains(e.target) && e.target !== sepClientSearch) {
            sepClientResultsBox.style.display = 'none';
        }
    });

    // Envío del formulario de creación de Separado / Pedido
    document.getElementById('separadoForm')?.addEventListener('submit', async function (e) {
        e.preventDefault();
        await guardarNuevoSeparado();
    });

    // Filtros del listado de separados
    document.getElementById('sepFiltroEstado')?.addEventListener('change', filtrarSeparados);
    document.getElementById('sepBuscarInput')?.addEventListener('input', filtrarSeparados);

    // Modal de Abono
    document.getElementById('cerrarAbonoModalBtn')?.addEventListener('click', cerrarModalAbono);
    document.getElementById('cancelarAbonoModalBtn')?.addEventListener('click', cerrarModalAbono);
    document.getElementById('abonoMontoInput')?.addEventListener('input', function () {
        if (typeof formatPriceInputLive === 'function') formatPriceInputLive(this);
    });
    document.getElementById('formRegistrarAbono')?.addEventListener('submit', async function (e) {
        e.preventDefault();
        await confirmarRegistroAbono();
    });
}

window.sepSeleccionarCliente = function (idx) {
    const c = sepClientResults[idx];
    if (!c) return;
    document.getElementById('sepClientName').value = c.nombre || '';
    const partes = (c.identificacion || '').split(' ');
    if (partes.length >= 2) {
        document.getElementById('sepIdType').value = partes[0];
        document.getElementById('sepIdNumber').value = partes.slice(1).join(' ');
    } else {
        document.getElementById('sepIdNumber').value = c.identificacion || '';
    }
    document.getElementById('sepPhone').value = c.telefono || '';
    document.getElementById('sepEmail').value = c.email || '';
    const box = document.getElementById('sepClientSearchResults');
    if (box) box.style.display = 'none';
    showToast(`Cliente seleccionado: ${c.nombre}`, 'success');
};

window.sepUpdateItemPrice = function (index, rawVal) {
    const item = sepItems[index];
    if (!item) return;
    const digits = String(rawVal || '').replace(/\D/g, '');
    const val = digits ? parseInt(digits, 10) : NaN;
    if (isNaN(val) || val < 0) {
        renderizarSepItems();
        return;
    }
    item.precio_unitario = val;
    item.subtotal = val * item.cantidad;
    renderizarSepItems();
};

window.sepRemoveItem = function (index) {
    sepItems.splice(index, 1);
    renderizarSepItems();
};

function renderizarSepItems() {
    const tbody = document.getElementById('sepItemsBody');
    if (!tbody) return;

    if (sepItems.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center" style="color:#888;">Agrega prendas del inventario o personalizadas</td></tr>';
        actualizarTotalesSeparado();
        return;
    }

    tbody.innerHTML = sepItems.map((item, idx) => {
        const badgeTipo = item.es_personalizado
            ? '<span style="background:#6f42c1;color:#fff;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:600;">CONFECCIÓN</span>'
            : '<span style="background:#17a2b8;color:#fff;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:600;">INVENTARIO</span>';
        const precioFmt = parseInt(item.precio_unitario || 0).toLocaleString('es-CO');
        const tieneDesc = item.precio_unitario < item.precio_original;

        return `
            <tr>
                <td>${badgeTipo}<div style="font-size:11px;color:#666;margin-top:2px;">${escapeHtml(item.referencia || '-')}</div></td>
                <td>
                    <strong>${escapeHtml(item.nombre)}</strong>
                    ${item.color_detalles ? `<div style="font-size:11px;color:#555;">${escapeHtml(item.color_detalles)}</div>` : ''}
                </td>
                <td>${escapeHtml(item.talla || '-')}</td>
                <td style="text-align:center;">${item.cantidad}</td>
                <td>
                    <div style="display:inline-flex;align-items:center;gap:3px;">
                        <span>$</span>
                        <input type="text" inputmode="numeric" value="${precioFmt}"
                            oninput="formatPriceInputLive(this)"
                            onchange="sepUpdateItemPrice(${idx}, this.value)"
                            style="width:100px;padding:4px 6px;border:1px solid #ccc;border-radius:4px;text-align:right;font-weight:600;">
                    </div>
                    ${tieneDesc ? `<div style="font-size:11px;color:#888;text-decoration:line-through;">Lista: $${parseInt(item.precio_original).toLocaleString('es-CO')}</div>` : ''}
                </td>
                <td style="font-weight:600;">$${parseInt(item.subtotal || 0).toLocaleString('es-CO')}</td>
                <td>
                    <button type="button" onclick="sepRemoveItem(${idx})" class="btn-danger btn-small">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `;
    }).join('');

    actualizarTotalesSeparado();
}

function actualizarTotalesSeparado() {
    const subtotalOrig = sepItems.reduce((s, i) => s + ((i.precio_original ?? i.precio_unitario) * i.cantidad), 0);
    const totalFinal = sepItems.reduce((s, i) => s + (i.subtotal || 0), 0);
    const descuento = Math.max(0, subtotalOrig - totalFinal);

    const abonoRaw = String(document.getElementById('sepAbonoInicial')?.value || '').replace(/\D/g, '');
    const abono = abonoRaw ? parseInt(abonoRaw, 10) : 0;
    const saldo = Math.max(0, totalFinal - abono);

    const elTotal = document.getElementById('sepTotalDisplay');
    const elAbono = document.getElementById('sepAbonoDisplay');
    const elSaldo = document.getElementById('sepSaldoDisplay');
    const elDescRow = document.getElementById('sepDescuentoRow');
    const elDesc = document.getElementById('sepDescuentoDisplay');

    if (elTotal) elTotal.textContent = `$${parseInt(totalFinal).toLocaleString('es-CO')}`;
    if (elAbono) elAbono.textContent = `$${parseInt(abono).toLocaleString('es-CO')}`;
    if (elSaldo) elSaldo.textContent = `$${parseInt(saldo).toLocaleString('es-CO')}`;
    if (elDesc) elDesc.textContent = `-$${parseInt(descuento).toLocaleString('es-CO')}`;
    if (elDescRow) elDescRow.style.display = descuento > 0 ? 'flex' : 'none';
}

async function guardarNuevoSeparado() {
    if (sepItems.length === 0) {
        showToast('Agrega al menos una prenda al separado o pedido', 'error');
        return;
    }

    const nombre = document.getElementById('sepClientName')?.value.trim();
    const tipoId = document.getElementById('sepIdType')?.value;
    const numId = document.getElementById('sepIdNumber')?.value.trim();
    const telefono = document.getElementById('sepPhone')?.value.trim();
    const email = document.getElementById('sepEmail')?.value.trim();
    const metodoPago = document.getElementById('sepMetodoPago')?.value || 'efectivo';
    const fechaEntrega = document.getElementById('sepFechaEntrega')?.value || null;
    const fechaLimite = document.getElementById('sepFechaLimite')?.value || sepGetDefaultLimitDate(30);
    const observaciones = document.getElementById('sepObservaciones')?.value.trim() || null;

    if (!nombre || !tipoId || !numId) {
        showToast('Completa nombre, tipo y número de identificación del cliente', 'error');
        return;
    }

    const subtotalOrig = sepItems.reduce((s, i) => s + ((i.precio_original ?? i.precio_unitario) * i.cantidad), 0);
    const totalFinal = sepItems.reduce((s, i) => s + (i.subtotal || 0), 0);
    const descuento = Math.max(0, subtotalOrig - totalFinal);
    const abonoRaw = String(document.getElementById('sepAbonoInicial')?.value || '').replace(/\D/g, '');
    const abonoInicial = abonoRaw ? parseInt(abonoRaw, 10) : 0;

    if (abonoInicial > totalFinal) {
        showToast('El abono inicial no puede ser mayor al total del pedido', 'error');
        return;
    }

    const vendedorEmail = (typeof currentUser !== 'undefined' && currentUser?.email) ? currentUser.email : null;
    showToast('Guardando comprobante de separado/pedido...', 'info');

    try {
        const { data, error } = await supabase.rpc('crear_separado_pedido', {
            p_cliente_nombre: nombre,
            p_cliente_identificacion: `${tipoId} ${numId}`,
            p_items: sepItems,
            p_abono_inicial: abonoInicial,
            p_metodo_pago: metodoPago,
            p_cliente_email: email || null,
            p_cliente_telefono: telefono || null,
            p_fecha_entrega: fechaEntrega,
            p_fecha_limite_pago: fechaLimite,
            p_observaciones: observaciones,
            p_descuento: descuento,
            p_vendedor_email: vendedorEmail
        });

        if (error) throw error;
        if (!data || !data.success) {
            showToast(data?.message || 'Error al crear separado/pedido', 'error');
            return;
        }

        showToast(`✅ ${data.numero_separado} guardado correctamente`, 'success');
        registrarAuditoria('CREAR_SEPARADO', {
            numero: data.numero_separado,
            cliente: nombre,
            total: totalFinal,
            abono: abonoInicial
        });

        // Mostrar acciones inmediatas (WhatsApp legal + PDF)
        const banner = document.getElementById('lastSeparadoActions');
        const summary = document.getElementById('lastSeparadoSummary');
        const btnWA = document.getElementById('btnLastSepWhatsApp');
        const btnPDF = document.getElementById('btnLastSepPDF');

        const idCreado = data.separado_id;
        if (banner && summary) {
            summary.textContent = `✅ Comprobante #${data.numero_separado} creado — Abono: $${parseInt(data.total_abonado).toLocaleString('es-CO')} | Saldo: $${parseInt(data.saldo_pendiente).toLocaleString('es-CO')}`;
            banner.classList.remove('hidden');
            if (btnWA) btnWA.onclick = () => enviarComprobanteSeparadoWhatsApp(idCreado, 'creacion');
            if (btnPDF) btnPDF.onclick = () => verComprobanteSeparado(idCreado);
        }

        // Limpiar formulario
        document.getElementById('separadoForm').reset();
        document.getElementById('sepFechaLimite').value = sepGetDefaultLimitDate(30);
        sepItems = [];
        renderizarSepItems();

        await cargarSeparados();
        if (typeof fetchInventory === 'function') await fetchInventory();
        cargarSelectorProductosSeparado();
    } catch (err) {
        console.error('Error creando separado:', err);
        showToast('Error al guardar: ' + err.message, 'error');
    }
}

async function cargarSeparados() {
    try {
        const res = await fetch(`${CONFIG.supabaseUrl}/rest/v1/separados?select=*&order=fecha_creacion.desc`, {
            method: 'GET',
            headers: supabase.getHeaders()
        });
        if (!res.ok) throw new Error('Error consultando separados');
        separadosData = (await res.json()) || [];
        filtrarSeparados();
    } catch (err) {
        console.error('Error cargando separados:', err);
    }
}

function filtrarSeparados() {
    const estadoFiltro = document.getElementById('sepFiltroEstado')?.value || '';
    const q = (document.getElementById('sepBuscarInput')?.value || '').toLowerCase().trim();

    separadosFiltered = separadosData.filter(s => {
        if (estadoFiltro === 'activos') {
            if (['entregado', 'cancelado'].includes(s.estado)) return false;
        } else if (estadoFiltro && s.estado !== estadoFiltro) {
            return false;
        }
        if (q) {
            const matchNum = (s.numero_separado || '').toLowerCase().includes(q);
            const matchNom = (s.cliente_nombre || '').toLowerCase().includes(q);
            const matchId = (s.cliente_identificacion || '').toLowerCase().includes(q);
            const matchTel = (s.cliente_telefono || '').toLowerCase().includes(q);
            if (!matchNum && !matchNom && !matchId && !matchTel) return false;
        }
        return true;
    });

    renderizarTablaSeparados();
}

function getEstadoSeparadoBadge(estado, saldo) {
    const map = {
        pendiente: { label: 'PENDIENTE', bg: '#ffc107', color: '#212529' },
        en_confeccion: { label: 'EN CONFECCIÓN', bg: '#6f42c1', color: '#fff' },
        listo: { label: 'LISTO PARA ENTREGA', bg: '#17a2b8', color: '#fff' },
        entregado: { label: 'ENTREGADO Y PAGADO', bg: '#28a745', color: '#fff' },
        cancelado: { label: 'CANCELADO', bg: '#dc3545', color: '#fff' }
    };
    const info = map[estado] || { label: (estado || '').toUpperCase(), bg: '#6c757d', color: '#fff' };
    return `<span style="display:inline-block;padding:3px 8px;border-radius:4px;font-size:11px;font-weight:700;background:${info.bg};color:${info.color};">${info.label}</span>`;
}

function renderizarTablaSeparados() {
    const tbody = document.getElementById('separadosTableBody');
    if (!tbody) return;

    if (separadosFiltered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center" style="padding:1.5rem;color:#777;">No hay separados ni pedidos registrados</td></tr>';
        return;
    }

    const puedeCancelar = typeof hasPermission === 'function' ? hasPermission('puedeCancelarSeparado') : true;
    const hoyISO = new Date().toISOString().split('T')[0];

    tbody.innerHTML = separadosFiltered.map(s => {
        const estaActivo = !['entregado', 'cancelado'].includes(s.estado);
        const vencido = estaActivo && s.fecha_limite_pago && s.fecha_limite_pago < hoyISO;
        const tipoTag = s.tipo === 'pedido'
            ? '<span style="font-size:10px;color:#6f42c1;font-weight:700;">CONFECCIÓN</span>'
            : (s.tipo === 'mixto' ? '<span style="font-size:10px;color:#007bff;font-weight:700;">MIXTO</span>' : '<span style="font-size:10px;color:#17a2b8;font-weight:700;">SEPARADO</span>');

        const estadoSelect = estaActivo ? `
            <select onchange="cambiarEstadoSeparado(${s.id}, this.value)" style="margin-top:4px;font-size:11px;padding:2px 4px;border:1px solid #ccc;border-radius:4px;">
                <option value="pendiente" ${s.estado === 'pendiente' ? 'selected' : ''}>Pendiente</option>
                <option value="en_confeccion" ${s.estado === 'en_confeccion' ? 'selected' : ''}>En confección</option>
                <option value="listo" ${s.estado === 'listo' ? 'selected' : ''}>Listo para entrega</option>
            </select>` : '';

        return `
            <tr style="${s.estado === 'cancelado' ? 'opacity:0.65;background:#fff5f5;' : (vencido ? 'background:#fff9e6;' : '')}">
                <td>
                    <strong>${escapeHtml(s.numero_separado)}</strong>
                    <div>${tipoTag}</div>
                </td>
                <td>
                    <strong>${escapeHtml(s.cliente_nombre)}</strong>
                    <div style="font-size:11px;color:#666;">${escapeHtml(s.cliente_telefono || s.cliente_identificacion)}</div>
                </td>
                <td>
                    ${s.fecha_entrega ? `<div><strong>Entrega:</strong> ${sepFormatDateOnly(s.fecha_entrega)}</div>` : ''}
                    <div style="font-size:11px;color:${vencido ? '#dc3545' : '#666'};font-weight:${vencido ? '700' : '400'};">
                        Límite: ${sepFormatDateOnly(s.fecha_limite_pago)} ${vencido ? '⚠️ VENCIDO' : ''}
                    </div>
                </td>
                <td style="font-weight:600;">$${parseInt(s.total || 0).toLocaleString('es-CO')}</td>
                <td style="color:#28a745;font-weight:600;">$${parseInt(s.total_abonado || 0).toLocaleString('es-CO')}</td>
                <td style="color:${parseFloat(s.saldo_pendiente) > 0 ? '#dc3545' : '#28a745'};font-weight:700;">$${parseInt(s.saldo_pendiente || 0).toLocaleString('es-CO')}</td>
                <td>
                    ${getEstadoSeparadoBadge(s.estado, s.saldo_pendiente)}
                    ${estadoSelect}
                    ${s.estado === 'cancelado' && s.motivo_cancelacion ? `<div style="font-size:11px;color:#dc3545;margin-top:2px;">${escapeHtml(s.motivo_cancelacion)}</div>` : ''}
                </td>
                <td class="action-btns" style="display:flex;flex-wrap:wrap;gap:4px;">
                    <button type="button" onclick="verComprobanteSeparado(${s.id})" class="view-btn" title="Ver / PDF / Imprimir">
                        <i class="fas fa-file-pdf"></i>
                    </button>
                    <button type="button" onclick="enviarComprobanteSeparadoWhatsApp(${s.id}, '${s.estado === 'listo' ? 'listo' : (s.estado === 'entregado' ? 'entregado' : 'creacion')}')" class="view-btn" title="Enviar por WhatsApp" style="background:#25D366;color:#fff;">
                        <i class="fab fa-whatsapp"></i>
                    </button>
                    ${estaActivo && parseFloat(s.saldo_pendiente) > 0 ? `
                    <button type="button" onclick="abrirModalAbono(${s.id})" class="view-btn" title="Registrar Abono / Pagar Saldo" style="background:#007bff;color:#fff;">
                        <i class="fas fa-hand-holding-usd"></i>
                    </button>` : ''}
                    ${estaActivo && parseFloat(s.saldo_pendiente) <= 0 ? `
                    <button type="button" onclick="marcarEntregadoFinal(${s.id})" class="view-btn" title="Entregar y cerrar" style="background:#28a745;color:#fff;">
                        <i class="fas fa-check-double"></i>
                    </button>` : ''}
                    ${estaActivo && puedeCancelar ? `
                    <button type="button" onclick="cancelarSeparadoUI(${s.id})" class="cancel-btn" title="Cancelar separado (Solo Admin)">
                        <i class="fas fa-times"></i>
                    </button>` : ''}
                </td>
            </tr>
        `;
    }).join('');
}

// ==========================================
// MODAL DE ABONO Y CIERRE ("ENTREGADO Y PAGADO")
// ==========================================

window.abrirModalAbono = function (id) {
    const sep = separadosData.find(s => s.id === id);
    if (!sep) return;
    sepIdParaAbono = id;

    document.getElementById('abonoTituloInfo').textContent = `${sep.numero_separado} — ${sep.cliente_nombre}`;
    document.getElementById('abonoSaldoActual').textContent = `$${parseInt(sep.saldo_pendiente || 0).toLocaleString('es-CO')}`;
    document.getElementById('abonoMontoInput').value = parseInt(sep.saldo_pendiente || 0).toLocaleString('es-CO');
    document.getElementById('abonoMetodoPago').value = 'efectivo';
    document.getElementById('abonoObservacion').value = '';
    document.getElementById('abonoMarcarEntregado').checked = true;

    const modal = document.getElementById('abonoModal');
    modal.classList.remove('hidden');
    modal.classList.add('active');
};

function cerrarModalAbono() {
    const modal = document.getElementById('abonoModal');
    if (modal) {
        modal.classList.remove('active');
        modal.classList.add('hidden');
    }
    sepIdParaAbono = null;
}

async function confirmarRegistroAbono() {
    if (!sepIdParaAbono) return;
    const montoRaw = String(document.getElementById('abonoMontoInput')?.value || '').replace(/\D/g, '');
    const monto = montoRaw ? parseInt(montoRaw, 10) : 0;
    const metodo = document.getElementById('abonoMetodoPago')?.value || 'efectivo';
    const obs = document.getElementById('abonoObservacion')?.value.trim() || null;
    const marcarEntregado = document.getElementById('abonoMarcarEntregado')?.checked || false;
    const vendedorEmail = (typeof currentUser !== 'undefined' && currentUser?.email) ? currentUser.email : null;

    if (monto <= 0) {
        showToast('Ingresa un monto de abono válido', 'error');
        return;
    }

    try {
        showToast('Registrando abono...', 'info');
        const { data, error } = await supabase.rpc('registrar_abono_separado', {
            p_separado_id: sepIdParaAbono,
            p_monto: monto,
            p_metodo_pago: metodo,
            p_observacion: obs,
            p_vendedor_email: vendedorEmail,
            p_marcar_entregado: marcarEntregado
        });

        if (error) throw error;
        if (!data || !data.success) {
            showToast(data?.message || 'No se pudo registrar el abono', 'error');
            return;
        }

        const idGuardado = sepIdParaAbono;
        cerrarModalAbono();
        showToast(data.message, 'success');
        await cargarSeparados();

        // Abrir comprobante actualizado (si quedó ENTREGADO Y PAGADO, ya incluye la cláusula de entrega final)
        verComprobanteSeparado(idGuardado);
    } catch (err) {
        console.error('Error registrando abono:', err);
        showToast('Error al registrar abono: ' + err.message, 'error');
    }
}

window.cambiarEstadoSeparado = async function (id, nuevoEstado) {
    try {
        const { data, error } = await supabase.rpc('actualizar_estado_separado', {
            p_separado_id: id,
            p_estado: nuevoEstado
        });
        if (error) throw error;
        if (data && data.success) {
            showToast(data.message, 'success');
            await cargarSeparados();
        } else {
            showToast(data?.message || 'No se pudo actualizar estado', 'error');
            await cargarSeparados();
        }
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
};

window.marcarEntregadoFinal = async function (id) {
    if (!confirm('¿Confirmas marcar este pedido como ENTREGADO Y PAGADO e imprimir el recibo final de entrega?')) return;
    await window.cambiarEstadoSeparado(id, 'entregado');
    verComprobanteSeparado(id);
};

window.cancelarSeparadoUI = async function (id) {
    const motivo = prompt('⚠️ MOTIVO OBLIGATORIO DE CANCELACIÓN:\nEscribe por qué se cancela este separado/pedido:');
    if (motivo === null) return;
    if (motivo.trim().length < 3) {
        showToast('Debes escribir un motivo válido (mínimo 3 caracteres)', 'error');
        return;
    }
    if (!confirm(`¿Confirmas cancelar este registro?\nMotivo: "${motivo.trim()}"\n\n(Las prendas de inventario volverán al stock automáticamente)`)) return;

    try {
        const canceladoPor = (typeof currentUser !== 'undefined' && currentUser?.email) ? currentUser.email : null;
        const { data, error } = await supabase.rpc('cancelar_separado', {
            p_separado_id: id,
            p_motivo: motivo.trim(),
            p_cancelado_por: canceladoPor
        });
        if (error) throw error;
        if (data && data.success) {
            showToast(data.message, 'success');
            await cargarSeparados();
            if (typeof fetchInventory === 'function') await fetchInventory();
            cargarSelectorProductosSeparado();
        } else {
            showToast(data?.message || 'No se pudo cancelar', 'error');
        }
    } catch (err) {
        showToast('Error al cancelar: ' + err.message, 'error');
    }
};

// ==========================================
// COMPROBANTE PDF / IMPRESIÓN Y WHATSAPP LEGAL
// ==========================================

async function obtenerSeparadoYAbonos(id) {
    const [resSep, resAb] = await Promise.all([
        fetch(`${CONFIG.supabaseUrl}/rest/v1/separados?id=eq.${id}`, { headers: supabase.getHeaders() }),
        fetch(`${CONFIG.supabaseUrl}/rest/v1/abonos_separado?separado_id=eq.${id}&order=fecha.asc`, { headers: supabase.getHeaders() })
    ]);
    if (!resSep.ok) throw new Error('No se pudo cargar el comprobante');
    const seps = await resSep.json();
    const abonos = resAb.ok ? await resAb.json() : [];
    return { sep: seps[0], abonos };
}

function construirHtmlComprobanteSeparado(sep, abonos) {
    let items = sep.items || [];
    if (typeof items === 'string') {
        try { items = JSON.parse(items); } catch (e) { items = []; }
    }
    const esEntregado = sep.estado === 'entregado';
    const tituloDoc = esEntregado
        ? 'RECIBO FINAL DE ENTREGA Y CANCELACIÓN'
        : (sep.tipo === 'pedido' ? 'ORDEN DE PEDIDO / CONFECCIÓN' : 'RECIBO DE SEPARADO / PEDIDO');

    const fechaLimiteFmt = sepFormatDateOnly(sep.fecha_limite_pago);
    const condicionesTexto = (CONFIG.condicionesSeparado || '').replace(/\[FECHA_LIMITE_PAGO\]/g, fechaLimiteFmt);

    const filasItems = items.map(it => `
        <tr>
            <td style="padding:8px;border:1px solid #ddd;">${escapeHtml(it.es_personalizado ? 'CONFECCIÓN' : (it.referencia || '-'))}</td>
            <td style="padding:8px;border:1px solid #ddd;">
                <strong>${escapeHtml(it.nombre)}</strong>
                ${it.color_detalles ? `<div style="font-size:11px;color:#555;">Detalles: ${escapeHtml(it.color_detalles)}</div>` : ''}
            </td>
            <td style="padding:8px;border:1px solid #ddd;text-align:center;">${escapeHtml(it.talla || '-')}</td>
            <td style="padding:8px;border:1px solid #ddd;text-align:center;">${it.cantidad || 1}</td>
            <td style="padding:8px;border:1px solid #ddd;text-align:right;">$${formatCurrency(it.precio_unitario || 0)}</td>
            <td style="padding:8px;border:1px solid #ddd;text-align:right;font-weight:bold;">$${formatCurrency(it.subtotal || 0)}</td>
        </tr>
    `).join('');

    const filasAbonos = abonos.length > 0
        ? abonos.map(a => `
            <tr>
                <td style="padding:6px 8px;border:1px solid #ddd;">${formatDate(a.fecha)}</td>
                <td style="padding:6px 8px;border:1px solid #ddd;text-transform:capitalize;">${escapeHtml(a.metodo_pago || 'efectivo')}</td>
                <td style="padding:6px 8px;border:1px solid #ddd;">${escapeHtml(a.observacion || 'Abono')}</td>
                <td style="padding:6px 8px;border:1px solid #ddd;text-align:right;font-weight:bold;color:#28a745;">$${formatCurrency(a.monto)}</td>
            </tr>`).join('')
        : '<tr><td colspan="4" style="padding:6px 8px;border:1px solid #ddd;text-align:center;color:#777;">Sin abonos registrados aún</td></tr>';

    return `
        <div style="max-width: 210mm; font-family: Arial, sans-serif; padding: 18px; color: #222; line-height: 1.5;">
            <div style="text-align: center; border-bottom: 3px solid #000; padding-bottom: 12px; margin-bottom: 16px;">
                <h1 style="margin: 0; font-size: 24px;">${CONFIG.nombreEmpresa}</h1>
                <p style="margin: 2px 0; font-size: 13px;">${CONFIG.subtituloEmpresa}</p>
                <p style="margin: 2px 0; font-size: 11px; color: #444;">NIT: ${CONFIG.nit} | ${CONFIG.direccion} | Tel: ${CONFIG.telefono}</p>
                <p style="margin: 2px 0; font-size: 11px; color: #444;">Web: ${CONFIG.website}</p>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px; font-size: 13px;">
                <div>
                    <h3 style="margin: 0 0 6px 0; border-bottom: 1px solid #000; padding-bottom: 4px; font-size: 14px;">${tituloDoc}</h3>
                    <p style="margin: 3px 0;"><b>Consecutivo:</b> ${escapeHtml(sep.numero_separado)}</p>
                    <p style="margin: 3px 0;"><b>Fecha emisión:</b> ${formatDate(sep.fecha_creacion)}</p>
                    ${sep.fecha_entrega ? `<p style="margin: 3px 0;"><b>Fecha est. entrega:</b> ${sepFormatDateOnly(sep.fecha_entrega)}</p>` : ''}
                    <p style="margin: 3px 0;"><b>Fecha límite pago:</b> ${fechaLimiteFmt}</p>
                    <p style="margin: 3px 0;"><b>Estado:</b> <span style="background:${esEntregado ? '#28a745' : '#6f42c1'};color:#fff;padding:2px 8px;border-radius:3px;font-weight:bold;font-size:11px;">${esEntregado ? 'ENTREGADO Y PAGADO' : (sep.estado || '').toUpperCase().replace('_', ' ')}</span></p>
                </div>
                <div>
                    <h3 style="margin: 0 0 6px 0; border-bottom: 1px solid #000; padding-bottom: 4px; font-size: 14px;">DATOS DEL CLIENTE</h3>
                    <p style="margin: 3px 0;"><b>${escapeHtml(sep.cliente_nombre)}</b></p>
                    <p style="margin: 3px 0;">ID: ${escapeHtml(sep.cliente_identificacion)}</p>
                    ${sep.cliente_telefono ? `<p style="margin: 3px 0;">Tel: ${escapeHtml(sep.cliente_telefono)}</p>` : ''}
                    ${sep.cliente_email ? `<p style="margin: 3px 0;">Email: ${escapeHtml(sep.cliente_email)}</p>` : ''}
                    ${sep.vendedor_email ? `<p style="margin: 3px 0;font-size:11px;color:#555;">Atendido por: ${escapeHtml(sep.vendedor_email)}</p>` : ''}
                </div>
            </div>

            <table style="width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 12px;">
                <thead>
                    <tr style="background: #f0f0f0;">
                        <th style="padding:8px;border:1px solid #ddd;text-align:left;">Tipo/Ref</th>
                        <th style="padding:8px;border:1px solid #ddd;text-align:left;">Descripción y Especificaciones</th>
                        <th style="padding:8px;border:1px solid #ddd;text-align:center;">Talla / Medidas</th>
                        <th style="padding:8px;border:1px solid #ddd;text-align:center;">Cant</th>
                        <th style="padding:8px;border:1px solid #ddd;text-align:right;">Precio Unit.</th>
                        <th style="padding:8px;border:1px solid #ddd;text-align:right;">Subtotal</th>
                    </tr>
                </thead>
                <tbody>${filasItems}</tbody>
            </table>

            ${sep.observaciones ? `<div style="margin-bottom:14px;padding:8px 12px;background:#f8f9fa;border-left:3px solid #6f42c1;font-size:12px;"><b>Observaciones / Medidas adicionales:</b> ${escapeHtml(sep.observaciones)}</div>` : ''}

            <div style="display: grid; grid-template-columns: 1.3fr 1fr; gap: 16px; margin-bottom: 16px; align-items: start;">
                <div>
                    <h4 style="margin: 0 0 6px 0; font-size: 13px;">Historial de Abonos</h4>
                    <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
                        <thead>
                            <tr style="background: #f8f9fa;">
                                <th style="padding:6px 8px;border:1px solid #ddd;text-align:left;">Fecha</th>
                                <th style="padding:6px 8px;border:1px solid #ddd;text-align:left;">Método</th>
                                <th style="padding:6px 8px;border:1px solid #ddd;text-align:left;">Nota</th>
                                <th style="padding:6px 8px;border:1px solid #ddd;text-align:right;">Monto</th>
                            </tr>
                        </thead>
                        <tbody>${filasAbonos}</tbody>
                    </table>
                </div>
                <div style="border: 1px solid #ddd; border-radius: 6px; padding: 10px; font-size: 13px;">
                    ${parseFloat(sep.descuento || 0) > 0 ? `
                    <div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>Subtotal lista:</span><span>$${formatCurrency(sep.subtotal)}</span></div>
                    <div style="display:flex;justify-content:space-between;margin-bottom:4px;color:#28a745;font-weight:bold;"><span>Descuento:</span><span>-$${formatCurrency(sep.descuento)}</span></div>` : ''}
                    <div style="display:flex;justify-content:space-between;margin-bottom:6px;font-weight:bold;"><span>TOTAL PEDIDO:</span><span>$${formatCurrency(sep.total)}</span></div>
                    <div style="display:flex;justify-content:space-between;margin-bottom:6px;color:#28a745;font-weight:bold;"><span>TOTAL ABONADO:</span><span>$${formatCurrency(sep.total_abonado)}</span></div>
                    <div style="display:flex;justify-content:space-between;padding:8px;background:${parseFloat(sep.saldo_pendiente) > 0 ? '#fff3cd' : '#d4edda'};font-weight:bold;font-size:15px;border-radius:4px;">
                        <span>SALDO PENDIENTE:</span>
                        <span>$${formatCurrency(sep.saldo_pendiente)}</span>
                    </div>
                </div>
            </div>

            <div style="border-top: 2px solid #000; border-bottom: 2px solid #000; padding: 10px 12px; margin-top: 12px; background: #fafafa; font-size: 10.5px; white-space: pre-line; text-align: justify;">
                <div style="font-weight: bold; text-align: center; margin-bottom: 6px; font-size: 11.5px;">CONDICIONES DEL PEDIDO Y SEPARADO</div>
                ${escapeHtml(condicionesTexto)}
            </div>

            ${esEntregado ? `
            <div style="margin-top: 14px; padding: 10px 12px; background: #d4edda; border: 2px solid #28a745; border-radius: 6px; font-size: 12px; font-weight: bold; color: #155724; text-align: center;">
                ✅ ENTREGADO Y PAGADO ${sep.fecha_entrega_real ? '(' + formatDate(sep.fecha_entrega_real) + ')' : ''}<br>
                <span style="font-weight: normal; font-style: italic;">"${escapeHtml(CONFIG.clausulaEntregaFinal)}"</span>
            </div>` : ''}
        </div>
    `;
}

window.verComprobanteSeparado = async function (id) {
    try {
        showToast('Cargando comprobante...', 'info');
        const { sep, abonos } = await obtenerSeparadoYAbonos(id);
        if (!sep) {
            showToast('Comprobante no encontrado', 'error');
            return;
        }
        sepActualModal = sep;
        sepAbonosActualModal = abonos;

        let modal = document.getElementById('sepComprobanteModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'sepComprobanteModal';
            modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.7);display:flex;align-items:center;justify-content:center;z-index:10001;';
            modal.innerHTML = `
                <div style="background:#fff;max-width:850px;width:94%;max-height:92vh;overflow-y:auto;border-radius:8px;position:relative;">
                    <div style="position:sticky;top:0;background:#fff;padding:14px 18px;border-bottom:1px solid #ddd;display:flex;justify-content:space-between;align-items:center;">
                        <h2 style="margin:0;font-size:18px;">Comprobante de Separado / Pedido</h2>
                        <button onclick="document.getElementById('sepComprobanteModal').style.display='none'" style="background:transparent;border:none;font-size:24px;cursor:pointer;">×</button>
                    </div>
                    <div id="sepComprobanteBody" style="padding:14px;"></div>
                    <div style="padding:14px 18px;border-top:1px solid #ddd;display:flex;flex-wrap:wrap;gap:10px;justify-content:flex-end;">
                        <button onclick="enviarComprobanteSeparadoWhatsApp()" style="background:#25D366;color:#fff;padding:10px 18px;border:none;border-radius:4px;cursor:pointer;font-weight:600;">
                            <i class="fab fa-whatsapp"></i> Enviar por WhatsApp
                        </button>
                        <button onclick="imprimirComprobanteSeparado()" style="background:#007bff;color:#fff;padding:10px 18px;border:none;border-radius:4px;cursor:pointer;font-weight:600;">
                            <i class="fas fa-print"></i> Imprimir / Guardar PDF
                        </button>
                        <button onclick="document.getElementById('sepComprobanteModal').style.display='none'" style="background:#6c757d;color:#fff;padding:10px 18px;border:none;border-radius:4px;cursor:pointer;">
                            Cerrar
                        </button>
                    </div>
                </div>
            `;
            modal.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };
            document.body.appendChild(modal);
        }

        document.getElementById('sepComprobanteBody').innerHTML = construirHtmlComprobanteSeparado(sep, abonos);
        modal.style.display = 'flex';
    } catch (err) {
        console.error(err);
        showToast('Error cargando comprobante: ' + err.message, 'error');
    }
};

window.imprimirComprobanteSeparado = function () {
    if (!sepActualModal) return;
    const htmlBody = construirHtmlComprobanteSeparado(sepActualModal, sepAbonosActualModal);
    const w = window.open('', '_blank', 'width=900,height=700');
    w.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <title>Comprobante ${sepActualModal.numero_separado}</title>
            <style>
                @media print { .no-print { display: none !important; } }
                body { margin: 0; padding: 15px; background: #fff; }
            </style>
        </head>
        <body>
            <div class="no-print" style="text-align:center;margin-bottom:15px;">
                <button onclick="window.print()" style="padding:10px 20px;background:#007bff;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:14px;">🖨️ Imprimir / Guardar como PDF</button>
                <button onclick="window.close()" style="padding:10px 20px;background:#6c757d;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:14px;margin-left:8px;">Cerrar</button>
            </div>
            ${htmlBody}
        </body>
        </html>
    `);
    w.document.close();
};

window.enviarComprobanteSeparadoWhatsApp = async function (id = null, tipoMensaje = 'creacion') {
    try {
        let sep = sepActualModal;
        if (id) {
            const data = await obtenerSeparadoYAbonos(id);
            sep = data.sep;
        }
        if (!sep) {
            showToast('No hay comprobante seleccionado', 'error');
            return;
        }

        let items = sep.items || [];
        if (typeof items === 'string') {
            try { items = JSON.parse(items); } catch (e) { items = []; }
        }

        const listaItems = items.map(it => {
            const det = it.color_detalles ? ` [${it.color_detalles}]` : '';
            const talla = it.talla ? ` (Talla/Med: ${it.talla})` : '';
            return `• ${it.cantidad || 1}x ${it.nombre}${talla}${det} — $${formatCurrency(it.subtotal || 0)}`;
        }).join('\n');

        const fechaLim = sepFormatDateOnly(sep.fecha_limite_pago);
        let msg = '';

        if (tipoMensaje === 'listo') {
            msg = `Hola *${sep.cliente_nombre}* 👋, ¡excelentes noticias desde *${CONFIG.nombreEmpresa}*!\n\n`;
            msg += `Tu pedido *#${sep.numero_separado}* ya está *LISTO PARA ENTREGA* 🎉\n`;
            msg += `────────────────────\n`;
            msg += `${listaItems}\n`;
            msg += `────────────────────\n`;
            msg += `Total: $${formatCurrency(sep.total)}\n`;
            msg += `Abonado: $${formatCurrency(sep.total_abonado)}\n`;
            msg += `*Saldo pendiente: $${formatCurrency(sep.saldo_pendiente)}*\n`;
            msg += `Fecha límite de retiro/pago: ${fechaLim}\n\n`;
            msg += `Te esperamos en ${CONFIG.direccion} 💖`;
        } else if (tipoMensaje === 'entregado' || sep.estado === 'entregado') {
            msg = `✅ *RECIBO FINAL DE ENTREGA - ${CONFIG.nombreEmpresa}*\n`;
            msg += `*Comprobante #:* ${sep.numero_separado}\n`;
            msg += `*Cliente:* ${sep.cliente_nombre}\n`;
            msg += `*Estado:* ENTREGADO Y PAGADO\n`;
            msg += `────────────────────\n`;
            msg += `${listaItems}\n`;
            msg += `────────────────────\n`;
            msg += `*TOTAL PAGADO: $${formatCurrency(sep.total)}*\n`;
            msg += `Saldo pendiente: $0\n\n`;
            msg += `_${CONFIG.clausulaEntregaFinal}_\n\n`;
            msg += `¡Gracias por elegir *${CONFIG.nombreEmpresa}*! 💖\n${CONFIG.website}`;
        } else {
            // Mensaje exacto solicitado por el usuario para aprobación legal con el abono
            msg = `Hola ${sep.cliente_nombre}, te comparto el comprobante #${sep.numero_separado} de tu pedido. Como revisamos en el local, con tu abono queda aprobado para fabricación exactamente con estas especificaciones.\n\n`;
            msg += `🧾 *${CONFIG.nombreEmpresa}* (NIT ${CONFIG.nit})\n`;
            msg += `────────────────────\n`;
            msg += `*Detalle:*\n${listaItems}\n`;
            if (sep.observaciones) msg += `*Notas:* ${sep.observaciones}\n`;
            msg += `────────────────────\n`;
            msg += `Total: $${formatCurrency(sep.total)}\n`;
            msg += `Abonado: $${formatCurrency(sep.total_abonado)}\n`;
            msg += `*Saldo pendiente: $${formatCurrency(sep.saldo_pendiente)}*\n`;
            if (sep.fecha_entrega) msg += `Fecha est. entrega: ${sepFormatDateOnly(sep.fecha_entrega)}\n`;
            msg += `Plazo máx. de pago: ${fechaLim}\n`;
            msg += `────────────────────\n`;
            msg += `_Sujeto a condiciones del comprobante (Art. 47 Ley 1480/2011, Art. 866 C. Co., Ley 527/1999)._\n`;
            msg += `${CONFIG.website}`;
        }

        let phone = (sep.cliente_telefono || '').replace(/\D/g, '');
        if (!phone) {
            const p = prompt('El cliente no tiene teléfono registrado.\nIngresa el WhatsApp (ej. 3161234567) o deja vacío para elegir contacto:');
            if (p === null) return;
            phone = p.replace(/\D/g, '');
        }
        if (phone.length === 10 && phone.startsWith('3')) {
            phone = '57' + phone;
        }

        const url = phone
            ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
            : `https://wa.me/?text=${encodeURIComponent(msg)}`;
        window.open(url, '_blank');
    } catch (err) {
        console.error(err);
        showToast('Error abriendo WhatsApp', 'error');
    }
};

window.inicializarModuloSeparados = inicializarModuloSeparados;
window.cargarSeparados = cargarSeparados;
