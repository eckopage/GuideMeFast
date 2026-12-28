export default {
    label: 'Branching',
    config: {
        steps: [
            {
                id: 'role',
                target: '#role',
                title: 'Pick a role',
                content: 'The next step depends on it.',
                interactive: true,
                nextStep: () => (document.querySelector('#role input:checked').value === 'editor' ? 'create' : 'filter'),
            },
            { id: 'create', target: '#new-report', title: 'For editors', content: 'Create reports here.', nextStep: 'end' },
            { id: 'filter', target: '#status-filter', title: 'For viewers', content: 'Narrow the list to what is live.' },
            { id: 'end', title: 'Same ending', content: 'Both paths meet again.' },
        ],
    },
};
