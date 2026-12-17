#!/usr/bin/env python3
# ##############################################################################
# Makes VS Code's title bar like a GTK title bar: 47px tall instead of 35px,
# and its menus (File, Edit, Selection...) in the GTK interface font's size
# instead of 13px. VS Code has no settings for either: the height is a
# constant in the workbench code and the size is in its stylesheet, so this
# edits VS Code's own files, keeps the originals next to them
# (*.vscodeplusplus-orig) and updates product.json's checksums, so VS Code
# doesn't call its installation corrupt. A VS Code update replaces the files,
# after which the extension offers to run this again.
#
#   patch.py status|apply|revert [VS Code's resources/app directory] [menu font size in px]
#
# status exits 0 when patched with these settings, 1 when not (or patched with
# others), 2 when this VS Code version's code doesn't look as expected. apply
# replaces a patch with other settings. apply and revert need write access to
# VS Code's files (the extension runs them with pkexec).
# ##############################################################################

import base64
import hashlib
import json
import os
import re
import shutil
import sys

HEIGHT = 47
DEFAULT_MENU_FONT_SIZE = 14.67  # Ubuntu Sans 11pt, GNOME's default
MARKER_NAMES = ['vscodeplusplus-titlebar', 'dotfiles-titlebar']  # current, then older
JS = 'vs/workbench/workbench.desktop.main.js'
CSS = 'vs/workbench/workbench.desktop.main.css'
ORIG = '.vscodeplusplus-orig'
OLD_ORIGS = ['.dotfiles-orig']


def marker(menu_font_size):
    return f'/*{MARKER_NAMES[0]} {HEIGHT}px menu {menu_font_size}px*/'


def read(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def write(path, text):
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text)


def checksum(path):
    with open(path, 'rb') as f:
        return base64.b64encode(hashlib.sha256(f.read()).digest()).decode().rstrip('=')


def patch_js(js, mark):
    # The title bar part's height: the constant with the command center shown,
    # 30 without. The same constant places the notifications under the bar.
    #   get minimumHeight(){let e=...,t=this.isCommandCenterVisible||e?wxe:30;
    getter = re.compile(r'(this\.isCommandCenterVisible\|\|[\w$]+\?)([\w$]+):30\b')
    found = getter.findall(js)
    if len(found) != 1:
        raise ValueError('title bar height not found')
    name = found[0][1]
    constant = re.compile(r'\bvar %s=35;' % re.escape(name))
    if len(constant.findall(js)) != 1:
        raise ValueError(f'title bar height constant {name} not found')
    js = constant.sub(f'var {name}={HEIGHT}{mark};', js)
    return getter.sub(lambda m: f'{m.group(1)}{name}:{name}', js)


def patch_css(css, mark, menu_font_size):
    # Window controls fall back to 35px before the window reports its own.
    css = css.replace('env(titlebar-area-height,35px)', f'env(titlebar-area-height,{HEIGHT}px)')
    # The menu names in the title bar; their opened menus keep their size.
    return css + (f'\n{mark}\n.monaco-workbench .part.titlebar .menubar>.menubar-menu-button>.menubar-menu-title'
                  f'{{font-size:{menu_font_size}px}}\n')


def applied_marker(app):
    # The patch's marker in VS Code's code, or None when it isn't patched.
    js = read(os.path.join(app, 'out', JS))
    found = re.search(r'/\*(?:%s)[^*]*\*/' % '|'.join(map(re.escape, MARKER_NAMES)), js)
    return found and found.group(0)


def set_checksums(app):
    product_path = os.path.join(app, 'product.json')
    product = json.loads(read(product_path))
    for name in (JS, CSS):
        if name in product.get('checksums', {}):
            product['checksums'][name] = checksum(os.path.join(app, 'out', name))
    write(product_path, json.dumps(product, indent='\t'))


def apply(app, menu_font_size):
    mark = marker(menu_font_size)
    applied = applied_marker(app)
    if applied == mark:
        print('already patched')
        return
    if applied:
        # Patched with other settings: start again from the originals.
        if not revert(app):
            raise ValueError('patched with other settings, but the original files are missing')
    paths = {name: os.path.join(app, 'out', name) for name in (JS, CSS)}
    # Check everything before changing anything.
    patched = {
        JS: patch_js(read(paths[JS]), mark),
        CSS: patch_css(read(paths[CSS]), mark, menu_font_size),
    }
    product_path = os.path.join(app, 'product.json')
    for path in [*paths.values(), product_path]:
        shutil.copy2(path, path + ORIG)
    for name, text in patched.items():
        write(paths[name], text)
    set_checksums(app)
    print(f'patched: title bar {HEIGHT}px, menus {menu_font_size}px')


def revert(app):
    restored = False
    for path in [os.path.join(app, 'out', JS), os.path.join(app, 'out', CSS), os.path.join(app, 'product.json')]:
        for orig in [ORIG, *OLD_ORIGS]:
            if os.path.exists(path + orig):
                os.replace(path + orig, path)
                restored = True
                break
    return restored


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ('status', 'apply', 'revert'):
        print('usage: patch.py status|apply|revert [app dir] [menu font size in px]')
        return 2
    app = sys.argv[2] if len(sys.argv) > 2 else '/usr/share/code/resources/app'
    try:
        menu_font_size = round(float(sys.argv[3]), 2) if len(sys.argv) > 3 else DEFAULT_MENU_FONT_SIZE
        if sys.argv[1] == 'status':
            applied = applied_marker(app)
            if applied == marker(menu_font_size):
                print('patched')
                return 0
            if applied:
                print('patched with other settings')
                return 1
            patch_js(read(os.path.join(app, 'out', JS)), '')
            print('not patched')
            return 1
        if sys.argv[1] == 'apply':
            apply(app, menu_font_size)
        else:
            print('reverted' if revert(app) else 'nothing to revert')
        return 0
    except (OSError, ValueError) as e:
        print(f'error: {e}', file=sys.stderr)
        return 2


if __name__ == '__main__':
    sys.exit(main())
