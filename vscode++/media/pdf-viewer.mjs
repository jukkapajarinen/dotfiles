// Runs in the PDF preview's webview, before PDF.js's viewer.mjs: sets the
// viewer's options when it starts, and opens the bytes the extension sends.

const vscode = acquireVsCodeApi();
const {base} = JSON.parse(document.getElementById('vscodeplusplus-pdf-config').dataset.config);

// The viewer announces itself to its parent page, which in a webview is the
// same origin as this one, and falls back to this page.
let configured = false;
const configure = () => {
    if (configured)
        return;
    configured = true;
    const options = window.PDFViewerApplicationOptions;
    options.set('disablePreferences', true);
    options.set('defaultUrl', '');
    options.set('disableHistory', true);
    options.set('enableScripting', false);
    options.set('supportsPrinting', false);
    options.set('viewerCssTheme', 2); // dark
    options.set('localeProperties', {lang: 'en-US'});
    options.set('cMapUrl', `${base}/web/cmaps/`);
    options.set('standardFontDataUrl', `${base}/web/standard_fonts/`);
    options.set('wasmUrl', `${base}/web/wasm/`);
    options.set('iccUrl', `${base}/web/iccs/`);
    options.set('imageResourcesPath', `${base}/web/images/`);
};
for (const target of [document, (() => { try { return parent.document; } catch { return null; } })()])
    target?.addEventListener('webviewerloaded', configure);

// A worker can't be started straight from the extension's files, which are
// on another origin, so start it from a copy of its code.
let worker = null;
async function workerPort() {
    if (!worker) {
        const code = await (await fetch(`${base}/build/pdf.worker.mjs`)).text();
        const url = URL.createObjectURL(new Blob([code], {type: 'text/javascript'}));
        worker = new Worker(url, {type: 'module'});
    }
    return worker;
}

window.addEventListener('message', async ({data: message}) => {
    const app = window.PDFViewerApplication;
    await app.initializedPromise;
    if (message.type === 'error') {
        document.body.textContent = `Can't open the PDF: ${message.message}`;
        return;
    }
    if (message.type !== 'open')
        return;
    // Keep the place when the file changes on disk.
    const view = app.pdfViewer?.pagesCount ? {
        page: app.page,
        scale: app.pdfViewer.currentScaleValue,
        top: app.pdfViewer.container.scrollTop,
    } : null;
    window.PDFViewerApplicationOptions.set('workerPort', await workerPort());
    await app.open({
        data: message.data,
        filename: message.filename,
        // Fonts and other data are fetched by this page, not the worker.
        useWorkerFetch: false,
        isEvalSupported: false,
    });
    if (view) {
        app.eventBus.on('pagesloaded', () => {
            app.pdfViewer.currentScaleValue = view.scale;
            app.pdfViewer.container.scrollTop = view.top;
        }, {once: true});
    }
});

window.addEventListener('load', async () => {
    await window.PDFViewerApplication.initializedPromise;
    vscode.postMessage({type: 'ready'});
});
