/**
 * The small reports app that visitors tour on the landing page and in the
 * playground. It knows nothing about tours.
 */
(function () {
    'use strict';

    const STRINGS = {
        en: {
            brand: 'Dashboard', overview: 'Overview', reports: 'Reports', customers: 'Customers', team: 'Team', settings: 'Settings',
            search: 'Search reports', role: 'Your role', editor: 'Editor', viewer: 'Viewer', visits: 'Visits per week',
            status: 'Status', all: 'All', live: 'Live', draft: 'Draft', newReport: 'New report', name: 'Report name',
            create: 'Create', cancel: 'Cancel', r1: 'Weekly traffic', r2: 'Sign-ups by country', r3: 'Trial conversions',
        },
        pl: {
            brand: 'Panel', overview: 'Przegląd', reports: 'Raporty', customers: 'Klienci', team: 'Zespół', settings: 'Ustawienia',
            search: 'Szukaj raportów', role: 'Twoja rola', editor: 'Redaktor', viewer: 'Czytelnik', visits: 'Wizyty w tygodniu',
            status: 'Status', all: 'Wszystkie', live: 'Aktywny', draft: 'Szkic', newReport: 'Nowy raport', name: 'Nazwa raportu',
            create: 'Utwórz', cancel: 'Anuluj', r1: 'Ruch tygodniowy', r2: 'Rejestracje wg kraju', r3: 'Konwersje z wersji próbnej',
        },
        es: {
            brand: 'Panel', overview: 'Resumen', reports: 'Informes', customers: 'Clientes', team: 'Equipo', settings: 'Ajustes',
            search: 'Buscar informes', role: 'Tu rol', editor: 'Editor', viewer: 'Lector', visits: 'Visitas por semana',
            status: 'Estado', all: 'Todos', live: 'Activo', draft: 'Borrador', newReport: 'Nuevo informe', name: 'Nombre del informe',
            create: 'Crear', cancel: 'Cancelar', r1: 'Tráfico semanal', r2: 'Registros por país', r3: 'Conversiones de prueba',
        },
        ar: {
            brand: 'لوحة التحكم', overview: 'نظرة عامة', reports: 'التقارير', customers: 'العملاء', team: 'الفريق', settings: 'الإعدادات',
            search: 'ابحث في التقارير', role: 'دورك', editor: 'محرر', viewer: 'قارئ', visits: 'الزيارات أسبوعيًا',
            status: 'الحالة', all: 'الكل', live: 'منشور', draft: 'مسودة', newReport: 'تقرير جديد', name: 'اسم التقرير',
            create: 'إنشاء', cancel: 'إلغاء', r1: 'الزيارات الأسبوعية', r2: 'التسجيلات حسب البلد', r3: 'تحويلات النسخة التجريبية',
        },
    };

    const app = document.getElementById('app');
    const composer = document.getElementById('composer');
    const list = document.getElementById('reports');
    const search = app.querySelector('#search input');
    const filter = app.querySelector('#status-filter select');
    let strings = STRINGS.en;

    const each = (selector, callback) => Array.prototype.forEach.call(app.querySelectorAll(selector), callback);

    const applyFilters = () => {
        const query = search.value.trim().toLowerCase();
        each('#reports li', (row) => {
            const matches = row.textContent.toLowerCase().indexOf(query) !== -1;
            row.hidden = !matches || (!!filter.value && row.getAttribute('data-status') !== filter.value);
        });
    };

    const setComposer = (open) => {
        composer.hidden = !open;
        document.getElementById('new-report').setAttribute('aria-expanded', String(open));
    };

    const setLocale = (locale) => {
        const known = STRINGS[locale] ? locale : 'en';
        strings = STRINGS[known];
        app.lang = known;
        app.dir = known === 'ar' ? 'rtl' : 'ltr';
        each('[data-t]', (node) => {
            node.textContent = strings[node.getAttribute('data-t')];
        });
        each('[data-t-placeholder]', (node) => {
            node.placeholder = strings[node.getAttribute('data-t-placeholder')];
        });
    };

    const reset = () => {
        const added = document.getElementById('created-report');
        if (added) {
            added.remove();
        }
        composer.reset();
        setComposer(false);
        search.value = '';
        filter.value = '';
        applyFilters();
    };

    document.getElementById('new-report').addEventListener('click', () => {
        setComposer(true);
        composer.elements.name.focus({ preventScroll: true });
    });

    composer.addEventListener('submit', (event) => {
        event.preventDefault();
        const previous = document.getElementById('created-report');
        if (previous) {
            previous.removeAttribute('id');
        }
        const row = document.createElement('li');
        row.id = 'created-report';
        row.setAttribute('data-status', 'draft');
        const name = document.createElement('b');
        name.textContent = composer.elements.name.value;
        const status = document.createElement('span');
        status.setAttribute('data-t', 'draft');
        status.textContent = strings.draft;
        row.appendChild(name);
        row.appendChild(status);
        list.insertBefore(row, list.firstChild);
        composer.reset();
        setComposer(false);
    });

    composer.querySelector('[data-cancel]').addEventListener('click', () => setComposer(false));
    search.addEventListener('input', applyFilters);
    filter.addEventListener('change', applyFilters);

    window.DemoApp = {
        setLocale,
        reset,
        role: () => app.querySelector('[name="app-role"]:checked').value,
        setMode: (mode) => app.setAttribute('data-mode', mode),
    };
})();
