import { TourAIService, extractJson } from '../ai';
import type { AIConfig } from '../types';

const service = (reply: string | (() => Promise<string>), features: AIConfig['features'] = {}) =>
    new TourAIService({
        enabled: true,
        features: { personalizeContent: true, optimizeFlow: true, generateSteps: true, ...features },
        onAIRequest: typeof reply === 'string' ? jest.fn(async () => reply) : reply,
    });

describe('extractJson', () => {
    it('parses plain, fenced and embedded JSON', () => {
        expect(extractJson('{"a":1}')).toEqual({ a: 1 });
        expect(extractJson('```json\n{"a":2}\n```')).toEqual({ a: 2 });
        expect(extractJson('Sure! Here it is: [1,2] Hope it helps.')).toEqual([1, 2]);
    });

    it('throws when there is no JSON', () => {
        expect(() => extractJson('no json here')).toThrow('No JSON found');
    });
});

describe('TourAIService', () => {
    beforeEach(() => {
        jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    });

    it('personalises a step and escapes model output', async () => {
        const ai = service('{"title":"Hi dev","content":"<img src=x onerror=alert(1)>"}');
        const result = await ai.personalizeStep({ content: 'Hello' }, { role: 'developer' });
        expect(result.title).toBe('Hi dev');
        expect(result.content).toBe('&lt;img src=x onerror=alert(1)&gt;');
    });

    it('returns no changes when personalisation is off or fails', async () => {
        expect(await service('{}', { personalizeContent: false }).personalizeStep({ content: 'x' })).toEqual({});
        const failing = service(async () => {
            throw new Error('network');
        });
        expect(await failing.personalizeStep({ content: 'x' })).toEqual({});
        expect(await service('not json').personalizeStep({ content: 'x' })).toEqual({});
    });

    it('reorders steps from an index list and ignores invalid indices', async () => {
        const steps = [{ content: 'a' }, { content: 'b' }, { content: 'c' }];
        const ai = service('{"order":[2,0,0,9,"x"]}');
        expect((await ai.optimizeTourFlow(steps)).map((s) => s.content)).toEqual(['c', 'a']);
        expect(await service('{"order":[]}').optimizeTourFlow(steps)).toBe(steps);
    });

    it('generates steps and drops malformed items', async () => {
        const ai = service(
            '[{"target":"#a","title":"A","content":"Alpha","placement":"top"},{"content":"no target"},{"target":"#b","content":"B","placement":"diagonal"}]',
        );
        const steps = await ai.generateSteps(['#a', '#b']);
        expect(steps).toEqual([
            { target: '#a', title: 'A', content: 'Alpha', placement: 'top' },
            { target: '#b', content: 'B' },
        ]);
    });

    it('calls a custom endpoint with the API key as a bearer token', async () => {
        const fetchMock = jest.fn(async () => ({
            ok: true,
            headers: { get: () => 'application/json' },
            json: async () => ({ response: '{"title":"T"}' }),
        }));
        (global as unknown as { fetch: unknown }).fetch = fetchMock;
        const ai = new TourAIService({
            enabled: true,
            features: { personalizeContent: true },
            customEndpoint: '/api/tour-ai',
            apiKey: 'token',
        });
        expect(await ai.personalizeStep({ content: 'x' })).toEqual({ title: 'T' });
        const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
        expect(url).toBe('/api/tour-ai');
        expect((init.headers as Record<string, string>).Authorization).toBe('Bearer token');
    });

    it('rejects when no request handler is configured', async () => {
        const ai = new TourAIService({ enabled: true });
        await expect(ai.makeAIRequest('p', {})).rejects.toThrow('No AI request handler');
    });
});
