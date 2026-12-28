import { getSelector, openBuilder } from '../builder';
import type { BuilderOptions, TourBuilder } from '../builder';
import { openBuilder as openFromCdn } from '../cdn-builder';
import { button, flush, press, setRect, tooltip } from './helpers/dom';

const $ = <T extends HTMLElement = HTMLElement>(selector: string): T =>
    document.querySelector('guidemefast-builder')!.shadowRoot!.querySelector(selector) as T;
const byText = (text: string): HTMLButtonElement =>
    Array.from(document.querySelector('guidemefast-builder')!.shadowRoot!.querySelectorAll('button')).find(
        (el) => el.textContent === text,
    ) as HTMLButtonElement;
const type = (selector: string, value: string): void => {
    const field = $<HTMLInputElement>(selector);
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
};
const active = (): string | undefined =>
    document.querySelector('guidemefast-builder')!.shadowRoot!.activeElement?.id;
const select = (html: string, selector: string): string => {
    document.body.innerHTML = html;
    const element = document.querySelector(selector) as Element;
    const result = getSelector(element);
    expect(Array.from(document.querySelectorAll(result))).toEqual([element]);
    return result;
};

let builder: TourBuilder;
const open = (options?: BuilderOptions): TourBuilder => (builder = openBuilder(options));

beforeEach(() => sessionStorage.clear());
afterEach(() => builder?.close());

describe('getSelector', () => {
    it.each([
        ['<b data-tour="a" id="x"></b>', 'b', '[data-tour="a"]'],
        ['<b data-testid="say &quot;hi&quot;\\"></b>', 'b', '[data-testid="say \\"hi\\"\\\\"]'],
        ['<b id="search"></b>', 'b', '#search'],
        ['<b id="user.name"></b>', 'b', '#user\\.name'],
        ['<input name="email"><input name="city">', 'input', 'input[name="email"]'],
        ['<button aria-label="Close"></button><button></button>', 'button', 'button[aria-label="Close"]'],
        ['<b class="flex p-4 is-open price-tag css-1ab2c3"></b><b></b>', 'b', '.price-tag'],
        ['<b class="card main"></b><b class="card"></b><i class="main"></i>', 'b', '.card.main'],
        ['<div id="menu"><a></a></div><a></a>', 'a', '#menu a'],
        ['<ul id="list"><li></li><li class="wanted-x1y2z3"></li></ul>', '.wanted-x1y2z3', '#list > li:nth-of-type(2)'],
        ['<div><p><a></a></p></div><div><p><a></a></p></div>', 'div + div a', 'body > div:nth-of-type(2) > p > a'],
    ])('%s → %#', (html, element, expected) => {
        expect(select(html, element)).toBe(expected);
    });

    it.each([':r1:', '«r1»', '_r_1_', 'radix-3', 'mui-12', 'react-select-2-input', 'ember412', '550e8400-e29b', 'bdVaJa', 'x3f9ab1'])(
        'does not rely on the generated id %s',
        (id) => {
            document.body.innerHTML = '<main><p></p><p></p></main>';
            const element = document.querySelector('p') as Element;
            element.id = id;
            expect(getSelector(element)).toBe('body > main > p:nth-of-type(1)');
        },
    );

    it('uses a shared test attribute only together with something unique', () => {
        const html = '<div id="one"><i data-testid="row"></i></div><div id="two"><i data-testid="row"></i></div>';
        expect(select(html, '#two i')).toBe('#two [data-testid="row"]');
    });

    it('points at the host of a shadow tree', () => {
        document.body.innerHTML = '<div id="widget"></div>';
        const root = document.getElementById('widget')!.attachShadow({ mode: 'open' });
        root.innerHTML = '<button id="inside"></button>';
        expect(getSelector(root.firstChild as Element)).toBe('#widget');
    });

    it('handles the body', () => {
        expect(getSelector(document.body)).toBe('body');
    });
});

