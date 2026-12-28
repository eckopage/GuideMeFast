export default {
    label: 'Custom template',
    config: {
        // Elements with data-gmf-action become working controls.
        renderTooltip: (ctx) => `
            <p style="margin: 0 0 4px; font-size: 12px">Step ${ctx.stepNumber} of ${ctx.totalSteps}</p>
            <h3 class="guidemefast-title">${ctx.escapeHtml(ctx.title)}</h3>
            <div class="guidemefast-body">${ctx.content}</div>
            <div class="guidemefast-navigation">
                <button type="button" class="guidemefast-btn guidemefast-btn-secondary" data-gmf-action="close">Not now</button>
                <button type="button" class="guidemefast-btn guidemefast-btn-primary" data-gmf-action="next">
                    ${ctx.isLast ? 'Done' : 'Show me more'}
                </button>
            </div>`,
        steps: [
            { target: '#search', title: 'Search', content: 'Your markup, our positioning.' },
            { target: '#chart', title: 'Traffic', content: 'Keyboard and focus handling still work.' },
        ],
    },
};
