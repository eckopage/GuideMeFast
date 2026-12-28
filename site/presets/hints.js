export default {
    label: 'Hints',
    addon: 'hints',
    config: {
        hints: [
            { id: 'search', target: '#search', title: 'Search', content: 'Finds reports by name or status.', position: 'top-right' },
            { id: 'chart', target: '#chart', title: 'Traffic', content: 'Darker bars are the best weeks.', position: 'top-right' },
        ],
    },
};
