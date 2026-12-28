export default {
    label: 'Theming',
    config: {
        theme: 'dark',
        cssVariables: {
            '--gmf-primary': '#f5b83d',
            '--gmf-primary-hover': '#ffcb61',
            '--gmf-radius': '6px',
            '--gmf-button-radius': '4px',
            '--gmf-highlight-radius': '6px',
        },
        backdropOpacity: 0.8,
        steps: [
            { target: '#navigation', title: 'Your colors', content: 'Every color, size and timing is a CSS variable.' },
            { target: '#reports', title: 'Your shape', content: 'Corners, padding and type follow too.' },
        ],
    },
};
