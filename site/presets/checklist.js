export default {
    label: 'Checklist',
    addon: 'checklist',
    config: {
        id: 'first-steps',
        title: 'First steps',
        position: 'bottom-right',
        items: [
            {
                id: 'search',
                title: 'Find a report',
                description: 'See what search can do',
                tour: { steps: [{ target: '#search', title: 'Search', content: 'Type a name or a status.' }] },
            },
            {
                id: 'create',
                title: 'Create a report',
                description: 'Takes a few seconds',
                tour: {
                    waitForTarget: true,
                    steps: [
                        { target: '#new-report', title: 'Create', content: 'Click the button.', advanceOn: 'click' },
                        { target: '#composer', title: 'Name it', content: 'Then press <b>Create</b>.', advanceOn: 'submit' },
                    ],
                },
            },
        ],
    },
};
