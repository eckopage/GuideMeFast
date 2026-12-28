/**
 * Edits options inside the source text of an object literal, so that comments,
 * functions and formatting survive. Not a parser: it only has to find the
 * properties of the outermost object and unbalanced brackets.
 */
(function () {
    'use strict';

    const CLOSERS = { '(': ')', '[': ']', '{': '}' };

    const isRegexStart = (source, index) => {
        const before = source.slice(0, index).replace(/\s+$/, '');
        return !before || /[=(,:[!&|?{};+]$|\breturn$/.test(before);
    };

    /** End of the string, comment, template or regex starting at `i`, or `i` when there is none. */
    const skipToken = (source, i) => {
        const char = source[i];
        const pair = source.slice(i, i + 2);
        if (pair === '//') {
            const end = source.indexOf('\n', i);
            return end === -1 ? source.length : end;
        }
        if (pair === '/*') {
            const end = source.indexOf('*/', i + 2);
            return end === -1 ? source.length : end + 2;
        }
        const quoted = char === '"' || char === '\'' || char === '`';
        if (!quoted && !(char === '/' && isRegexStart(source, i))) {
            return i;
        }
        let inClass = false;
        for (let j = i + 1; j < source.length; j++) {
            if (source[j] === '\\') {
                j++;
            } else if (char === '`' && source.slice(j, j + 2) === '${') {
                j = matching(source, j + 1);
            } else if (char === '/' && (source[j] === '[' || source[j] === ']')) {
                inClass = source[j] === '[';
            } else if (source[j] === char && !inClass) {
                return j + 1;
            } else if (source[j] === '\n' && char !== '`') {
                return j;
            }
        }
        return source.length;
    };

    /** Index of the bracket that closes the one at `open`. */
    function matching(source, open) {
        let depth = 0;
        for (let i = open; i < source.length; i++) {
            const end = skipToken(source, i);
            if (end > i) {
                i = end - 1;
            } else if ('([{'.indexOf(source[i]) !== -1) {
                depth++;
            } else if (')]}'.indexOf(source[i]) !== -1 && --depth === 0) {
                return i;
            }
        }
        return source.length;
    }

    const lineAt = (source, index) => source.slice(0, index).split('\n').length;

    /** Describe the first bracket problem in words, or return `null`. */
    const bracketProblem = (source) => {
        const open = [];
        for (let i = 0; i < source.length; i++) {
            const end = skipToken(source, i);
            if (end > i) {
                i = end - 1;
            } else if (CLOSERS[source[i]]) {
                open.push(i);
            } else if (')]}'.indexOf(source[i]) !== -1) {
                const start = open.pop();
                if (start === undefined) {
                    return `Line ${lineAt(source, i)}: this ${source[i]} has no opening bracket.`;
                }
                if (CLOSERS[source[start]] !== source[i]) {
                    return `Line ${lineAt(source, i)}: found ${source[i]} where ${CLOSERS[source[start]]} should close the ${source[start]} from line ${lineAt(source, start)}.`;
                }
            }
        }
        const last = open.pop();
        return last === undefined ? null : `Line ${lineAt(source, last)}: this ${source[last]} is never closed.`;
    };

    /** Properties of the outermost object with their positions. */
    const properties = (source) => {
        let open = 0;
        while (open < source.length && source[open] !== '{') {
            open = Math.max(open + 1, skipToken(source, open));
        }
        const close = matching(source, open);
        const list = [];
        let start = -1;
        let colon = -1;

        const finish = (end) => {
            if (start !== -1) {
                const trimmed = start + source.slice(start, end).replace(/\s+$/, '').length;
                const name = source.slice(start, colon === -1 ? trimmed : colon);
                const key = (name.match(/^\s*(?:async\s+)?["']?([\w$-]+)/) || [])[1];
                const gap = colon === -1 ? 0 : source.slice(colon + 1).match(/^\s*/)[0].length;
                list.push({ key, start, valueStart: colon === -1 ? start : colon + 1 + gap, end: trimmed });
            }
            start = -1;
            colon = -1;
        };

        for (let i = open + 1; i < close; i++) {
            const char = source[i];
            const end = skipToken(source, i);
            const comment = end > i && char === '/' && /[/*]/.test(source[i + 1]);
            if (start === -1 && !comment && !/[\s,]/.test(char)) {
                start = i;
            }
            if (end > i) {
                i = end - 1;
            } else if (CLOSERS[char]) {
                i = matching(source, i);
            } else if (char === ':' && colon === -1) {
                colon = i;
            } else if (char === ',') {
                finish(i);
            }
        }
        finish(close);
        return { open, close, list };
    };

    const find = (source, key) => properties(source).list.filter((property) => property.key === key)[0];

    /** Source text of an option, or `undefined`. `path` may reach into nested objects. */
    const get = (source, path) =>
        path.reduce((text, key) => {
            const property = text === undefined ? undefined : find(text, key);
            return property && text.slice(property.valueStart, property.end);
        }, source);

    const remove = (source, key) => {
        const property = find(source, key);
        if (!property) {
            return source;
        }
        const comma = source.slice(property.end).match(/^\s*,/);
        const before = source.slice(0, property.start);
        return comma
            ? before.replace(/[ \t]*\n?[ \t]*$/, '') + source.slice(property.end + comma[0].length)
            : before.replace(/,?\s*$/, '') + source.slice(property.end);
    };

    /** Write an option (`undefined` removes it) and return the new source. */
    const set = (source, path, text) => {
        const [key, ...rest] = path;
        const property = find(source, key);

        if (rest.length) {
            const inner = property ? source.slice(property.valueStart, property.end) : '{}';
            const next = inner[0] === '{' ? set(inner, rest, text) : inner;
            return set(source, [key], properties(next).list.length ? next : undefined);
        }
        if (text === undefined) {
            return remove(source, key);
        }
        if (property) {
            return source.slice(0, property.valueStart) + text + source.slice(property.end);
        }

        const { open, close, list } = properties(source);
        const isJson = /^\s*"/.test(source.slice(open + 1));
        const quote = isJson ? '"' : '\'';
        const name = isJson || !/^[\w$]+$/.test(key) ? quote + key + quote : key;
        if (!list.length) {
            return `${source.slice(0, open)}{ ${name}: ${text} }${source.slice(close + 1)}`;
        }
        // One property per line when the object already does that.
        const newline = source.slice(open + 1, list[0].start).match(/\n[ \t]*/);
        return `${source.slice(0, open + 1)}${newline ? newline[0] : ' '}${name}: ${text},${source.slice(open + 1)}`;
    };

    /** Source text for a value, functions included. */
    const stringify = (value, indent = '') => {
        const inner = `${indent}    `;
        if (typeof value === 'function') {
            return String(value);
        }
        if (typeof value === 'string') {
            return `'${JSON.stringify(value).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, '\\\'')}'`;
        }
        if (Array.isArray(value)) {
            return value.length ? `[\n${value.map((item) => `${inner}${stringify(item, inner)},\n`).join('')}${indent}]` : '[]';
        }
        if (value && typeof value === 'object') {
            const lines = Object.keys(value)
                .filter((key) => value[key] !== undefined)
                .map((key) => {
                    const text = stringify(value[key], inner);
                    // `when(event) { … }` is already a complete property.
                    const isMethod = typeof value[key] === 'function' && /^(async\s+)?[\w$]+\s*\(/.test(text) && !/^(async\s+)?function\b|^async\s*\(/.test(text);
                    const name = /^[A-Za-z_$][\w$]*$/.test(key) ? key : stringify(key);
                    return `${inner}${isMethod ? text : `${name}: ${text}`},\n`;
                });
            return lines.length ? `{\n${lines.join('')}${indent}}` : '{}';
        }
        return JSON.stringify(value) || 'undefined';
    };

    window.ConfigSource = { get, set, bracketProblem, stringify };
})();