describe('editing', () => {
    it('adds a step from a typed selector and reports every edit', () => {
        document.body.innerHTML = '<p class="hit"></p><p class="hit"></p><p id="one"></p>';
        const onChange = jest.fn();
        open({ onChange });
        $('[aria-label="Add a blank step"]').click();
        expect(active()).toBe('target');

        type('#target', '.hit');
        expect($('#matches')).toHaveTextContent('2 matches');
        expect($('#step-0 .warning')).toHaveTextContent('2 matches');
        type('#target', 'p[');
        expect($('#matches')).toHaveTextContent('Not a valid CSS selector');
        type('#target', '#none');
        expect($('#step-0 .warning')).toHaveTextContent('No match');
        type('#target', '#one');
        expect($('#step-0 .warning')).toBeNull();

        type('#title', '<img src=x onerror=alert(1)>');
        type('#content', 'Text');
        expect($('#step-0 .title')).toHaveTextContent('<img src=x onerror=alert(1)>');
        expect($('img')).toBeNull();
        const placement = $<HTMLSelectElement>('#placement');
        placement.value = 'left';
        placement.dispatchEvent(new Event('change'));
        $('#advance').click();

        const expected = [
            { target: '#one', title: '<img src=x onerror=alert(1)>', content: 'Text', placement: 'left', advanceOn: 'click' },
        ];
        expect(builder.getSteps()).toEqual(expected);
        expect(onChange).toHaveBeenLastCalledWith(expected);
    });

    it('moves and deletes steps, keeps the focus useful and offers undo', () => {
        open({ steps: ['a', 'b', 'c'].map((title) => ({ title, content: '' })) });
        const titles = (): unknown[] => builder.getSteps().map((step) => step.title);

        $('#up-1').click();
        expect(titles()).toEqual(['b', 'a', 'c']);
        expect(active()).toBe('down-0');
        $('#down-0').click();
        $('#down-1').click();
        expect(titles()).toEqual(['a', 'c', 'b']);
        expect(active()).toBe('up-2');

        $('#step-1').click();
        byText('Delete').click();
        expect(titles()).toEqual(['a', 'b']);
        expect(active()).toBe('step-1');
        byText('Undo').click();
        expect(titles()).toEqual(['a', 'c', 'b']);
    });

    it('keeps key presses and clicks from the page', () => {
        const onPage = jest.fn();
        document.addEventListener('keydown', onPage);
        document.addEventListener('click', onPage);
        open();
        press('/', {}, $('#pick'));
        $('#tab-export').click();
        document.removeEventListener('keydown', onPage);
        document.removeEventListener('click', onPage);
        expect(onPage).not.toHaveBeenCalled();
    });

    it('collapses, and restores the focus on close', () => {
        document.body.innerHTML = '<button id="opener"></button>';
        const opener = document.getElementById('opener') as HTMLElement;
        opener.focus();
        const onClose = jest.fn();
        open({ steps: [{ content: 'x' }], onClose });
        $('[aria-label="Collapse"]').click();
        expect($('[aria-label="Expand"]')).toHaveAttribute('aria-expanded', 'false');
        $('[aria-label="Close the builder"]').click();
        expect(document.querySelector('guidemefast-builder')).toBeNull();
        expect(opener).toHaveFocus();
        builder.close();
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledWith([{ content: 'x' }]);
    });

    it('allows one builder at a time', () => {
        const onClose = jest.fn();
        openBuilder({ onClose });
        open();
        expect(onClose).toHaveBeenCalled();
        expect(document.querySelectorAll('guidemefast-builder')).toHaveLength(1);
    });

    it('turns element targets into selectors and keeps values set in code', () => {
        document.body.innerHTML = '<p id="one"></p>';
        const showIf = (): boolean => true;
        open({ steps: [{ target: document.getElementById('one') as Element, title: () => 'x', content: 'y', showIf }] });
        expect(builder.getSteps()[0]).toMatchObject({ target: '#one', showIf });
        $('#step-0').click();
        expect($<HTMLInputElement>('#title').readOnly).toBe(true);
        $('#tab-export').click();
        expect($('.warning')).toHaveTextContent('Left out 2 value(s)');
    });
});

