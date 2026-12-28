export default {
    label: 'Basic tour',
    config: {
        steps: [
            { title: 'Welcome', content: 'A step without a target is centered on the page.' },
            { target: '#search', title: 'Search', content: 'Find any report from here.', placement: 'bottom' },
            { target: '#chart', title: 'Traffic', content: 'Ten weeks at a glance.' },
            { target: '#new-report', title: 'Create', content: 'Start a new report.', placement: 'left' },
        ],
    },
};
