/* ═══════════════════════════════════════════════════════════════════
   TEMA DE CELULAR · el movimiento
   Hace que las tarjetas de todas las pantallas aparezcan al entrar en
   pantalla, y que la cabecera se marque al bajar. Solo pinta: no toca
   ningún dato.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
    'use strict';
    var movil = window.matchMedia('(max-width: 768px)');
    if (!movil.matches) return;

    var SELECTORES = [
        '.summary-card', '.report-card', '.report-section', '.settings-section',
        '.product-card', '.sale-card', '.stat-card', '.date-filter', '.cart-item'
    ].join(',');

    var mirador = ('IntersectionObserver' in window)
        ? new IntersectionObserver(function (es) {
            es.forEach(function (e) {
                if (!e.isIntersecting) return;
                e.target.classList.add('visible');
                mirador.unobserve(e.target);
            });
        }, { rootMargin: '0px 0px -2% 0px', threshold: 0.06 })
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
            else el.classList.add('visible');
        });
    }

    // al cargar, al cambiar de sección y cuando la app repinta una lista
    function enganchar() {
        preparar();
        document.querySelectorAll('.nav-item').forEach(function (b) {
            b.addEventListener('click', function () { setTimeout(preparar, 220); });
        });
        var destino = document.querySelector('.main-content') || document.body;
        new MutationObserver(function () { preparar(); }).observe(destino, { childList: true, subtree: true });
    }

    /* Lo mismo para el resto de pantallas: si el scroll va rápido, el
       observador no alcanza y quedan tarjetas invisibles. */
    var t2;
    window.addEventListener('scroll', function () {
        clearTimeout(t2);
        t2 = setTimeout(function () {
            var alto = window.innerHeight;
            document.querySelectorAll('.mv-rev:not(.visible)').forEach(function (c) {
                var r = c.getBoundingClientRect();
                if (r.bottom > -40 && r.top < alto + 40) {
                    c.style.transitionDelay = '0ms';
                    c.classList.add('visible');
                }
            });
        }, 130);
    }, { passive: true, capture: true });

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enganchar);
    else enganchar();
})();
