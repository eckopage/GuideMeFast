export const config = {
    steps: [{ id: 'card', target: '.card', content: 'Two of them', showIf: () => true }],
};

// Must not keep the command from finishing.
setInterval(() => {}, 1000);
