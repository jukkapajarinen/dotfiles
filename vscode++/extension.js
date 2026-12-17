// ##############################################################################
// vscode++, the dotfiles VS Code extension: the extensions in extensions.txt
// (extensions.js), colour highlighting (colors.js), Sort JSON
// (sortJson.js), a PDF preview (pdfPreview.js with Mozilla's PDF.js in
// pdfjs/) and the GTK-height title bar (titlebar.js, patch.py). Installed by
// INSTALL.sh. Changing it: bump the version in package.json and run
// INSTALL.sh again, or build.py and code --install-extension.
// ##############################################################################

const colors = require('./colors');
const extensions = require('./extensions');
const pdfPreview = require('./pdfPreview');
const sortJson = require('./sortJson');
const titlebar = require('./titlebar');

function activate(context) {
    colors.activate(context);
    sortJson.activate(context);
    pdfPreview.activate(context);
    titlebar.activate(context);
    extensions.activate(context);
}

module.exports = {activate};
