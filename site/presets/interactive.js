export default {
    label: 'Interactive steps',
    config: {
        waitForTarget: true,
        steps: [
            // No Next button: the click itself continues the tour.
            { id: 'open', target: '#new-report', title: 'Click the button', content: 'The tour continues when you do.', advanceOn: 'click' },
            {
                id: 'save',
                target: '#composer',
                title: 'Name your report',
                content: 'Use at least three characters, then press <b>Create</b>.',
                advanceOn: {
                    event: 'submit',
                    when: (event) => event.target.elements.name.value.trim().length >= 3,
                },
            },
            { id: 'done', target: '#created-report', title: 'Created', content: 'The tour waited for this row to appear.' },
        ],
    },
};
