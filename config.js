// ==========================================
// CONFIGURACIÓN CENTRALIZADA
// MumiNita - Sistema de Facturación
// ==========================================

// Credenciales y URLs de Supabase
const CONFIG = {
    // Supabase
    supabaseUrl: 'https://dsywgpgavmwbqwnyscne.supabase.co',
    supabaseAnonKey: 'sb_publishable_DYaKStQLVYEvnCYx5TxFRg_WPDb3ugV',

    // Cloudinary (Almacenamiento de imágenes - Unsigned Upload)
    cloudinary: {
        cloudName: 'h5n5s0eq',
        uploadPreset: 'muminita',
        folder: 'muminita/productos'
    },
    
     // Configuración de facturación
    iva: 0, // Porcentaje de IVA (0% = sin IVA)
    nit: '1113660486-8',
    nombreEmpresa: 'MUMINITA',
    subtituloEmpresa: 'Tienda de Ropa Infantil',
    direccion: 'C.C. La 26, Carrera 26 #30-25 Local 2, Palmira',
    telefono: '316 254 5794',
    email: 'muminita-0405@hotmail.com',
    website: 'https://muminita.vercel.app/',
    
    // Paginación
    itemsPorPagina: 20,
    
    // Límites de validación
    cantidadMinima: 1,
    cantidadMaxima: 999,
    montoMinimo: 100,
    
    // Almacenamiento local
    storageKey: 'muminita_factura_draft',
    storageKeyAuditoria: 'muminita_auditoria',

    // Condiciones legales para Separados y Órdenes de Pedido
    condicionesSeparado: `1. CONFECCIÓN EXACTA: La prenda se elabora estrictamente según las especificaciones descritas arriba (talla, color, diseño y medidas). Por tratarse de bienes personalizados o sobre medidas, una vez realizado el abono NO se aceptan cambios ni devoluciones de dinero por retracto (Art. 47, Ley 1480 de 2011).

2. PLAZO Y SALDO: El saldo pendiente debe cancelarse a más tardar el [FECHA_LIMITE_PAGO]. Vencido este plazo (o pasados 15 días calendario tras notificar que la prenda está lista sin ser retirada), el taller podrá disponer de la prenda y retener el abono a título de indemnización por materiales y mano de obra (Art. 866, Código de Comercio).

3. ACEPTACIÓN: El cliente declara haber verificado los datos de este comprobante en caja/pantalla. El pago del abono o la recepción de este documento constituye aceptación plena y vinculante de estas condiciones (Ley 527 de 1999).`,

    clausulaEntregaFinal: 'Prenda revisada y entregada a entera satisfacción del cliente. Una vez retirada del establecimiento no se aceptan reclamos por modificaciones de diseño o talla.'
};

// Función para formatear moneda
function formatCurrency(num) {
    return parseInt(num || 0).toLocaleString('es-CO');
}

// Función para formatear fecha
function formatDate(date) {
    return new Date(date).toLocaleString('es-CO', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    });
}

// Sistema de notificaciones reemplazando alerts
function showNotification(message, type = 'info', duration = 3000) {
    const toast = document.getElementById('toast');
    if (!toast) {
        console.log(`[${type.toUpperCase()}] ${message}`);
        return;
    }
    
    toast.textContent = message;
    toast.className = `toast show ${type}`;
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, duration);
}

// Alias para compatibilidad con código existente
function showToast(message, type) {
    showNotification(message, type || 'success');
}

// Guardar en auditoría
function registrarAuditoria(accion, detalles = {}) {
    if (!window.currentUser) return;
    
    const registro = {
        timestamp: new Date().toISOString(),
        usuario: window.currentUser.email,
        accion: accion,
        detalles: detalles
    };
    
    try {
        let auditoria = JSON.parse(localStorage.getItem(CONFIG.storageKeyAuditoria)) || [];
        auditoria.push(registro);
        // Mantener últimos 100 registros
        auditoria = auditoria.slice(-100);
        localStorage.setItem(CONFIG.storageKeyAuditoria, JSON.stringify(auditoria));
    } catch (e) {
        console.error('Error registrando auditoría:', e);
    }
}