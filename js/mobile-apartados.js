/* ═══════════════════════════════════════════════════════════════════
   APARTADOS · interfaz de celular
   No reimplementa nada: arma la interfaz y le pasa el trabajo a las
   funciones que ya existen (createManualLayaway, confirmLayawayPayment,
   completeLayaway, sendLayawayImage). Así la lógica de datos y el
   sincronizado con Firebase quedan intactos.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
    'use strict';

    var movil = window.matchMedia('(max-width: 768px)');
    var raiz = null, datos = [], filtro = '', mirador = null, actual = null;

    function $(id) { return document.getElementById(id); }
    function esc(t) { return (typeof escapeHtml === 'function') ? escapeHtml(String(t == null ? '' : t)) : String(t == null ? '' : t); }
    function money(n) { return (typeof formatCurrency === 'function') ? formatCurrency(n) : '$' + Number(n || 0).toFixed(2); }
    function fecha(d) { return (typeof formatDateTime === 'function') ? formatDateTime(d) : String(d || ''); }
    function aviso(t, k) { if (typeof showToast === 'function') showToast(t, k || 'info'); }

    /* ───────────────────────── armado ───────────────────────── */

    function armar() {
        if (raiz || !movil.matches) return;
        var pagina = $('page-layaways');
        if (!pagina) return;

        raiz = document.createElement('div');
        raiz.id = 'm-apt';
        raiz.innerHTML = [
            '<div class="m-top" id="m-top">',
            '  <button class="m-redondo m-menu" id="m-b-menu" aria-label="Menú"><span><i></i><i></i><i></i></span></button>',
            '  <h1>Apartados</h1>',
            '  <button class="m-redondo" id="m-b-busca" aria-label="Buscar">🔍</button>',
            '  <button class="m-redondo" id="m-b-nuevo" aria-label="Nuevo apartado">＋</button>',
            '</div>',
            '<div class="m-busca" id="m-busca"><input type="search" id="m-q" placeholder="Buscar por nombre o teléfono…" autocomplete="off"></div>',
            '<div class="m-hero" id="m-hero">',
            '  <div class="et">Saldo por cobrar</div>',
            '  <div class="cifra" id="m-saldo">$0.00</div>',
            '  <div class="sub">',
            '    <div>Pendientes<b id="m-n-pend">0</b></div>',
            '    <div>Cobrado<b id="m-n-abon">$0.00</b></div>',
            '    <div>Apartados<b id="m-n-tot">0</b></div>',
            '  </div>',
            '</div>',
            '<div class="m-acts">',
            '  <button class="m-act primaria" id="m-a-nuevo"><span class="ic">＋</span>Nuevo</button>',
            '  <button class="m-act filtro" id="m-a-pend" aria-pressed="false"><span class="ic">◷</span>Pendientes</button>',
            '  <button class="m-act filtro" id="m-a-todos" aria-pressed="false"><span class="ic">▦</span>Todos</button>',
            '</div>',
            '<div class="m-tit" id="m-tit">Pendientes</div>',
            '<div class="m-list" id="m-list"></div>'
        ].join('');
        pagina.appendChild(raiz);

        hojas();
        eventos();
        observador();
    }

    function hojas() {
        var v = document.createElement('div');
        v.className = 'm-velo'; v.id = 'm-velo';
        document.body.appendChild(v);

        ['detalle', 'abono', 'nuevo', 'borrar', 'productos'].forEach(function (n) {
            var h = document.createElement('div');
            h.className = 'm-hoja'; h.id = 'm-h-' + n;
            document.body.appendChild(h);
        });
    }

    /* ───────────────────── abrir y cerrar hojas ───────────────────── */

    function abrir(n) {
        // solo una hoja a la vez: encimadas se ven desordenadas
        ['detalle', 'abono', 'nuevo', 'borrar'].forEach(function (o) {
            if (o !== n) $('m-h-' + o).classList.remove('abierta');
        });
        $('m-velo').classList.add('abierto');
        $('m-h-' + n).classList.add('abierta');
        document.body.style.overflow = 'hidden';
        document.body.classList.add('m-hoja-abierta');
    }
    function cerrar() {
        $('m-velo').classList.remove('abierto');
        ['detalle', 'abono', 'nuevo', 'borrar', 'productos'].forEach(function (n) { $('m-h-' + n).classList.remove('abierta'); });
        document.body.style.overflow = '';
        document.body.classList.remove('m-hoja-abierta');
    }

    /* ───────────────────────── datos ───────────────────────── */

    var verPendientes = true;

    async function cargar() {
        if (!raiz) return;
        try {
            datos = await db.getAllLayaways();
        } catch (e) { console.error('apartados móvil:', e); datos = []; }

        datos.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
        pintarResumen();
        pintarLista();
    }

    function abonado(l) {
        return (l.payments || []).reduce(function (s, p) { return s + Number(p.amount || 0); }, 0);
    }

    function pintarResumen() {
        var pend = datos.filter(function (l) { return l.status === 'pending'; });
        var saldo = pend.reduce(function (s, l) { return s + Number(l.pendingAmount || 0); }, 0);
        var cobrado = datos.reduce(function (s, l) { return s + abonado(l); }, 0);
        $('m-saldo').textContent = money(saldo);
        $('m-n-pend').textContent = pend.length;
        $('m-n-abon').textContent = money(cobrado);
        $('m-n-tot').textContent = datos.length;
    }

    function pintarLista() {
        var lista = $('m-list');
        var q = filtro.trim().toLowerCase();
        var ver = datos.filter(function (l) {
            if (verPendientes && l.status !== 'pending') return false;
            if (!q) return true;
            return String(l.customerName || '').toLowerCase().indexOf(q) >= 0 ||
                   String(l.customerPhone || '').indexOf(q) >= 0;
        });

        $('m-tit').textContent = q ? (ver.length + ' resultado' + (ver.length === 1 ? '' : 's'))
                                   : (verPendientes ? 'Pendientes' : 'Todos');

        // Que se vea cual filtro esta puesto: antes los dos botones se veian igual
        // y no habia forma de saber si la lista traia todos o solo los pendientes.
        var bp = $('m-a-pend'), bt = $('m-a-todos');
        if (bp && bt) {
            bp.classList.toggle('activo', verPendientes);
            bt.classList.toggle('activo', !verPendientes);
            bp.setAttribute('aria-pressed', verPendientes ? 'true' : 'false');
            bt.setAttribute('aria-pressed', verPendientes ? 'false' : 'true');
        }

        if (!ver.length) {
            lista.innerHTML = '<div class="m-vacio"><div class="ic">📋</div>' +
                (q ? 'No se encontró ningún apartado' : 'Todavía no hay apartados') + '</div>';
            return;
        }

        lista.innerHTML = ver.map(function (l) {
            var ab = abonado(l), tot = Number(l.total || 0);
            var pct = tot > 0 ? Math.min(100, Math.round(ab / tot * 100)) : 0;
            var done = l.status !== 'pending';
            var cic = (typeof cicloPago === 'function') ? cicloPago(l) : null;
            return '<div class="m-card ' + (done ? 'completed' : 'pending') + '"' +
                   (cic ? ' data-ciclo="' + cic.estado + '"' : '') + ' data-id="' + l.id + '">' +
                '<div class="fila">' +
                  '<div style="flex:1;min-width:0">' +
                    '<div class="nom">' + esc(l.customerName) + '</div>' +
                    '<div class="tel">' + esc(l.customerPhone || 'Sin teléfono') + ' · ' + (l.items || []).length + ' prod.</div>' +
                  '</div>' +
                  '<span class="m-pill ' + (done ? 'completed' : 'pendiente') + '">' + (done ? 'Liquidado' : 'Pendiente') + '</span>' +
                '</div>' +
                '<div class="m-barra"><i data-pct="' + pct + '"></i></div>' +
                (cic ? '<div class="m-ciclo e-' + cic.estado + '">' + esc(textoCiclo(cic)) + '</div>' : '') +
                '<div class="m-nums">' +
                  '<div class="m-num"><span>Total</span><b>' + money(tot) + '</b></div>' +
                  '<div class="m-num"><span>Abonado</span><b>' + money(ab) + '</b></div>' +
                  '<div class="m-num deuda"><span>' + (done ? 'Saldo' : 'Le falta') + '</span><b>' + money(l.pendingAmount || 0) + '</b></div>' +
                '</div>' +
              '</div>';
        }).join('');

        Array.prototype.forEach.call(lista.querySelectorAll('.m-card'), function (c, i) {
            c.style.transitionDelay = Math.min(i, 8) * 55 + 'ms';
            c.addEventListener('click', function () { verDetalle(c.dataset.id); });
            if (mirador) mirador.observe(c);
        });
        if (raiz && raiz.__rescate) raiz.__rescate();
    }

    /* ─────────────── scroll trigger: aparecer al entrar ─────────────── */

    function observador() {
        if (!('IntersectionObserver' in window)) return;
        mirador = new IntersectionObserver(function (entradas) {
            entradas.forEach(function (e) {
                if (!e.isIntersecting) return;
                e.target.classList.add('visible');
                var b = e.target.querySelector('.m-barra i');
                if (b) setTimeout(function () { b.style.width = b.dataset.pct + '%'; }, 90);
                mirador.unobserve(e.target);
            });
        }, { rootMargin: '0px 0px -2% 0px', threshold: 0.06 });

        /* Red de seguridad: con un scroll rápido el observador no alcanza a
           disparar y quedaban tarjetas invisibles, o sea huecos negros.
           Al parar de hacer scroll se revela todo lo que esté en pantalla. */
        var tRevelar, tRescate;
        /* red final: pase lo que pase, ninguna tarjeta se queda invisible */
        function rescate() {
            raiz.querySelectorAll('.m-card:not(.visible)').forEach(function (c) {
                c.style.transitionDelay = '0ms';
                c.classList.add('visible');
                var b = c.querySelector('.m-barra i');
                if (b) b.style.width = b.dataset.pct + '%';
            });
        }
        /* igual que en el tema: el rescate no se pospone */
        function programarRescate() {
            if (tRescate) return;
            tRescate = setTimeout(function () { tRescate = null; rescate(); }, 1800);
        }
        raiz.__rescate = programarRescate;

        function revelarVisibles() {
            var alto = window.innerHeight;
            raiz.querySelectorAll('.m-card:not(.visible)').forEach(function (c) {
                var r = c.getBoundingClientRect();
                if (r.bottom > -40 && r.top < alto + 40) {
                    c.style.transitionDelay = '0ms';
                    c.classList.add('visible');
                    var b = c.querySelector('.m-barra i');
                    if (b) b.style.width = b.dataset.pct + '%';
                }
            });
        }

        raiz.addEventListener('scroll', function () {
            clearTimeout(tRevelar);
            tRevelar = setTimeout(revelarVisibles, 130);
            programarRescate();
            var y = raiz.scrollTop;
            $('m-top').classList.toggle('solida', y > 16);
            raiz.style.setProperty('--brillo', (-y * 0.32) + 'px');
            var h = $('m-hero');
            if (h) {
                var k = Math.max(0, 1 - y / 420);
                h.style.transform = 'scale(' + (0.93 + 0.07 * k) + ')';
                h.style.opacity = String(0.25 + 0.75 * k);
            }
        }, { passive: true });
    }

    /* ───────────────────── detalle del apartado ───────────────────── */

    async function verDetalle(id) {
        // el id puede ser numero (creado aqui) o texto 'local_...' (venido de Firebase)
        var l = datos.filter(function (x) { return String(x.id) === String(id); })[0];
        if (!l) return;
        actual = l;
        if (typeof state !== 'undefined') state.currentLayaway = l;   // lo que leen las funciones de la app

        var ab = abonado(l), pend = Number(l.pendingAmount || 0);
        var prods = (l.items || []).map(function (it) {
            return '<div class="m-ren"><div class="d">' + esc(it.name) +
                (Number(it.quantity) > 1 ? '<small>' + it.quantity + ' × ' + money(it.price) + '</small>' : '') +
                '</div><div class="v">' + money(it.subtotal != null ? it.subtotal : it.price * it.quantity) + '</div></div>';
        }).join('') || '<div class="m-ren"><div class="d">Sin productos</div></div>';

        var abonos = (l.payments || []).map(function (p) {
            return '<div class="m-ren abono"><div class="d">' + esc(fecha(p.date)) +
                '<small>' + esc(p.paymentMethod || '') + '</small></div><div class="v">+' + money(p.amount) + '</div></div>';
        }).join('') || '<div class="m-ren"><div class="d" style="color:rgba(255,255,255,.35)">Todavía no hay abonos</div></div>';

        $('m-h-detalle').innerHTML =
            '<div class="m-asa"><i></i></div>' +
            '<header><div class="tx"><h3>' + esc(l.customerName) + '</h3>' +
              '<p>' + esc(l.customerPhone || 'Sin teléfono') + ' · ' + esc(fecha(l.date)) + '</p></div>' +
              '<button class="m-redondo" data-cerrar>✕</button></header>' +
            '<div class="m-cuerpo">' +
              '<div class="m-saldo"><div class="et">' + (pend > 0 ? 'Le falta por pagar' : 'Apartado liquidado') + '</div>' +
                '<div class="cf">' + money(pend > 0 ? pend : l.total) + '</div></div>' +
              (function () {
                  var c = (typeof cicloPago === 'function') ? cicloPago(l) : null;
                  if (!c) return '';
                  return '<div class="m-aviso e-' + c.estado + '">' +
                           '<div class="t">' + esc(textoCiclo(c)) + '</div>' +
                           '<div class="s">' + (c.huboAbono ? 'Último abono el ' : 'Apartado el ') + esc(fechaCorta(c.base)) + '</div>' +
                           '<button class="m-btn oro" id="m-d-recordar">Mandar recordatorio</button>' +
                         '</div>';
              })() +
              '<div class="m-resumen"><div><span>Total</span><span>' + money(l.total) + '</span></div>' +
                '<div><span>Abonado</span><span>' + money(ab) + '</span></div></div>' +
              '<div class="m-sec">Productos</div>' + prods +
              '<div class="m-sec">Abonos</div>' + abonos +
            '</div>' +
            '<div class="m-pie">' +
              '<button class="m-btn chico" id="m-d-img" aria-label="Mandar por WhatsApp">📲</button>' +
              '<button class="m-btn chico" id="m-d-prod" aria-label="Agregar productos">＋</button>' +
              (pend > 0
                ? '<button class="m-btn borrar" id="m-d-borrar" aria-label="Borrar apartado">🗑</button>' +
                  '<button class="m-btn" id="m-d-liq">Liquidar</button><button class="m-btn oro" id="m-d-abonar">Abonar</button>'
                : '<button class="m-btn oro" data-cerrar style="flex:1">Cerrar</button>') +
            '</div>';

        $('m-h-detalle').querySelectorAll('[data-cerrar]').forEach(function (b) { b.onclick = cerrar; });
        var bi = $('m-d-img'); if (bi) bi.onclick = function () { if (typeof sendLayawayImage === 'function') sendLayawayImage(); };
        var br = $('m-d-recordar'); if (br) br.onclick = function () {
            if (typeof sendLayawayImage === 'function') sendLayawayImage({ recordatorio: true });
        };
        var ba = $('m-d-abonar'); if (ba) ba.onclick = function () { hojaAbono(l); };
        var bb = $('m-d-borrar'); if (bb) bb.onclick = function () { hojaBorrar(l); };
        var bp = $('m-d-prod'); if (bp) bp.onclick = function () { hojaProductos(l); };
        var bl = $('m-d-liq'); if (bl) bl.onclick = async function () {
            if (typeof completeLayaway !== 'function') return;
            await completeLayaway();
            if (typeof closeAllModals === 'function') closeAllModals();
            cerrar(); await cargar();
        };

        abrir('detalle');
    }

    /* ───────────────────────── abonar ───────────────────────── */

    function hojaAbono(l) {
        var pend = Number(l.pendingAmount || 0);
        var sugeridos = [50, 100, 200, 500].filter(function (n) { return n < pend; });
        sugeridos.push(pend);

        $('m-h-abono').innerHTML =
            '<div class="m-asa"><i></i></div>' +
            '<header><div class="tx"><h3>Agregar abono</h3><p>' + esc(l.customerName) + '</p></div>' +
              '<button class="m-redondo" data-cerrar>✕</button></header>' +
            '<div class="m-cuerpo">' +
              '<div class="m-saldo"><div class="et">Le falta por pagar</div><div class="cf">' + money(pend) + '</div></div>' +
              '<div class="m-campo"><label>¿Cuánto abona?</label>' +
                '<input type="number" id="m-ab-monto" inputmode="decimal" min="0" step="0.01" placeholder="0.00"></div>' +
              '<div class="m-sug">' + sugeridos.map(function (n, i) {
                  return '<button data-m="' + n + '">' + (i === sugeridos.length - 1 ? 'Todo · ' : '') + money(n) + '</button>';
              }).join('') + '</div>' +
              '<div class="m-campo"><label>Forma de pago</label>' +
                '<select id="m-ab-metodo"><option value="efectivo">Efectivo</option>' +
                '<option value="tarjeta">Tarjeta</option><option value="transferencia">Transferencia</option></select></div>' +
            '</div>' +
            '<div class="m-pie"><button class="m-btn" data-cerrar>Cancelar</button>' +
              '<button class="m-btn oro" id="m-ab-ok" disabled>Registrar abono</button></div>';

        var inp = $('m-ab-monto'), ok = $('m-ab-ok');
        function revisa() {
            var v = parseFloat(inp.value) || 0;
            ok.disabled = !(v > 0 && v <= pend + 0.001);
        }
        inp.oninput = function () {
            revisa();
            $('m-h-abono').querySelectorAll('.m-sug button').forEach(function (b) {
                b.classList.toggle('on', parseFloat(b.dataset.m) === parseFloat(inp.value));
            });
        };
        $('m-h-abono').querySelectorAll('.m-sug button').forEach(function (b) {
            b.onclick = function () { inp.value = b.dataset.m; inp.oninput(); };
        });
        $('m-h-abono').querySelectorAll('[data-cerrar]').forEach(function (b) {
            b.onclick = function () { verDetalle(l.id); };
        });

        ok.onclick = async function () {
            // se le pasa el trabajo a la función de siempre, por sus campos
            $('payment-amount').value = inp.value;
            $('payment-method-select').value = $('m-ab-metodo').value;
            if (typeof state !== 'undefined') state.currentLayaway = l;
            ok.disabled = true; ok.textContent = 'Guardando…';
            try { await confirmLayawayPayment(); } catch (e) { console.error(e); }
            if (typeof closeAllModals === 'function') closeAllModals();
            cerrar(); await cargar();
        };

        abrir('abono');
    }

    /* ──────────────── agregar productos a la cuenta ──────────────── */
    // Lo que faltaba: una clienta con cuenta abierta que se lleva algo mas.
    // En la compu si se podia; en el celular no habia por donde.

    function hojaProductos(l) {
        var ab = abonado(l);

        function fila(i) {
            return '<div class="m-prod" data-i="' + i + '">' +
                     '<div class="m-campo"><label>¿Qué se llevó?</label>' +
                       '<input type="text" class="p-nom" placeholder="Nombre de la prenda"></div>' +
                     '<div class="m-fila2">' +
                       '<div class="m-campo"><label>Precio</label>' +
                         '<input type="number" class="p-pre" inputmode="decimal" min="0" step="0.01" placeholder="0.00"></div>' +
                       '<div class="m-campo"><label>Cantidad</label>' +
                         '<input type="number" class="p-can" inputmode="numeric" min="1" step="1" value="1"></div>' +
                     '</div>' +
                     (i > 0 ? '<button class="quitar" data-quitar="' + i + '">✕</button>' : '') +
                   '</div>';
        }

        $('m-h-productos').innerHTML =
            '<div class="m-asa"><i></i></div>' +
            '<header><div class="tx"><h3>Agregar a la cuenta</h3><p>' + esc(l.customerName) + '</p></div>' +
              '<button class="m-redondo" data-cerrar>✕</button></header>' +
            '<div class="m-cuerpo">' +
              '<div class="m-resumen">' +
                '<div><span>Debe ahora</span><span>' + money(Number(l.pendingAmount || 0)) + '</span></div>' +
                '<div><span>Quedará debiendo</span><span id="m-p-nuevo">' + money(Number(l.pendingAmount || 0)) + '</span></div>' +
              '</div>' +
              '<div class="m-error" id="m-p-err" hidden></div>' +
              '<div id="m-p-lista">' + fila(0) + '</div>' +
              '<button class="m-mas" id="m-p-mas">＋ Agregar otro producto</button>' +
            '</div>' +
            '<div class="m-pie"><button class="m-btn" data-cerrar>Cancelar</button>' +
              '<button class="m-btn oro" id="m-p-ok">Agregar a la cuenta</button></div>';

        var n = 1;
        var hoja = $('m-h-productos');

        function leer() {
            var items = [];
            hoja.querySelectorAll('.m-prod').forEach(function (f) {
                items.push({
                    nombre: f.querySelector('.p-nom').value.trim(),
                    precio: parseFloat(f.querySelector('.p-pre').value) || 0,
                    cant: parseInt(f.querySelector('.p-can').value, 10) || 0
                });
            });
            return items;
        }

        function recalcula() {
            var suma = 0;
            leer().forEach(function (it) { suma += it.precio * it.cant; });
            $('m-p-nuevo').textContent = money(Number(l.pendingAmount || 0) + suma);
            var e = $('m-p-err'); if (e) e.hidden = true;
        }

        function queFalta() {
            var items = leer();
            var llenos = items.filter(function (it) { return it.nombre || it.precio > 0; });
            if (!llenos.length) return 'Escribe al menos un producto con su precio.';
            for (var i = 0; i < items.length; i++) {
                var it = items[i];
                if (!it.nombre && !it.precio && !items.length) continue;
                if (!it.nombre) return 'Al producto ' + (i + 1) + ' le falta el nombre.';
                if (!(it.precio > 0)) return 'Al producto ' + (i + 1) + ' le falta el precio.';
                if (!(it.cant > 0)) return 'La cantidad del producto ' + (i + 1) + ' tiene que ser 1 o más.';
            }
            return '';
        }

        function engancha() {
            hoja.querySelectorAll('.m-prod input').forEach(function (i) { i.oninput = recalcula; });
            hoja.querySelectorAll('[data-quitar]').forEach(function (b) {
                b.onclick = function () {
                    var f = b.closest('.m-prod');
                    if (f) { f.remove(); recalcula(); }
                };
            });
        }
        engancha();

        $('m-p-mas').onclick = function () {
            $('m-p-lista').insertAdjacentHTML('beforeend', fila(n++));
            engancha();
            var ult = hoja.querySelectorAll('.m-prod .p-nom');
            if (ult.length) ult[ult.length - 1].focus();
        };

        hoja.querySelectorAll('[data-cerrar]').forEach(function (b) {
            b.onclick = function () { verDetalle(l.id); };
        });

        $('m-p-ok').onclick = async function () {
            var falta = queFalta();
            if (falta) {
                var e = $('m-p-err');
                if (e) { e.textContent = falta; e.hidden = false; e.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
                return;   // la hoja NO se cierra: no se pierde lo escrito
            }
            // se le pasa el trabajo a la función de siempre, por los campos de la compu
            var cont = $('add-products-layaway-container');
            if (!cont || typeof confirmAddProductsToLayaway !== 'function') {
                var e2 = $('m-p-err');
                if (e2) { e2.textContent = 'No se pudo abrir el formulario. Recarga la app.'; e2.hidden = false; }
                return;
            }
            cont.innerHTML = '';
            leer().forEach(function (it) {
                if (!it.nombre) return;
                var d = document.createElement('div');
                d.className = 'manual-product-row';
                d.innerHTML = '<input class="add-product-name" value="' + esc(it.nombre) + '">' +
                              '<input class="add-product-upc" value="">' +
                              '<input class="add-product-price" value="' + it.precio + '">' +
                              '<input class="add-product-quantity" value="' + it.cant + '">';
                cont.appendChild(d);
            });
            if (typeof state !== 'undefined') state.currentLayaway = l;

            var ok = $('m-p-ok');
            ok.disabled = true; ok.textContent = 'Guardando…';

            // la propia función dice si guardó; no se adivina releyendo la base,
            // porque la sincronización podía contestar tarde y marcaba error de más
            var guardo = false;
            try {
                guardo = (await confirmAddProductsToLayaway()) === true;
            } catch (err) {
                console.error(err);
                guardo = false;
            }
            if (typeof closeAllModals === 'function') closeAllModals();

            if (guardo) {
                cerrar(); await cargar();
            } else {
                ok.disabled = false; ok.textContent = 'Agregar a la cuenta';
                var e4 = $('m-p-err');
                if (e4) { e4.textContent = 'No se pudo guardar. No se borró nada de lo que escribiste; vuelve a tocar el botón.'; e4.hidden = false; }
            }
        };

        abrir('productos');
    }

    /* ───────────────────── borrar deslizando ───────────────────── */

    function hojaBorrar(l) {
        var pend = Number(l.pendingAmount || 0);
        var ab = abonado(l);

        $('m-h-borrar').innerHTML =
            '<div class="m-asa"><i></i></div>' +
            '<header><div class="tx"><h3>Borrar apartado</h3><p>' + esc(l.customerName) + '</p></div>' +
              '<button class="m-redondo" data-cerrar>✕</button></header>' +
            '<div class="m-cuerpo">' +
              '<div class="m-deuda"><div class="et">Deuda que se elimina</div>' +
                '<div class="cf">' + money(pend) + '</div></div>' +
              '<div class="m-aviso">' +
                '<div class="t">Esto no se puede deshacer</div>' +
                '<p>Se borra el apartado de <b>' + esc(l.customerName) + '</b> y con él <b>la deuda de ' + money(pend) + '</b>: deja de contar en el saldo por cobrar.</p>' +
                '<p>Los <b>' + (l.items || []).length + ' producto(s)</b> regresan al inventario.</p>' +
                (ab > 0 ? '<p>Ojo: ya tiene <b>' + money(ab) + '</b> abonado(s). Ese registro también se borra.</p>' : '') +
              '</div>' +
              '<div class="m-desliza" id="m-dz">' +
                '<div class="relleno"></div>' +
                '<div class="leyenda">Desliza para borrar  →</div>' +
                '<div class="pulgar" id="m-dz-p">🗑</div>' +
              '</div>' +
              '<div class="m-nota">Suelta antes del final para cancelar</div>' +
            '</div>' +
            '<div class="m-pie"><button class="m-btn" data-cerrar style="flex:1">Mejor no</button></div>';

        $('m-h-borrar').querySelectorAll('[data-cerrar]').forEach(function (b) {
            b.onclick = function () { verDetalle(l.id); };
        });

        armarDeslizador(function () { borrarDeVerdad(l); });
        abrir('borrar');
    }

    function armarDeslizador(alCompletar) {
        var pista = $('m-dz'), pulgar = $('m-dz-p');
        var relleno = pista.querySelector('.relleno');
        var x0 = null, maxX = 0, hecho = false;

        function ancho() { return pista.clientWidth - 62; }

        function mover(x) {
            var d = Math.max(0, Math.min(ancho(), x));
            pulgar.style.transform = 'translateX(' + d + 'px)';
            relleno.style.width = (62 + d) + 'px';
            var listo = d >= ancho() - 4;
            pista.classList.toggle('listo', listo);
            return listo;
        }
        function volver() {
            pista.classList.remove('arrastrando');
            pulgar.style.transform = ''; relleno.style.width = '';
            pista.classList.remove('listo');
        }

        function inicio(e) {
            if (hecho) return;
            x0 = (e.touches ? e.touches[0].clientX : e.clientX);
            maxX = 0;
            pista.classList.add('arrastrando');
        }
        function arrastre(e) {
            if (x0 == null || hecho) return;
            var x = (e.touches ? e.touches[0].clientX : e.clientX) - x0;
            maxX = Math.max(maxX, x);
            mover(x);
            if (e.cancelable) e.preventDefault();
        }
        function fin() {
            if (x0 == null || hecho) return;
            var completo = maxX >= ancho() - 4;
            x0 = null;
            if (completo) {
                hecho = true;
                pista.classList.remove('arrastrando');
                mover(ancho());
                pista.querySelector('.leyenda').textContent = 'Borrando…';
                alCompletar();
            } else {
                volver();
            }
        }

        pulgar.addEventListener('touchstart', inicio, { passive: true });
        pulgar.addEventListener('touchmove', arrastre, { passive: false });
        pulgar.addEventListener('touchend', fin);
        pulgar.addEventListener('touchcancel', fin);
        pulgar.addEventListener('mousedown', function (e) { inicio(e); e.preventDefault(); });
        window.addEventListener('mousemove', arrastre);
        window.addEventListener('mouseup', fin);
    }

    async function borrarDeVerdad(l) {
        if (typeof state !== 'undefined') state.currentLayaway = l;

        // deleteLayaway() pregunta dos veces con las ventanitas del sistema.
        // Deslizar YA fue la confirmación, así que se silencian solo durante
        // la llamada; todo lo demás (base, Firebase, devolver el inventario)
        // lo sigue haciendo la función de siempre.
        var original = window.confirm;
        window.confirm = function () { return true; };
        try {
            await deleteLayaway();
        } catch (e) {
            console.error('no se pudo borrar:', e);
            aviso('No se pudo borrar el apartado', 'error');
        } finally {
            window.confirm = original;
        }

        if (typeof closeAllModals === 'function') closeAllModals();
        cerrar();
        await cargar();
    }

    /* ───────────────────── apartado nuevo ───────────────────── */

    var nProds = [];

    function hojaNueva() {
        nProds = [{ n: '', p: '', c: 1 }];
        $('m-h-nuevo').innerHTML =
            '<div class="m-asa"><i></i></div>' +
            '<header><div class="tx"><h3>Nuevo apartado</h3><p>Captura los datos del cliente</p></div>' +
              '<button class="m-redondo" data-cerrar>✕</button></header>' +
            '<div class="m-cuerpo">' +
              '<div class="m-campo"><label>Nombre del cliente *</label>' +
                '<input type="text" id="m-n-nombre" placeholder="Nombre completo" autocomplete="name"></div>' +
              '<div class="m-campo"><label>Teléfono *</label>' +
                '<input type="tel" id="m-n-tel" inputmode="tel" placeholder="10 dígitos"></div>' +
              '<div class="m-sec">Productos</div>' +
              '<div id="m-n-prods"></div>' +
              '<button class="m-mas" id="m-n-mas">＋ Agregar otro producto</button>' +
              '<div class="m-campo" style="margin-top:20px">' +
                '<label>Abono inicial <span style="opacity:.5;font-weight:400">· opcional</span></label>' +
                '<input type="number" id="m-n-abono" inputmode="decimal" min="0" step="0.01" placeholder="Vacío si no ha abonado"></div>' +
              '<div class="m-resumen" id="m-n-res"></div>' +
              '<div class="m-error" id="m-n-err" hidden></div>' +
            '</div>' +
            '<div class="m-pie"><button class="m-btn" data-cerrar>Cancelar</button>' +
              '<button class="m-btn oro" id="m-n-ok" disabled>Crear apartado</button></div>';

        $('m-h-nuevo').querySelectorAll('[data-cerrar]').forEach(function (b) { b.onclick = cerrar; });
        $('m-n-mas').onclick = function () { nProds.push({ n: '', p: '', c: 1 }); pintarProds(); };
        $('m-n-nombre').oninput = resumen;
        $('m-n-tel').oninput = resumen;
        $('m-n-abono').oninput = resumen;
        $('m-h-nuevo').addEventListener('input', limpiarError);
        $('m-n-ok').onclick = crear;
        pintarProds();
        abrir('nuevo');
    }

    function pintarProds() {
        $('m-n-prods').innerHTML = nProds.map(function (p, i) {
            return '<div class="m-prod" data-i="' + i + '">' +
                (nProds.length > 1 ? '<button class="quitar" data-quitar="' + i + '">✕</button>' : '') +
                '<div class="m-campo" style="margin-bottom:10px"><label>Producto ' + (i + 1) + '</label>' +
                  '<input type="text" class="p-nom" placeholder="Nombre del producto" value="' + esc(p.n) + '"></div>' +
                '<div class="m-fila2">' +
                  '<div class="m-campo" style="margin:0"><label>Precio</label>' +
                    '<input type="number" class="p-pre" inputmode="decimal" min="0" step="0.01" placeholder="0.00" value="' + esc(p.p) + '"></div>' +
                  '<div class="m-campo" style="margin:0"><label>Cantidad</label>' +
                    '<input type="number" class="p-can" inputmode="numeric" min="1" value="' + (p.c || 1) + '"></div>' +
                '</div></div>';
        }).join('');

        $('m-n-prods').querySelectorAll('.m-prod').forEach(function (row) {
            var i = Number(row.dataset.i);
            row.querySelector('.p-nom').oninput = function (e) { nProds[i].n = e.target.value; resumen(); };
            row.querySelector('.p-pre').oninput = function (e) { nProds[i].p = e.target.value; resumen(); };
            row.querySelector('.p-can').oninput = function (e) { nProds[i].c = e.target.value; resumen(); };
        });
        $('m-n-prods').querySelectorAll('[data-quitar]').forEach(function (b) {
            b.onclick = function () { nProds.splice(Number(b.dataset.quitar), 1); pintarProds(); resumen(); };
        });
        resumen();
    }

    function totalNuevo() {
        return nProds.reduce(function (s, p) {
            return s + (parseFloat(p.p) || 0) * (parseInt(p.c, 10) || 0);
        }, 0);
    }

    function resumen() {
        var tot = totalNuevo();
        var ab = parseFloat(($('m-n-abono') || {}).value) || 0;
        var res = $('m-n-res');
        if (res) {
            res.innerHTML = '<div><span>Abono inicial</span><span>' + money(ab) + '</span></div>' +
                '<div><span>Queda debiendo</span><span>' + money(Math.max(0, tot - ab)) + '</span></div>' +
                '<div class="tot"><span>Total</span><span>' + money(tot) + '</span></div>';
        }
        var ok = $('m-n-ok');
        if (ok) {
            var nom = (($('m-n-nombre') || {}).value || '').trim();
            // El teléfono es obligatorio: createManualLayaway rechaza el
            // apartado sin él. Antes el botón se habilitaba igual y el
            // apartado no se creaba, sin que quedara claro por qué.
            var tel = (($('m-n-tel') || {}).value || '').trim();
            var completos = nProds.length > 0 && nProds.every(function (p) {
                return p.n.trim() && (parseFloat(p.p) || 0) > 0 && (parseInt(p.c, 10) || 0) > 0;
            });
            ok.disabled = false;
        }
    }

    /* Muestra el problema DENTRO de la hoja y deja todo lo escrito en su
       lugar. Antes el aviso salia como notificacion y la hoja se cerraba,
       asi que se perdia el apartado entero y habia que teclearlo de nuevo. */
    function errorEnHoja(texto) {
        var e = $('m-n-err');
        if (!e) { aviso(texto, 'error'); return; }
        e.textContent = texto;
        e.hidden = false;
        e.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    function limpiarError() { var e = $('m-n-err'); if (e) e.hidden = true; }

    /* Lo mismo que revisa el formulario de siempre, pero aqui, antes de
       llamarlo, para poder decirlo sin cerrar nada. El abono puede ir en
       cero o vacio: eso es un apartado sin enganche, no un error. */
    function queFalta() {
        var nom = ($('m-n-nombre').value || '').trim();
        var tel = ($('m-n-tel').value || '').trim();
        if (!nom) return 'Escribe el nombre de la clienta.';
        if (!tel) return 'Escribe el teléfono, lo necesita para mandarle la cuenta por WhatsApp.';
        if (!nProds.length) return 'Agrega al menos un producto.';
        var malo = 0;
        var tot = 0;
        for (var i = 0; i < nProds.length; i++) {
            var p = nProds[i];
            var pre = parseFloat(p.p) || 0, can = parseInt(p.c, 10) || 0;
            if (!p.n.trim() || pre <= 0 || can <= 0) { malo = i + 1; break; }
            tot += pre * can;
        }
        if (malo) return 'Al producto ' + malo + ' le falta nombre, precio o cantidad.';
        if (tot <= 0) return 'El total del apartado no puede ser cero.';
        var ab = parseFloat($('m-n-abono').value);
        if (isNaN(ab)) ab = 0;
        if (ab < 0) return 'El abono no puede ser negativo.';
        if (ab > tot) return 'El abono (' + money(ab) + ') es mayor al total (' + money(tot) + ').';
        return '';
    }

    async function crear() {
        var ok = $('m-n-ok');
        limpiarError();

        var falta = queFalta();
        if (falta) { errorEnHoja(falta); return; }   // la hoja NO se cierra

        ok.disabled = true; ok.textContent = 'Creando…';
        try {
            // se llenan los campos del formulario de siempre y se usa su función
            if (typeof openManualLayawayModal === 'function') openManualLayawayModal();
            if (typeof closeAllModals === 'function') closeAllModals();

            var cont = $('manual-layaway-products');
            if (cont) cont.innerHTML = '';
            nProds.forEach(function (p) {
                if (typeof addManualProductRow === 'function') addManualProductRow();
                var filas = document.querySelectorAll('#manual-layaway-products .manual-product-row');
                var f = filas[filas.length - 1];
                if (!f) return;
                f.querySelector('.manual-product-name').value = p.n.trim();
                f.querySelector('.manual-product-price').value = p.p;
                f.querySelector('.manual-product-quantity').value = p.c;
            });

            $('manual-layaway-customer-name').value = ($('m-n-nombre').value || '').trim();
            $('manual-layaway-customer-phone').value = ($('m-n-tel').value || '').trim();
            $('manual-layaway-initial-payment').value = $('m-n-abono').value || 0;

            var cuantosAntes = (await db.getAllLayaways()).length;
            var listo = await createManualLayaway();
            // si la funcion es vieja y no contesta, se comprueba contando
            if (listo !== true) {
                listo = (await db.getAllLayaways()).length > cuantosAntes;
            }

            if (listo) {
                if (typeof closeAllModals === 'function') closeAllModals();
                cerrar();
                await cargar();
            } else {
                if (typeof closeAllModals === 'function') closeAllModals();
                errorEnHoja('No se pudo guardar. Revisa los datos; no se borró nada de lo que escribiste.');
            }
        } catch (e) {
            console.error('no se pudo crear el apartado:', e);
            if (typeof closeAllModals === 'function') closeAllModals();
            errorEnHoja('No se pudo guardar el apartado. Lo que escribiste sigue aquí.');
        }
        ok.disabled = false; ok.textContent = 'Crear apartado';
    }

    /* ───────────────────────── eventos ───────────────────────── */

    function eventos() {
        $('m-velo').onclick = cerrar;

        // reutiliza el menú de la app, con su velo y su lógica
        $('m-b-menu').onclick = function () {
            var h = $('mobile-sidebar-toggle');
            if (h) h.click();
            else {
                var sb = document.querySelector('.sidebar');
                if (sb) sb.classList.add('open');
            }
        };
        $('m-b-nuevo').onclick = hojaNueva;
        $('m-a-nuevo').onclick = hojaNueva;

        $('m-b-busca').onclick = function () {
            var c = $('m-busca');
            c.classList.toggle('abierta');
            if (c.classList.contains('abierta')) setTimeout(function () { $('m-q').focus(); }, 320);
            else { $('m-q').value = ''; filtro = ''; pintarLista(); }
        };
        $('m-q').oninput = function (e) { filtro = e.target.value; pintarLista(); };

        $('m-a-pend').onclick = function () { verPendientes = true; pintarLista(); raiz.scrollTo({ top: 0, behavior: 'smooth' }); };
        $('m-a-todos').onclick = function () { verPendientes = false; pintarLista(); raiz.scrollTo({ top: 0, behavior: 'smooth' }); };

        // cerrar la hoja arrastrándola hacia abajo
        ['detalle', 'abono', 'nuevo', 'borrar'].forEach(function (n) {
            var h = $('m-h-' + n), y0 = null;
            h.addEventListener('touchstart', function (e) {
                if (!e.target.closest('.m-asa') && !e.target.closest('header')) return;
                y0 = e.touches[0].clientY;
            }, { passive: true });
            h.addEventListener('touchmove', function (e) {
                if (y0 == null) return;
                var d = e.touches[0].clientY - y0;
                if (d > 0) h.style.transform = 'translateY(' + d + 'px)';
            }, { passive: true });
            h.addEventListener('touchend', function (e) {
                if (y0 == null) return;
                var d = (e.changedTouches[0].clientY - y0);
                h.style.transform = '';
                if (d > 110) cerrar();
                y0 = null;
            });
        });

        // cuando se entra a la sección de apartados, recargar
        document.querySelectorAll('.nav-item[data-page="layaways"]').forEach(function (b) {
            b.addEventListener('click', function () { setTimeout(cargar, 260); });
        });
    }

    /* ───────────────────────── arranque ───────────────────────── */

    /* La cabecera de la app se esconde solo dentro de apartados */
    function pantallaCompleta() {
        var pag = $('page-layaways');
        var dentro = !!(pag && pag.classList.contains('active'));
        document.body.classList.toggle('m-full', dentro);
    }

    /* Salida de emergencia. Abriendo la app con ?reset=apartados se borra la
       copia local de apartados de ESE equipo. Sirve cuando un teléfono se
       quedó con datos viejos y no se quiere esperar a que sincronice. No
       toca Firebase: solo lo guardado en este dispositivo. */
    async function limpiezaDeEmergencia() {
        if (location.search.indexOf('reset=apartados') < 0) return false;
        try {
            var ls = await db.getAllLayaways();
            for (var l of ls) {
                await new Promise(function (ok) {
                    var st = db.getStore('layaways', 'readwrite');
                    var rq = st.delete(l.id);
                    rq.onsuccess = function () { ok(); };
                    rq.onerror = function () { ok(); };
                });
            }
            aviso('Se borraron ' + ls.length + ' apartados de este equipo', 'success');
            return true;
        } catch (e) { console.error('limpieza:', e); return false; }
    }

    function iniciar() {
        if (!movil.matches) return;
        armar();
        pantallaCompleta();
        document.querySelectorAll('.nav-item').forEach(function (b) {
            b.addEventListener('click', function () { setTimeout(pantallaCompleta, 120); });
        });
        var pag = $('page-layaways');
        if (pag) new MutationObserver(pantallaCompleta).observe(pag, { attributes: true, attributeFilter: ['class'] });
        var espera = setInterval(function () {
            if (typeof db !== 'undefined' && db && typeof db.getAllLayaways === 'function') {
                clearInterval(espera);
                limpiezaDeEmergencia().then(cargar);
            }
        }, 400);
        setTimeout(function () { clearInterval(espera); }, 20000);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();

    movil.addEventListener('change', function (e) { if (e.matches && !raiz) iniciar(); });

    window.mApartados = { recargar: cargar };
})();
