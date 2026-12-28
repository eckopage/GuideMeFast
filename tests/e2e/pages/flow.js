/* The same tour on both pages of the multi-page test. */
window.events = [];
window.tour = new window.GuideMeFast({
    id: 'flow',
    steps: [
        { id: 'menu', url: 'flow-1.html', target: '#menu', title: 'Open the menu', content: 'Click it.', advanceOn: 'click' },
        { id: 'late', url: 'flow-1.html', target: '#late', title: 'Late panel', content: 'It took a moment.' },
        {
            id: 'name',
            url: 'flow-1.html',
            target: '#name',
            title: 'Your name',
            content: 'Type "Ada".',
            advanceOn: { event: 'input', when: (event) => event.target.value === 'Ada' },
        },
        { id: 'report', url: 'flow-2.html', target: '#report', title: 'Other page', content: 'Still here.' },
    ],
    onEvent: (event) => window.events.push(event.type),
});
window.tour.resume();