describe('draft', () => {
    const steps = [{ title: 'Code', content: '' }];

    it('survives a reload until the steps in the code change', () => {
        open({ steps });
        $('#step-0').click();
        type('#title', 'Draft');
        builder.close();
        expect(open({ steps }).getSteps()[0].title).toBe('Draft');
        expect(open({ steps: [{ title: 'New', content: '' }] }).getSteps()[0].title).toBe('New');
    });

    it('can be turned off, and ignores unreadable data', () => {
        open({ persist: false });
        builder.setSteps(steps);
        expect(sessionStorage).toHaveLength(0);
        sessionStorage.setItem('guidemefast:builder', '{oops');
        expect(open().getSteps()).toEqual([]);
    });
});

describe('pick mode', () => {
    let under: Element;
    const shield = (): HTMLElement => $('.shield');
    const mouse = (name: string): boolean =>
        shield().dispatchEvent(new MouseEvent(name, { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }));

    beforeEach(() => {
        document.body.innerHTML = '<nav id="nav"><button id="save"><i></i></button></nav>';
        ['#nav', '#save', 'i'].forEach((selector) =>
            setRect(document.querySelector(selector) as Element, { top: 0, left: 0, width: 50, height: 50 }));
        under = document.querySelector('i') as Element;
        document.elementsFromPoint = () => [document.querySelector('guidemefast-builder') as Element, under];
    });

    it('selects the control under the pointer without clicking it', () => {
        const clicked = jest.fn();
        document.getElementById('save')!.addEventListener('click', clicked);
        open().pick();
        mouse('mousemove');
        expect($('.outline-label')).toHaveTextContent('#save');
        mouse('click');
        expect(clicked).not.toHaveBeenCalled();
        expect(builder.getSteps()).toEqual([{ target: '#save', content: '' }]);
        expect(shield()).toBeNull();
        expect($('.panel').hidden).toBe(false);
    });

    it('selects parents with the keyboard', () => {
        open().pick();
        mouse('mousemove');
        press('ArrowUp');
        expect($('.outline-label')).toHaveTextContent('#nav');
        press('ArrowDown');
        expect($('.outline-label')).toHaveTextContent('#save');
        press('ArrowUp');
        press('Enter');
        expect(builder.getSteps()[0].target).toBe('#nav');
    });

    it('cancels with Escape', () => {
        const event = jest.fn();
        open().pick();
        document.addEventListener('keydown', event);
        press('Escape');
        document.removeEventListener('keydown', event);
        expect(event).not.toHaveBeenCalled();
        expect(shield()).toBeNull();
        expect(builder.getSteps()).toEqual([]);
    });

    it('replaces the target of a step', () => {
        open({ steps: [{ target: '#old', content: 'x' }] });
        $('#step-0').click();
        $('#repick').click();
        mouse('click');
        expect(builder.getSteps()).toEqual([{ target: '#save', content: 'x' }]);
        expect($<HTMLInputElement>('#target').value).toBe('#save');
    });
});

describe('preview', () => {
    it('plays the tour without the callbacks of the app', async () => {
        const onEvent = jest.fn();
        const steps = [{ title: 'One', content: '<b>1</b>' }, { title: 'Two', content: '', url: '/elsewhere' }];
        open({ steps, config: { onEvent, id: 'app', persist: true } });
        let ended = false;
        const preview = builder.preview().then(() => (ended = true));
        await flush();
        expect(tooltip()).toHaveTextContent('One');
        expect($('.panel').hidden).toBe(true);
        button('next')!.click();
        await flush();
        expect(tooltip()).toHaveTextContent('Two');
        expect(ended).toBe(false);
        button('next')!.click();
        await preview;
        expect($('.panel').hidden).toBe(false);
        expect(onEvent).not.toHaveBeenCalled();
        expect(localStorage).toHaveLength(0);
        expect(builder.getSteps()[1].url).toBe('/elsewhere');
    });

    it('starts from the edited step and ends with the builder', async () => {
        open({ steps: [{ title: 'One', content: '' }, { title: 'Two', content: '' }] });
        $('#step-1').click();
        $('#preview-here').click();
        await flush();
        expect(tooltip()).toHaveTextContent('Two');
        builder.close();
        await flush();
        expect(tooltip()).toBeNull();
    });

    it('explains why there is nothing to show', async () => {
        await open().preview();
        expect($('.status')).toHaveTextContent('Add a step first');
        builder = openFromCdn({ steps: [{ content: 'x' }] });
        await builder.preview();
        expect($('.status')).toHaveTextContent('guidemefast.min.js');
    });
});

