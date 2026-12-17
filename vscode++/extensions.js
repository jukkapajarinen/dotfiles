// ##############################################################################
// Extensions: the ones listed in extensions.txt (one id per line, # for
// comments) are installed when they aren't yet: on startup and whenever the
// list changes. The list is read from the dotfiles repo (build.py records
// where it is), so editing it there is enough; the copy packed into this
// extension is the fallback. build.py also makes the list this extension's
// extension pack, so installing vscode++ installs them too.
// ##############################################################################

const vscode = require('vscode');
const fs = require('fs');
const os = require('os');
const path = require('path');

// The repo's extensions.txt if it is there, else the packed copy.
function listFile(context) {
    const source = context.extension.packageJSON.vscodeplusplus?.source;
    const repoList = source && path.join(source, 'extensions.txt');
    return repoList && fs.existsSync(repoList) ? repoList : path.join(__dirname, 'extensions.txt');
}

// The ids in the list, without this extension itself.
function listed(file, selfId) {
    return fs.readFileSync(file, 'utf8')
        .split('\n').map(line => line.replace(/#.*/, '').trim())
        .filter(id => id && id.toLowerCase() !== selfId.toLowerCase());
}

// Installed extensions, disabled ones too: VS Code's own record of them, as
// its API only lists enabled ones.
function installedIds() {
    const ids = new Set(vscode.extensions.all.map(e => e.id.toLowerCase()));
    const dir = process.env.VSCODE_EXTENSIONS || path.join(os.homedir(), '.vscode', 'extensions');
    try {
        for (const entry of JSON.parse(fs.readFileSync(path.join(dir, 'extensions.json'), 'utf8')))
            ids.add(entry.identifier.id.toLowerCase());
    } catch {
        // Only the enabled ones, then.
    }
    return ids;
}

let running = false;

async function installMissing(context) {
    if (running)
        return;
    running = true;
    try {
        const installed = installedIds();
        const missing = listed(listFile(context), context.extension.id)
            .filter(id => !installed.has(id.toLowerCase()));
        if (!missing.length)
            return;

        const done = [], failed = [];
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'vscode++: installing extensions',
        }, async progress => {
            for (const id of missing) {
                progress.report({message: id});
                try {
                    await vscode.commands.executeCommand('workbench.extensions.installExtension', id);
                    done.push(id);
                } catch (e) {
                    failed.push(`${id} (${e.message})`);
                }
            }
        });
        if (done.length)
            vscode.window.showInformationMessage(`vscode++: installed ${done.join(', ')}.`);
        if (failed.length)
            vscode.window.showWarningMessage(`vscode++: couldn't install ${failed.join(', ')}.`);
    } catch (e) {
        vscode.window.showWarningMessage(`vscode++: can't read the extension list: ${e.message}`);
    } finally {
        running = false;
    }
}

function activate(context) {
    const file = listFile(context);
    let timer = null;
    const changed = () => {
        clearTimeout(timer);
        timer = setTimeout(() => installMissing(context), 1000);
    };
    // A file watcher, as the repo is usually outside the open workspace.
    fs.watchFile(file, {interval: 2000}, changed);
    context.subscriptions.push(
        {dispose: () => { fs.unwatchFile(file, changed); clearTimeout(timer); }},
        vscode.commands.registerCommand('vscodeplusplus.installExtensions', () => installMissing(context)));
    installMissing(context);
}

module.exports = {activate, listed};
