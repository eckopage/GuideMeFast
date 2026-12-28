import { escapeHtml } from '../core/dom';
import type { TourConfig, TourStep } from '../core/types';

export type ExportFormat = 'json' | 'js' | 'react' | 'html';

interface PlainTour {
    config: Record<string, unknown>;
    /** Values that only exist in code: functions and elements. */
    skipped: number;
}

/** The parts of a tour that can be written down. */
export function toPlain(config: Partial<TourConfig>, steps: TourStep[]): PlainTour {
    let skipped = 0;
    // The same order of keys in every step, whatever was edited first.
    const ordered = steps.map((step) => {
        const { id, url, target, title, content } = step;
        return Object.assign({ id, url, target, title, content }, step);
    });
    const json = JSON.stringify({ ...config, steps: ordered }, (_key, value) => {
        // A Storage object would serialize to everything the app has saved in it.
        if (typeof value === 'function' || value instanceof Element || value instanceof Storage) {
            skipped++;
            return undefined;
        }
        return value;
    });
    return { config: JSON.parse(json), skipped };
}

/** Keep `</script>` and `<!--` from ending or changing an inline script. Valid in JSON and JS strings. */
const scriptSafe = (code: string): string =>
    code
        .replace(/<(?=\/script|script|!--)/gi, '\\u003c')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029');

const toJson = (value: unknown): string => scriptSafe(JSON.stringify(value, null, 4));

const quote = (value: string): string =>
    `'${scriptSafe(JSON.stringify(value)).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, '\\\'')}'`;

/** Print plain data the way people write it: unquoted keys, single quotes, trailing commas. */
function toLiteral(value: unknown, indent: string): string {
    if (typeof value === 'string') {
        return quote(value);
    }
    if (!value || typeof value !== 'object') {
        return String(value);
    }
    const isArray = Array.isArray(value);
    const inner = `${indent}    `;
    const lines = Object.keys(value).map((key) => {
        const text = toLiteral((value as Record<string, unknown>)[key], inner);
        // `__proto__: x` would set the prototype instead of a property.
        const name = /^[A-Za-z_$][\w$]*$/.test(key) && key !== '__proto__' ? key : `[${quote(key)}]`;
        return `${inner}${isArray ? '' : `${name}: `}${text},\n`;
    });
    const open = isArray ? '[' : '{';
    const close = isArray ? ']' : '}';
    return lines.length ? `${open}\n${lines.join('')}${indent}${close}` : open + close;
}

export function exportTour(format: ExportFormat, config: Record<string, unknown>): string {
    switch (format) {
        case 'js':
            return `import GuideMeFast from 'guidemefast/vanilla';
import 'guidemefast/styles.css';

const tour = new GuideMeFast(${toLiteral(config, '')});

tour.start();
`;
        case 'react':
            return `import { useState } from 'react';
import { GuideMeFast } from 'guidemefast';
import 'guidemefast/styles.css';

export function ProductTour() {
    const [open, setOpen] = useState(true);

    return (
        <GuideMeFast
            isOpen={open}
            onClose={() => setOpen(false)}
            config={${toLiteral(config, '            ')}}
        />
    );
}
`;
        case 'html':
            // Single quotes around the attribute keep the JSON readable.
            return `<!-- Starts on page load. Add data-guidemefast-trigger="#button" to start it on click. -->
<div
    data-guidemefast-auto
    data-guidemefast-config='${escapeHtml(toJson(config)).replace(/&quot;/g, '"')}'
></div>
<script src="https://unpkg.com/guidemefast@5/dist/guidemefast.min.js"></script>
`;
        default:
            return `${toJson(config)}\n`;
    }
}

/** Read a list of steps or a whole config. Throws an `Error` with a message for the user. */
export function parseTour(json: string): { config: Partial<TourConfig>; steps: TourStep[] } {
    let data: unknown;
    try {
        data = JSON.parse(json);
    } catch (error) {
        throw new Error(`This is not valid JSON. ${(error as Error).message}`);
    }
    const isObject = (value: unknown): value is Record<string, unknown> =>
        !!value && typeof value === 'object' && !Array.isArray(value);
    const { steps, ...config } = (isObject(data) ? data : { steps: data }) as Partial<TourConfig>;
    if (!Array.isArray(steps)) {
        throw new Error('Expected a list of steps, or an object with "steps".');
    }
    steps.forEach((step: unknown, index) => {
        const problem = !isObject(step)
            ? 'is not an object'
            : ['target', 'title', 'content', 'url'].find(
                (key) => step[key] !== undefined && typeof step[key] !== 'string',
            );
        if (problem) {
            throw new Error(`Step ${index + 1}${isObject(step) ? `: "${problem}" must be text` : ` ${problem}`}.`);
        }
    });
    return { config, steps: steps.map((step) => ({ ...step, content: step.content || '' })) };
}
