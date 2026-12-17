// ##############################################################################
// Title bar: keeps VS Code's title bar like a GTK title bar: as tall, and
// its menus in the GTK interface font's size. Both can only be changed in
// VS Code's own files (see patch.py), and a VS Code update replaces them, so
// on startup this checks the patch and offers to apply it again (or again
// with a new size after the GTK font changed), asking for the admin password
// with pkexec.
// ##############################################################################

const vscode = require('vscode');
const path = require('path');
const {execFile} = require('child_process');

const PATCH = path.join(__dirname, 'patch.py');
const APP_DIR = vscode.env.appRoot; // VS Code's resources/app directory

// The GTK interface font's size in px, as GTK draws it: its points (the
// number ending the font name, "Ubuntu Sans 11") at 96 dpi, times GNOME's text
// scaling.
async function gtkFontSize() {
    const get = async key => (await run('gsettings', ['get', 'org.gnome.desktop.interface', key])).output.replace(/'/g, '');
    const points = parseFloat((await get('font-name')).split(' ').pop());
    const scaling = parseFloat(await get('text-scaling-factor'));
    if (!(points > 0))
        return null;
    return Math.round(points * (scaling > 0 ? scaling : 1) * 96 / 72 * 100) / 100;
}

function run(command, args) {
    return new Promise(resolve => {
        execFile(command, args, (error, stdout, stderr) =>
            resolve({code: error ? error.code ?? 1 : 0, output: `${stdout}${stderr}`.trim()}));
    });
}

async function patch(action) {
    const fontSize = await gtkFontSize();
    // VS Code runs with no_new_privs set, which stops pkexec from becoming
    // root ("pkexec must be setuid root"). The user's systemd starts it
    // outside VS Code's process tree, without that flag, and passes its output
    // and exit code back.
    const {code, output} = await run('systemd-run', [
        '--user', '--wait', '--pipe', '--quiet', '--collect',
        'pkexec', '/usr/bin/python3', PATCH, action, APP_DIR, ...(fontSize ? [String(fontSize)] : []),
    ]);
    if (code !== 0) {
        vscode.window.showErrorMessage(`vscode++ title bar: ${output || 'cancelled'}`);
        return;
    }
    const choice = await vscode.window.showInformationMessage(
        `vscode++ title bar: ${output}. Restart VS Code to see it.`, 'Quit VS Code');
    if (choice)
        vscode.commands.executeCommand('workbench.action.quit');
}

async function activate(context) {
    context.subscriptions.push(
        vscode.commands.registerCommand('vscodeplusplus.titlebarApply', () => patch('apply')),
        vscode.commands.registerCommand('vscodeplusplus.titlebarRevert', () => patch('revert')));

    const fontSize = await gtkFontSize();
    const {code, output} = await run('/usr/bin/python3', [PATCH, 'status', APP_DIR, ...(fontSize ? [String(fontSize)] : [])]);
    if (code === 0)
        return;
    if (code !== 1) {
        vscode.window.showWarningMessage(`vscode++ title bar: this VS Code version can't be patched (${output}).`);
        return;
    }
    // Ask once per VS Code version and font size.
    const key = `declined-${vscode.version}-${fontSize}`;
    if (context.globalState.get(key))
        return;
    const choice = await vscode.window.showInformationMessage(
        output === 'patched with other settings'
            ? 'vscode++ title bar: update the patch, so the menus are in the GTK font size too? This edits VS Code\'s files and asks for the admin password.'
            : 'vscode++ title bar: make it like GTK title bars (taller, menus in the GTK font size)? This edits VS Code\'s files and asks for the admin password.',
        'Apply', 'Not Now');
    if (choice === 'Apply')
        patch('apply');
    else if (choice === 'Not Now')
        context.globalState.update(key, true);
}

module.exports = {activate};