describe('export and import', () => {
    const nasty = 'It\'s "q" \\ `${x}` </script><!-- &amp;\nline\u2028two {y}';
    const steps = [{ target: '[data-x="a"]', title: nasty, content: '<p>ok</p>', placement: 'top' as const }];
    const config = { theme: 'dark' as const, cssVariables: { '--gmf-primary': '#fff' } };
    /** Evaluate the object literal in generated code. */
    // eslint-disable-next-line no-new-func
    const evaluate = (code: string): unknown => new Function(`return ${code}`)();

    beforeEach(() => open({ steps, config }));

    it('escapes texts in every format', () => {
        expect(JSON.parse(builder.exportAs('json'))).toEqual({ ...config, steps });

        const js = builder.exportAs('js');
        expect(evaluate(js.slice(js.indexOf('(') + 1, js.indexOf(');\n\ntour')))).toEqual({ ...config, steps });

        const react = builder.exportAs('react');
        expect(evaluate(react.slice(react.indexOf('config={') + 8, react.lastIndexOf('}\n        />')))).toEqual({ ...config, steps });

        const html = document.createElement('div');
        html.innerHTML = builder.exportAs('html');
        const element = html.querySelector('[data-guidemefast-auto]') as Element;
        expect(JSON.parse(element.getAttribute('data-guidemefast-config') as string)).toEqual({ ...config, steps });
        expect(html.children).toHaveLength(2);

        [js, react, builder.exportAs('json')].forEach((code) => {
            expect(code).not.toMatch(/<\/script|<!--|\u2028/);
        });
    });

    it('does not export the contents of a storage', () => {
        localStorage.setItem('token', 'secret');
        open({ steps, config: { persist: { storage: localStorage, once: true } } });
        localStorage.clear();
        expect(JSON.parse(builder.exportAs('json')).persist).toEqual({ once: true });
    });

    it('switches formats with the arrow keys and copies', async () => {
        const writeText = jest.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
        $('#tab-export').click();
        press('ArrowRight', {}, $('#tab-json'));
        expect($('#tab-js')).toHaveAttribute('aria-selected', 'true');
        byText('Copy').click();
        await flush();
        expect(writeText).toHaveBeenCalledWith(builder.exportAs('js'));
        expect($('.status')).toHaveTextContent('Copied');
    });

    it('selects the code when the clipboard is unavailable', async () => {
        Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
        $('#tab-export').click();
        byText('Copy').click();
        await flush();
        const code = $<HTMLTextAreaElement>('textarea');
        expect(code.selectionEnd).toBe(code.value.length);
        expect($('.status')).toHaveTextContent('Press Ctrl+C');
    });

    it('imports its own JSON and a plain list, with undo', () => {
        const json = builder.exportAs('json');
        const load = (text: string): void => {
            $('#tab-import').click();
            type('#json', text);
            byText('Import and replace steps').click();
        };
        load('[{"title":"Only"}]');
        expect(builder.getSteps()).toEqual([{ title: 'Only', content: '' }]);
        load(json.replace('dark', 'light'));
        expect(JSON.parse(builder.exportAs('json'))).toEqual({ ...config, theme: 'light', steps });
        byText('Undo').click();
        expect(JSON.parse(builder.exportAs('json'))).toEqual({ ...config, steps: [{ title: 'Only', content: '' }] });

        load('{oops');
        expect($('[role="alert"]')).toHaveTextContent('not valid JSON');
        load('{"a":1}');
        expect($('[role="alert"]')).toHaveTextContent('Expected a list');
        load('[1]');
        expect($('[role="alert"]')).toHaveTextContent('Step 1 is not an object');
        load('[{"title":2}]');
        expect($('[role="alert"]')).toHaveTextContent('Step 1: "title" must be text');
    });
});
