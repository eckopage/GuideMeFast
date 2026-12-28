/** The tour on the landing page. Everything here is public API. */
(function () {
    'use strict';

    const app = window.DemoApp;
    const theme = document.getElementById('demo-theme');
    const locale = document.getElementById('demo-locale');
    const startButton = document.getElementById('demo-start');
    const eventLine = document.getElementById('demo-event');

    // The library translates its own buttons. The words of a tour are yours.
    const TEXTS = {
        en: {
            role: ['Who are you today?', 'Pick a role in the page itself. Editors get to create a report, viewers do not.'],
            create: ['Create a report', 'Click <b>New report</b>. There is no Next button here: the tour is waiting for you.'],
            save: ['Give it a name', 'Type anything and press <b>Create</b>.'],
            row: ['There it is', 'This row did not exist when the tour started. GuideMeFast found it when it appeared.'],
            filter: ['Narrow the list', 'Choose a status to continue.'],
            look: ['Now change the look', 'Switch the theme or the language. The tour follows while it is running.'],
        },
        pl: {
            role: ['Kim dziś jesteś?', 'Wybierz rolę na stronie. Redaktor może utworzyć raport, czytelnik nie.'],
            create: ['Utwórz raport', 'Kliknij <b>Nowy raport</b>. Nie ma tu przycisku Dalej: przewodnik czeka na Ciebie.'],
            save: ['Nadaj mu nazwę', 'Wpisz cokolwiek i naciśnij <b>Utwórz</b>.'],
            row: ['Gotowe', 'Tego wiersza nie było, gdy przewodnik się zaczął. GuideMeFast znalazł go, gdy się pojawił.'],
            filter: ['Zawęź listę', 'Wybierz status, aby przejść dalej.'],
            look: ['Zmień wygląd', 'Przełącz motyw albo język. Przewodnik dostosuje się w trakcie.'],
        },
        es: {
            role: ['¿Quién eres hoy?', 'Elige un rol en la propia página. El editor puede crear un informe; el lector, no.'],
            create: ['Crea un informe', 'Haz clic en <b>Nuevo informe</b>. Aquí no hay botón Siguiente: el tour te espera.'],
            save: ['Ponle un nombre', 'Escribe lo que quieras y pulsa <b>Crear</b>.'],
            row: ['Aquí está', 'Esta fila no existía al empezar el tour. GuideMeFast la encontró cuando apareció.'],
            filter: ['Filtra la lista', 'Elige un estado para continuar.'],
            look: ['Cambia el aspecto', 'Cambia el tema o el idioma. El tour se adapta sobre la marcha.'],
        },
        ar: {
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

    const tour = new window.GuideMeFast({ id: 'landing', ...look(), onEvent: showEvent });

    const applyLook = () => {
        app.setLocale(locale.value);
        app.setMode(theme.value === 'dark' ? 'dark' : 'light');
        tour.updateConfig(look());
    };

    startButton.addEventListener('click', () => {
        // The last step lets the user press this button while the tour is open.
        tour.stop();
        app.reset();
        applyLook();
        void tour.start(0);
    });

    theme.addEventListener('change', applyLook);
    locale.addEventListener('change', applyLook);
    // The number of steps depends on the role: refresh the counter.
    document.getElementById('role').addEventListener('change', () => tour.updateConfig({}));
    document.querySelector('#composer [data-cancel]').addEventListener('click', () => void tour.goToStep('create'));

    // Browsers restore form values on reload.
    applyLook();
})();
