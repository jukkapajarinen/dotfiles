// ##############################################################################
// Colour highlighting: colour values in any file (#rgb, #rgba, #rrggbb,
// #rrggbbaa, rgb(), rgba(), hsl(), hsla()) get their own colour as background,
// with black or white text, whichever reads better on it.
// ##############################################################################

const vscode = require('vscode');

const MAX_LENGTH = 2_000_000; // characters; bigger files aren't scanned
const DELAY = 150; // ms after typing before rescanning

const NUMBER = String.raw`[+-]?(?:\d+\.?\d*|\.\d+)`;
const PATTERN = new RegExp([
    // Not "&#123;" (HTML entities) or a "#" inside a word.
    String.raw`(?<![\w&])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])`,
    String.raw`\b(?:rgba?|hsla?)\(\s*${NUMBER}(?:deg|%)?(?:\s*[,\s]\s*${NUMBER}%?){2}(?:\s*[,/]\s*${NUMBER}%?)?\s*\)`,
].join('|'), 'g');

// A colour text as [r, g, b, a] (0-255, a 0-1), or null.
function parse(text) {
    if (text.startsWith('#')) {
        let hex = text.slice(1);
        if (hex.length <= 4)
            hex = [...hex].map(c => c + c).join('');
        const [r, g, b, a = 255] = hex.match(/../g).map(h => parseInt(h, 16));
        return [r, g, b, a / 255];
    }
    const name = text.slice(0, text.indexOf('(')).toLowerCase();
    const parts = text.slice(text.indexOf('(') + 1, -1).split(/[\s,/]+/).filter(Boolean);
    const value = (part, scale) => part.endsWith('%') ? parseFloat(part) / 100 * scale : parseFloat(part);
    const alpha = parts[3] === undefined ? 1 : Math.min(1, Math.max(0, value(parts[3], 1)));
    if (name.startsWith('rgb'))
        return [...parts.slice(0, 3).map(p => Math.min(255, Math.max(0, value(p, 255)))), alpha];

    const h = (((parseFloat(parts[0]) % 360) + 360) % 360) / 360;
    const s = Math.min(1, Math.max(0, value(parts[1], 1)));
    const l = Math.min(1, Math.max(0, value(parts[2], 1)));
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const channel = t => {
        t = (t + 1) % 1;
        const v = t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
        return Math.round(v * 255);
    };
    return [channel(h + 1 / 3), channel(h), channel(h - 1 / 3), alpha];
}

// Black or white text: on a see-through colour judge what shows through too,
// taken as the dark editor background.
function textColor([r, g, b, a]) {
    const editor = [14, 12, 41];
    const [R, G, B] = [r, g, b].map((v, i) => v * a + editor[i] * (1 - a));
    const luminance = (0.299 * R + 0.587 * G + 0.114 * B) / 255;
    return luminance > 0.55 ? '#000000' : '#ffffff';
}

function activate(context) {
    const types = new Map(); // css colour -> decoration type
    const typeFor = rgba => {
        const css = `rgba(${rgba.slice(0, 3).map(Math.round).join(', ')}, ${rgba[3]})`;
        if (!types.has(css)) {
            types.set(css, vscode.window.createTextEditorDecorationType({
                backgroundColor: css,
                color: textColor(rgba),
                borderRadius: '3px',
            }));
        }
        return types.get(css);
    };

    const refresh = editor => {
        const document = editor.document;
        const text = document.getText();
        const ranges = new Map(); // decoration type -> ranges
        if (text.length <= MAX_LENGTH) {
            for (const match of text.matchAll(PATTERN)) {
                const rgba = parse(match[0]);
                if (!rgba || rgba.some(Number.isNaN))
                    continue;
                const type = typeFor(rgba);
                if (!ranges.has(type))
                    ranges.set(type, []);
                ranges.get(type).push(new vscode.Range(document.positionAt(match.index), document.positionAt(match.index + match[0].length)));
            }
        }
        for (const type of types.values())
            editor.setDecorations(type, ranges.get(type) ?? []);
    };

    const timers = new Map(); // document -> pending rescan
    const refreshDocument = document => {
        clearTimeout(timers.get(document));
        timers.set(document, setTimeout(() => {
            timers.delete(document);
            vscode.window.visibleTextEditors.filter(e => e.document === document).forEach(refresh);
        }, DELAY));
    };

    context.subscriptions.push(
        vscode.window.onDidChangeVisibleTextEditors(editors => editors.forEach(refresh)),
        vscode.workspace.onDidChangeTextDocument(event => refreshDocument(event.document)),
        vscode.workspace.onDidCloseTextDocument(document => {
            clearTimeout(timers.get(document));
            timers.delete(document);
        }),
        {dispose: () => types.forEach(type => type.dispose())});
    vscode.window.visibleTextEditors.forEach(refresh);
}

module.exports = {activate, parse, PATTERN};
