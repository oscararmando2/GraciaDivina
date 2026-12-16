/* ═══════════════════════════════════════════════════════════════════
   TEMA DE CELULAR · el movimiento
   Las tarjetas aparecen al entrar en pantalla.

   Regla de oro: nada puede quedarse invisible. Si el disparador falla
   por lo que sea, el contenido se muestra igual. Antes no era así y
   secciones enteras se veían como un cuadro negro.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
    'use strict';
    var movil = window.matchMedia('(max-width: 768px)');
    if (!movil.matches) return;

    var SELECTORES = [
        '.summary-card', '.report-card', '.report-section', '.settings-section',
        '.product-card', '.sale-card', '.stat-card', '.date-filter', '.cart-item'
    ].join(',');

    var RESCATE_MS = 1800;      // si a este tiempo sigue oculto, se muestra
    var tRescate = null;

    function mostrar(el) {
        el.style.transitionDelay = '0ms';
        el.classList.add('visible');
    }

    /* revela lo que esté dentro de la pantalla */
    function revelarEnPantalla() {
        var alto = window.innerHeight;
        document.querySelectorAll('.mv-rev:not(.visible)').forEach(function (c) {
            var r = c.getBoundingClientRect();
            if (r.bottom > -60 && r.top < alto + 60) mostrar(c);
        });
    }

    /* red final: pase lo que pase, nada se queda oculto */
    function rescate() {
        document.querySelectorAll('.mv-rev:not(.visible)').forEach(mostrar);
    }
    /* El rescate NO se reprograma. Antes se hacía clearTimeout en cada
       aviso, y en una pantalla que se arma por partes (Reportes) el aviso
       llegaba una y otra vez, así que el rescate se posponía para siempre
       y quedaban tarjetas invisibles. Ahora el primero siempre dispara. */
    function programarRescate() {
        if (tRescate) return;
        tRescate = setTimeout(function () { tRescate = null; rescate(); }, RESCATE_MS);
    }

    var mirador = ('IntersectionObserver' in window)
        ? new IntersectionObserver(function (es) {
            es.forEach(function (e) {
                if (!e.isIntersecting) return;
                e.target.classList.add('visible');
                mirador.unobserve(e.target);
            });
        }, { rootMargin: '0px 0px -2% 0px', threshold: 0.04 })
        : null;

    function preparar() {
        var n = 0;
        document.querySelectorAll(SELECTORES).forEach(function (el) {
            if (el.classList.contains('mv-rev')) return;
            if (el.closest('#m-apt')) return;          // apartados tiene el suyo
            el.classList.add('mv-rev');
            el.style.transitionDelay = Math.min(n, 7) * 50 + 'ms';
            n++;
            if (mirador) mirador.observe(el);
            else mostrar(el);
        });
        if (n) {
            // lo que ya está a la vista no espera al observador
            requestAnimationFrame(revelarEnPantalla);
            programarRescate();
        }
    }

    /* el scroll puede ocurrir en la ventana o dentro de un contenedor */
    var tScroll;
    function alHacerScroll() {
        clearTimeout(tScroll);
        tScroll = setTimeout(function () { revelarEnPantalla(); programarRescate(); }, 110);
    }

    function enganchar() {
        preparar();
        document.querySelectorAll('.nav-item').forEach(function (b) {
            b.addEventListener('click', function () { setTimeout(preparar, 200); });
        });
        var destino = document.querySelector('.main-content') || document.body;
        new MutationObserver(preparar).observe(destino, { childList: true, subtree: true });

        // capture:true alcanza también el scroll de cualquier contenedor interno
        window.addEventListener('scroll', alHacerScroll, { passive: true, capture: true });
        document.addEventListener('scroll', alHacerScroll, { passive: true, capture: true });
        window.addEventListener('resize', revelarEnPantalla, { passive: true });
        document.addEventListener('visibilitychange', function () { if (!document.hidden) rescate(); });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enganchar);
    else enganchar();
})();
