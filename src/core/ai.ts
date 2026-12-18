import { escapeHtml } from './dom';
import type { AIConfig, AIRequestContext, TourPlacement, TourStep, UserBehavior, UserContext } from './types';

const PLACEMENTS: TourPlacement[] = ['top', 'bottom', 'left', 'right', 'center', 'auto'];

/**
 * Extract the first JSON value from a model reply. Models often wrap JSON in
 * Markdown fences or add a sentence before it.
 */
export function extractJson(response: string): unknown {
    if (typeof response !== 'string') {
        return response;
    }
    const fenced = response.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const text = (fenced ? fenced[1] : response).trim();

    try {
        return JSON.parse(text);
    } catch {
        const start = text.search(/[[{]/);
        if (start === -1) {
            throw new Error('No JSON found in AI response');
        }
        const open = text[start];
        const close = open === '{' ? '}' : ']';
        const end = text.lastIndexOf(close);
        if (end <= start) {
            throw new Error('No JSON found in AI response');
        }
        return JSON.parse(text.slice(start, end + 1));
    }
}

/**
 * Optional AI helpers. GuideMeFast never talks to an AI provider by itself:
 * you supply `onAIRequest` (recommended) or a `customEndpoint` on your backend.
 */
export class TourAIService {
    private config: AIConfig;

    constructor(config: AIConfig) {
        this.config = config;
    }

    get enabled(): boolean {
        return !!this.config.enabled;
    }

    async personalizeStep(step: TourStep, userContext: UserContext = {}): Promise<Partial<TourStep>> {
        if (!this.config.enabled || !this.config.features?.personalizeContent) {
            return {};
        }

        try {
            const prompt = this.buildPersonalizationPrompt(step, userContext);
            const response = await this.makeAIRequest(prompt, { type: 'personalize', step, userContext });
            return this.parsePersonalizationResponse(response);
        } catch (error) {
            // eslint-disable-next-line no-console
            console.warn('[GuideMeFast] AI personalization failed:', error);
            return {};
        }
    }

    /**
     * Ask the model which steps to keep and in which order. The model must reply
     * with `{ "order": number[] }` (indices of the original steps); invalid
     * replies leave the tour untouched.
     */
    async optimizeTourFlow(steps: TourStep[], userBehavior: UserBehavior = {}): Promise<TourStep[]> {
        if (!this.config.enabled || !this.config.features?.optimizeFlow || steps.length < 2) {
            return steps;
        }

        try {
            const prompt = this.buildOptimizationPrompt(steps, userBehavior);
            const response = await this.makeAIRequest(prompt, { type: 'optimize', steps, userBehavior });
            return this.parseOptimizationResponse(response, steps);
        } catch (error) {
            // eslint-disable-next-line no-console
            console.warn('[GuideMeFast] AI optimization failed:', error);
            return steps;
        }
    }

    async generateSteps(targetSelectors: string[], context: Record<string, unknown> = {}): Promise<TourStep[]> {
        if (!this.config.enabled || !this.config.features?.generateSteps || !targetSelectors.length) {
            return [];
        }

        try {
            const prompt = this.buildGenerationPrompt(targetSelectors, context);
            const response = await this.makeAIRequest(prompt, { type: 'generate', targetSelectors, context });
            return this.parseGenerationResponse(response);
        } catch (error) {
            // eslint-disable-next-line no-console
            console.warn('[GuideMeFast] AI step generation failed:', error);
            return [];
        }
    }

    buildPersonalizationPrompt(step: TourStep, userContext: UserContext): string {
        const title = typeof step.title === 'function' ? '(dynamic title)' : step.title || '';
        const content = typeof step.content === 'function' ? '(dynamic content)' : step.content;

        return [
            'Personalize this product tour step for the user.',
            '',
            'Current step:',
            `- Title: ${title}`,
            `- Content: ${content}`,
            `- Importance: ${step.aiContext?.importance || 'medium'}`,
            `- Difficulty: ${step.aiContext?.difficulty || 'beginner'}`,
            '',
            'User context:',
            `- Role: ${userContext.role || step.aiContext?.userRole || 'unknown'}`,
            `- Experience: ${userContext.experience || 'beginner'}`,
            `- Preferences: ${JSON.stringify(userContext.preferences || {})}`,
            '',
            'Rules: keep the core message, match the user\'s skill level, stay under 60 words.',
            'Reply with JSON only: {"title": string, "content": string}',
        ].join('\n');
    }

    buildOptimizationPrompt(steps: TourStep[], userBehavior: UserBehavior): string {
        const list = steps
            .map((step, index) => {
                const title = typeof step.title === 'function' ? '(dynamic)' : step.title || '(untitled)';
                return `${index}: ${title} [importance: ${step.aiContext?.importance || 'medium'}]`;
            })
            .join('\n');

        return [
            'Optimize the order of this product tour based on user behaviour.',
            '',
            'Steps:',
            list,
            '',
            'User behaviour:',
            `- Completion rate: ${userBehavior.completionRate ?? 0}%`,
            `- Average time per step: ${userBehavior.avgTimePerStep ?? 0}s`,
            `- Frequently skipped steps: ${JSON.stringify(userBehavior.skipPatterns || [])}`,
            `- Drop-off points: ${JSON.stringify(userBehavior.dropOffPoints || [])}`,
            '',
            'You may reorder steps and drop low-importance ones; keep at least one step.',
            'Reply with JSON only: {"order": number[]} using the step indices above.',
        ].join('\n');
    }

    buildGenerationPrompt(targetSelectors: string[], context: Record<string, unknown>): string {
        return [
            'Write a short product tour for these UI elements.',
            '',
            `Elements (CSS selectors): ${targetSelectors.join(', ')}`,
            `Application type: ${context.appType || 'web application'}`,
            `User role: ${context.userRole || 'general user'}`,
            `Tour purpose: ${context.purpose || 'onboarding'}`,
            '',
            'Reply with a JSON array only. Each item:',
            '{"target": string, "title": string, "content": string, "placement": "top"|"bottom"|"left"|"right"}',
        ].join('\n');
    }

    async makeAIRequest(prompt: string, context: AIRequestContext): Promise<string> {
        if (this.config.onAIRequest) {
            return this.config.onAIRequest(prompt, context);
        }

        if (this.config.customEndpoint) {
            const headers: Record<string, string> = { 'Content-Type': 'application/json' };
            if (this.config.apiKey) {
                headers.Authorization = `Bearer ${this.config.apiKey}`;
            }

            const response = await fetch(this.config.customEndpoint, {
                method: 'POST',
                headers,
                body: JSON.stringify({ prompt, context }),
            });

            if (!response.ok) {
                throw new Error(`AI endpoint responded with HTTP ${response.status}`);
            }

            const contentType = (response.headers && response.headers.get('content-type')) || '';
            if (contentType.indexOf('application/json') === -1) {
                return response.text();
            }

            const data = await response.json();
            if (typeof data === 'string') {
                return data;
            }
            return data.response ?? data.content ?? JSON.stringify(data);
        }

        throw new Error('No AI request handler configured (set ai.onAIRequest or ai.customEndpoint)');
    }

    parsePersonalizationResponse(response: string): Partial<TourStep> {
        try {
            const parsed = extractJson(response) as Record<string, unknown>;
            const result: Partial<TourStep> = {};
            if (parsed && typeof parsed.title === 'string' && parsed.title.trim()) {
                result.title = parsed.title;
            }
            if (parsed && typeof parsed.content === 'string' && parsed.content.trim()) {
                // Step content is rendered as HTML: model output is only ever shown as text.
                result.content = escapeHtml(parsed.content);
            }
            return result;
        } catch {
            // eslint-disable-next-line no-console
            console.warn('[GuideMeFast] Could not parse AI personalization response');
            return {};
        }
    }

    parseOptimizationResponse(response: string, originalSteps: TourStep[]): TourStep[] {
        try {
            const parsed = extractJson(response) as { order?: unknown } | unknown[];
            const order = Array.isArray(parsed) ? parsed : (parsed as { order?: unknown }).order;
            if (!Array.isArray(order)) {
                return originalSteps;
            }

            const seen: Record<number, boolean> = {};
            const indices = order.filter((value): value is number => {
                const valid =
                    typeof value === 'number' &&
                    Number.isInteger(value) &&
                    value >= 0 &&
                    value < originalSteps.length &&
                    !seen[value];
                if (valid) {
                    seen[value as number] = true;
                }
                return valid;
            });

            return indices.length ? indices.map((index) => originalSteps[index]) : originalSteps;
        } catch {
            // eslint-disable-next-line no-console
            console.warn('[GuideMeFast] Could not parse AI optimization response');
            return originalSteps;
        }
    }

    parseGenerationResponse(response: string): TourStep[] {
        try {
            const parsed = extractJson(response);
            const items = Array.isArray(parsed) ? parsed : (parsed as { steps?: unknown }).steps;
            if (!Array.isArray(items)) {
                return [];
            }

            return items
                .filter(
                    (item): item is Record<string, unknown> =>
                        !!item &&
                        typeof item === 'object' &&
                        typeof (item as Record<string, unknown>).target === 'string' &&
                        typeof (item as Record<string, unknown>).content === 'string',
                )
                .map((item) => {
                    const step: TourStep = {
                        target: item.target as string,
                        content: escapeHtml(item.content as string),
                    };
                    if (typeof item.title === 'string') {
                        step.title = item.title;
                    }
                    if (PLACEMENTS.indexOf(item.placement as TourPlacement) !== -1) {
                        step.placement = item.placement as TourPlacement;
                    }
                    return step;
                });
        } catch {
            // eslint-disable-next-line no-console
            console.warn('[GuideMeFast] Could not parse AI generation response');
            return [];
        }
    }
}
