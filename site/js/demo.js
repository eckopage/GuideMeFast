/** The tour on the landing page. Everything here is public API. */
(function () {
    'use strict';

    const app = window.DemoApp;
    const theme = document.getElementById('demo-theme');
    const locale = document.getElementById('demo-locale');
    const stage = document.getElementById('demo-stage');
    const poster = document.getElementById('demo-poster');
    const restartButton = document.getElementById('demo-restart');
    const eventLine = document.getElementById('demo-event');

    // The library translates its own buttons. The words of a tour are yours.
    const TEXTS = {
        en: {
            intro: ['Try it right here', 'Create a report in this sample app. The tour waits for you at each step.', 'Start the tour', '5 steps'],
            role: ['Who are you today?', 'Pick a role in the page itself. Editors get to create a report, viewers do not.'],
            create: ['Create a report', 'Click <b>New report</b>. There is no Next button here: the tour is waiting for you.'],
            save: ['Give it a name', 'Type anything and press <b>Create</b>.'],
            row: ['There it is', 'This row did not exist when the tour started. GuideMeFast found it when it appeared.'],
            filter: ['Narrow the list', 'Choose a status to continue.'],
            look: ['Now change the look', 'Switch the theme or the language. The tour follows while it is running.'],
        },
        pl: {
            intro: ['Wypróbuj tutaj', 'Utwórz raport w tej przykładowej aplikacji. Przewodnik czeka na Ciebie na każdym kroku.', 'Rozpocznij', '5 kroków'],
            role: ['Kim dziś jesteś?', 'Wybierz rolę na stronie. Redaktor może utworzyć raport, czytelnik nie.'],
            create: ['Utwórz raport', 'Kliknij <b>Nowy raport</b>. Nie ma tu przycisku Dalej: przewodnik czeka na Ciebie.'],
            save: ['Nadaj mu nazwę', 'Wpisz cokolwiek i naciśnij <b>Utwórz</b>.'],
            row: ['Gotowe', 'Tego wiersza nie było, gdy przewodnik się zaczął. GuideMeFast znalazł go, gdy się pojawił.'],
            filter: ['Zawęź listę', 'Wybierz status, aby przejść dalej.'],
            look: ['Zmień wygląd', 'Przełącz motyw albo język. Przewodnik dostosuje się w trakcie.'],
        },
        es: {
            intro: ['Pruébalo aquí', 'Crea un informe en esta aplicación de ejemplo. El tour te espera en cada paso.', 'Iniciar el tour', '5 pasos'],
            role: ['¿Quién eres hoy?', 'Elige un rol en la propia página. El editor puede crear un informe; el lector, no.'],
            create: ['Crea un informe', 'Haz clic en <b>Nuevo informe</b>. Aquí no hay botón Siguiente: el tour te espera.'],
            save: ['Ponle un nombre', 'Escribe lo que quieras y pulsa <b>Crear</b>.'],
            row: ['Aquí está', 'Esta fila no existía al empezar el tour. GuideMeFast la encontró cuando apareció.'],
            filter: ['Filtra la lista', 'Elige un estado para continuar.'],
            look: ['Cambia el aspecto', 'Cambia el tema o el idioma. El tour se adapta sobre la marcha.'],
        },
        ar: {
            intro: ['جرّبها هنا', 'أنشئ تقريرًا في هذا التطبيق التجريبي. تنتظرك الجولة عند كل خطوة.', 'ابدأ الجولة', '5 خطوات'],
            role: ['من أنت اليوم؟', 'اختر دورًا من الصفحة نفسها. يمكن للمحرر إنشاء تقرير، أما القارئ فلا.'],
            create: ['أنشئ تقريرًا', 'اضغط على <b>تقرير جديد</b>. لا يوجد زر «التالي» هنا: الجولة تنتظرك.'],
            save: ['اختر له اسمًا', 'اكتب أي شيء ثم اضغط على <b>إنشاء</b>.'],
            row: ['ها هو', 'لم يكن هذا الصف موجودًا عند بدء الجولة، وقد عثرت عليه GuideMeFast عند ظهوره.'],
            filter: ['صفِّ القائمة', 'اختر حالة للمتابعة.'],
            look: ['غيّر المظهر', 'بدّل السمة أو اللغة. تتكيف الجولة أثناء تشغيلها.'],
        },
    };

    const buildSteps = () => {
        const texts = TEXTS[locale.value];
        const step = (id, target, options) => ({ id, target, title: texts[id][0], content: texts[id][1], ...options });
        const isEditor = () => app.role() === 'editor';

        return [
            step('role', '#role', { interactive: true }),
            step('create', '#new-report', { showIf: isEditor, advanceOn: 'click' }),
            step('save', '#composer', {
                showIf: isEditor,
                advanceOn: 'submit',
                waitForTarget: true,
                onShow: () => {
                    // On touch screens the keyboard would cover the step.
                    if (window.matchMedia('(pointer: fine)').matches) {
                        document.querySelector('#composer input').focus({ preventScroll: true });
                    }
                },
            }),
            step('row', '#created-report', { showIf: isEditor, waitForTarget: true }),
            step('filter', '#status-filter', { showIf: () => !isEditor(), advanceOn: 'change' }),
            step('look', '#demo-look', { interactive: true, placement: 'bottom' }),
        ];
    };

    const look = () => ({
        steps: buildSteps(),
        theme: theme.value,
        locale: locale.value,
        dir: locale.value === 'ar' ? 'rtl' : 'ltr',
    });

    const showEvent = (event) => {
        const parts = [event.type, event.stepId, `step ${event.stepNumber} of ${event.totalSteps}`];
        if (event.type === 'step_leave') {
            parts.push(`${(event.stepDuration / 1000).toFixed(1)} s`);
        }
        if (event.reason) {
            parts.push(event.reason);
        }
        eventLine.textContent = parts.join(' · ');
    };

    // ------------------------------------------------------------------
    // The still: what a step looks like, before anybody presses anything.
    // ------------------------------------------------------------------

    const drawPoster = () => {
        if (!poster.parentNode) {
            return;
        }
        const texts = TEXTS[locale.value].intro;
        poster.querySelectorAll('[data-intro]').forEach((node) => {
            node.textContent = texts[node.getAttribute('data-intro')];
        });
        poster.lang = locale.value;
        poster.dir = locale.value === 'ar' ? 'rtl' : 'ltr';
        poster.className = `demo-poster guidemefast-overlay guidemefast-theme-${theme.value}`;

        const gap = 6;
        const area = stage.getBoundingClientRect();
        const target = document.getElementById('new-report').getBoundingClientRect();
        const spot = poster.querySelector('.guidemefast-highlight');
        const card = poster.querySelector('.demo-step');
        const arrow = poster.querySelector('.guidemefast-arrow');
        const left = target.left - area.left;
        const top = target.top - area.top;
        spot.style.width = `${target.width + 2 * gap}px`;
        spot.style.height = `${target.height + 2 * gap}px`;
        spot.style.transform = `translate(${left - gap}px, ${top - gap}px)`;

        const center = left + target.width / 2;
        const cardLeft = Math.max(12, Math.min(center - card.offsetWidth / 2, area.width - card.offsetWidth - 12));
        const cardTop = top - card.offsetHeight - 22;
        const above = cardTop >= 8;
        card.style.left = `${cardLeft}px`;
        card.style.top = `${above ? cardTop : top + target.height + 22}px`;
        arrow.className = `guidemefast-arrow guidemefast-arrow-${above ? 'top' : 'bottom'}`;
        arrow.style.left = `${center - cardLeft}px`;
    };

    const removePoster = () => {
        if (poster.parentNode) {
            poster.remove();
            restartButton.hidden = false;
        }
    };

    // ------------------------------------------------------------------
    // The tour
    // ------------------------------------------------------------------

    const tour = new window.GuideMeFast({
        id: 'landing',
        ...look(),
        onEvent: showEvent,
        onComplete: () => checklist.complete('tour'),
    });

    const applyLook = () => {
        app.setLocale(locale.value);
        app.setMode(theme.value === 'dark' ? 'dark' : 'light');
        tour.updateConfig(look());
        drawPoster();
    };

    const start = () => {
        removePoster();
        // The tour gives the focus back to this button when it ends.
        restartButton.focus({ preventScroll: true });
        app.reset();
        applyLook();
        void tour.start(0);
    };

    // ------------------------------------------------------------------
    // The checklist further down
    // ------------------------------------------------------------------

    const checklist = new window.GuideMeFastExtras.GuideMeFastChecklist({
        id: 'landing',
        container: '#first-steps',
        title: 'Your first steps',
        dismissible: false,
        theme: 'auto',
        items: [
            { id: 'tour', title: 'Take the tour', description: 'Create a report in the demo', onClick: start, completeOn: 'manual' },
            {
                id: 'install',
                title: 'Copy the install command',
                description: 'npm install guidemefast',
                onClick: () => document.getElementById('install-copy').click(),
            },
            { id: 'docs', title: 'Write your first step', description: 'Quick start in the docs', href: 'docs/reference.html#quick-start' },
        ],
    });
    checklist.mount();

    document.getElementById('demo-start').addEventListener('click', start);
    restartButton.addEventListener('click', start);
    document.getElementById('install-copy').addEventListener('click', () => checklist.complete('install'));
    // Visitors may also just use the app.
    ['pointerdown', 'focusin'].forEach((type) => document.getElementById('app').addEventListener(type, removePoster));
    window.addEventListener('resize', drawPoster);

    theme.addEventListener('change', applyLook);
    locale.addEventListener('change', applyLook);
    // The number of steps depends on the role: refresh the counter.
    document.getElementById('role').addEventListener('change', () => tour.updateConfig({}));
    document.querySelector('#composer [data-cancel]').addEventListener('click', () => void tour.goToStep('create'));

    // Browsers restore form values on reload.
    applyLook();
})();
