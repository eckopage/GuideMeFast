import type CdnGlobal from '../cdn';
import { flush, tooltip } from './helpers/dom';

type Global = typeof CdnGlobal;

describe('CDN build', () => {
    let GuideMeFast: Global;

    beforeAll(() => {
        document.body.innerHTML = `
            <button id="help">Help</button>
            <div data-guidemefast-auto data-guidemefast-trigger="#help"
                 data-guidemefast-config='{"steps":[{"title":"Declarative","content":"From HTML"}]}'></div>`;
        jest.isolateModules(() => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            GuideMeFast = require('../cdn').default;
        });
    });

    it('auto-initialises declarative tours found on load', async () => {
        (document.getElementById('help') as HTMLElement).click();
        await flush();
        expect(tooltip()).toHaveTextContent('Declarative');
        document.querySelector<HTMLElement>('[data-gmf-action="close"]')?.click();
    });

    it('exposes the tour class and helpers', () => {
        expect(typeof GuideMeFast).toBe('function');
        expect(new GuideMeFast({ steps: [] })).toBeInstanceOf(GuideMeFast.EnhancedGuideMeFast);
        expect(GuideMeFast.translations.en.next).toBe('Next');
        expect((window as unknown as Record<string, unknown>).EnhancedGuideMeFast).toBe(GuideMeFast);
    });

    it('injects the stylesheet once', () => {
        expect(document.querySelectorAll('#guidemefast-styles')).toHaveLength(1);
        GuideMeFast.injectStyles();
        expect(document.querySelectorAll('#guidemefast-styles')).toHaveLength(1);
    });

    it('starts tours without a trigger immediately and reports bad JSON', async () => {
        const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        document.body.innerHTML = `
            <div data-guidemefast-auto data-guidemefast-config='{"steps":[{"content":"Now"}]}'></div>
            <div data-guidemefast-auto data-guidemefast-config='{oops'></div>`;
        const tours = GuideMeFast.autoInit();
        await flush();
        expect(tours).toHaveLength(1);
        expect(tooltip()).toHaveTextContent('Now');
        expect(error).toHaveBeenCalled();
        tours[0].destroy();
    });
});
