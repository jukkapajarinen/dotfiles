// ##############################################################################
// PDF preview: opens .pdf files in Mozilla's PDF.js viewer (pdfjs/, Apache
// License 2.0) inside a webview. The file is read here and handed to the
// viewer as bytes, and handed again when it changes on disk.
// ##############################################################################

const vscode = require('vscode');

const VIEW_TYPE = 'vscodeplusplus.pdfPreview';

function escapeAttribute(text) {
    return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

class PdfPreviewProvider {
    constructor(context) {
        this.extensionUri = context.extensionUri;
        this.pdfjs = vscode.Uri.joinPath(context.extensionUri, 'pdfjs');
        this.media = vscode.Uri.joinPath(context.extensionUri, 'media');
    }

    openCustomDocument(uri) {
        return {uri, dispose() {}};
    }

    async resolveCustomEditor(document, panel) {
        const webview = panel.webview;
        webview.options = {enableScripts: true, localResourceRoots: [this.pdfjs, this.media]};
        webview.html = await this.html(webview);

        const send = async () => {
            try {
                const data = await vscode.workspace.fs.readFile(document.uri);
                webview.postMessage({type: 'open', data, filename: document.uri.path.split('/').pop()});
            } catch (e) {
                webview.postMessage({type: 'error', message: e.message});
            }
        };
        const folder = vscode.Uri.joinPath(document.uri, '..');
        const watcher = vscode.workspace.createFileSystemWatcher(
            new vscode.RelativePattern(folder, document.uri.path.split('/').pop()));
        const disposables = [
            watcher,
            watcher.onDidChange(send),
            watcher.onDidCreate(send),
            webview.onDidReceiveMessage(message => {
                if (message.type === 'ready')
                    send();
            }),
        ];
        panel.onDidDispose(() => disposables.forEach(d => d.dispose()));
    }

    // PDF.js's own viewer page, with its files loaded from the extension, a
    // content security policy for the webview, and our script and colours.
    async html(webview) {
        const bytes = await vscode.workspace.fs.readFile(vscode.Uri.joinPath(this.pdfjs, 'web', 'viewer.html'));
        const base = webview.asWebviewUri(this.pdfjs).toString();
        const media = webview.asWebviewUri(this.media).toString();
        const csp = [
            "default-src 'none'",
            `script-src ${webview.cspSource} 'wasm-unsafe-eval'`,
            'worker-src blob:',
            `style-src ${webview.cspSource}`,
            `img-src ${webview.cspSource} blob: data:`,
            `font-src ${webview.cspSource} data:`,
            `connect-src ${webview.cspSource} blob: data:`,
            "base-uri 'none'",
            "form-action 'none'",
        ].join('; ');
        const config = escapeAttribute(JSON.stringify({base}));

        let html = new TextDecoder().decode(bytes);
        const replace = (from, to) => {
            if (!html.includes(from))
                throw new Error(`PDF.js viewer.html has no ${from}`);
            html = html.replace(from, to);
        };
        // Two policies would both apply, so take out PDF.js's own.
        const policy = /<meta\s+http-equiv="Content-Security-Policy"[^>]*>/;
        if (!policy.test(html))
            throw new Error('PDF.js viewer.html has no Content-Security-Policy');
        html = html.replace(policy, '');
        replace('<head>', `<head>\n<meta http-equiv="Content-Security-Policy" content="${csp}">\n` +
            `<meta id="vscodeplusplus-pdf-config" data-config="${config}">`);
        replace('href="locale/locale.json"', `href="${base}/web/locale/locale.json"`);
        replace('src="../build/pdf.mjs"', `src="${base}/build/pdf.mjs"`);
        replace('href="viewer.css"', `href="${base}/web/viewer.css" />\n<link rel="stylesheet" href="${media}/pdf-viewer.css"`);
        replace('<script src="viewer.mjs" type="module"></script>',
            `<script src="${media}/pdf-viewer.mjs" type="module"></script>\n` +
            `<script src="${base}/web/viewer.mjs" type="module"></script>`);
        return html;
    }
}

function activate(context) {
    context.subscriptions.push(vscode.window.registerCustomEditorProvider(
        VIEW_TYPE, new PdfPreviewProvider(context),
        {webviewOptions: {retainContextWhenHidden: true}, supportsMultipleEditorsPerDocument: true}));
}

module.exports = {activate};
