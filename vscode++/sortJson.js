// ##############################################################################
// Sort JSON: sorts the keys of every object in the selection, or the whole
// file, A to Z or Z to A. Arrays keep their order (objects inside them are
// sorted). Keys and numbers stay exactly as written: its own small parser,
// as JavaScript objects would put number-like keys first and round big
// numbers. A file with comments isn't sorted, as they would be lost.
// ##############################################################################

const vscode = require('vscode');

// Parses JSON into {type: 'object', entries: [[key text, value]]},
// {type: 'array', items: [values]} or {type: 'value', text}. Trailing commas
// are allowed (and dropped); comments are an error.
function parse(text) {
    let i = 0;
    const fail = message => {
        const line = text.slice(0, i).split('\n').length;
        throw new Error(`${message} on line ${line}`);
    };
    const space = () => {
        while (i < text.length) {
            if (/\s/.test(text[i]))
                i++;
            else if (text.startsWith('//', i) || text.startsWith('/*', i))
                fail('Has comments, which sorting would remove,');
            else
                break;
        }
    };
    const string = () => {
        const start = i++;
        while (i < text.length && text[i] !== '"')
            i += text[i] === '\\' ? 2 : 1;
        if (i >= text.length)
            fail('Unfinished string');
        i++;
        return text.slice(start, i);
    };
    const value = () => {
        space();
        const c = text[i];
        if (c === '{' || c === '[') {
            const object = c === '{';
            const node = object ? {type: 'object', entries: []} : {type: 'array', items: []};
            i++;
            for (;;) {
                space();
                if (text[i] === (object ? '}' : ']')) {
                    i++;
                    return node;
                }
                if (object) {
                    if (text[i] !== '"')
                        fail('Expected a key');
                    const key = string();
                    space();
                    if (text[i++] !== ':')
                        fail('Expected ":"');
                    node.entries.push([key, value()]);
                } else {
                    node.items.push(value());
                }
                space();
                if (text[i] === ',')
                    i++;
                else if (text[i] !== (object ? '}' : ']'))
                    fail(`Expected "," or "${object ? '}' : ']'}"`);
            }
        }
        if (c === '"')
            return {type: 'value', text: string()};
        const match = /^(?:-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(text.slice(i, i + 400));
        if (!match)
            fail('Unexpected text');
        i += match[0].length;
        return {type: 'value', text: match[0]};
    };
    const node = value();
    space();
    if (i < text.length)
        fail('Unexpected text after the JSON');
    return node;
}

// Keys compared without their quotes, ignoring case first.
function compareKeys(a, b) {
    const [x, y] = [JSON.parse(a), JSON.parse(b)];
    return x.localeCompare(y, undefined, {sensitivity: 'base', numeric: true}) || (x < y ? -1 : x > y ? 1 : 0);
}

function sort(node, direction) {
    if (node.type === 'object') {
        node.entries.forEach(([, v]) => sort(v, direction));
        node.entries.sort(([a], [b]) => direction * compareKeys(a, b));
    } else if (node.type === 'array') {
        node.items.forEach(v => sort(v, direction));
    }
    return node;
}

function print(node, indent, level = 0) {
    const pad = indent.repeat(level + 1), end = indent.repeat(level);
    if (node.type === 'object') {
        if (!node.entries.length)
            return '{}';
        return `{\n${node.entries.map(([k, v]) => `${pad}${k}: ${print(v, indent, level + 1)}`).join(',\n')}\n${end}}`;
    }
    if (node.type === 'array') {
        if (!node.items.length)
            return '[]';
        return `[\n${node.items.map(v => pad + print(v, indent, level + 1)).join(',\n')}\n${end}]`;
    }
    return node.text;
}

async function sortEditor(direction) {
    const editor = vscode.window.activeTextEditor;
    if (!editor)
        return;
    const document = editor.document;
    const selection = editor.selection;
    const range = selection.isEmpty
        ? new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length))
        : new vscode.Range(selection.start, selection.end);
    const text = document.getText(range);
    try {
        const {tabSize, insertSpaces} = editor.options;
        const indent = insertSpaces ? ' '.repeat(Number(tabSize)) : '\t';
        // A selection starting mid-line continues that line's indentation.
        const lineIndent = selection.isEmpty ? '' : document.lineAt(range.start.line).text.match(/^\s*/)[0];
        let sorted = print(sort(parse(text), direction), indent).replace(/\n/g, `\n${lineIndent}`);
        const leading = text.match(/^\s*/)[0], trailing = text.match(/\s*$/)[0];
        sorted = leading + sorted + trailing;
        if (sorted !== text)
            await editor.edit(edit => edit.replace(range, sorted));
    } catch (e) {
        vscode.window.showErrorMessage(`Sort JSON: ${e.message}.`);
    }
}

function activate(context) {
    context.subscriptions.push(
        vscode.commands.registerCommand('vscodeplusplus.sortJson', () => sortEditor(1)),
        vscode.commands.registerCommand('vscodeplusplus.sortJsonReverse', () => sortEditor(-1)));
}

module.exports = {activate, parse, sort, print};
