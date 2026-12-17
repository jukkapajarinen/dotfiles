import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Cairo from 'cairo';

import config from './settings.js';

// Inside GNOME Shell this is an extension. Outside it (`gjs -m extension.js`,
// used by INSTALL.sh) the Shell modules are missing and the settings are applied
// straight away to the current session.
const {Extension} = await import('resource:///org/gnome/shell/extensions/extension.js')
    .catch(() => ({Extension: null}));
const Main = Extension ? await import('resource:///org/gnome/shell/ui/main.js') : null;
const St = Extension ? (await import('gi://St')).default : null;
const Shell = Extension ? (await import('gi://Shell')).default : null;
const Meta = Extension ? (await import('gi://Meta')).default : null;
const Mtk = Extension ? (await import('gi://Mtk')).default : null;
const Background = Extension ? await import('resource:///org/gnome/shell/ui/background.js') : null;
const PopupMenu = Extension ? await import('resource:///org/gnome/shell/ui/popupMenu.js') : null;
const PanelMenu = Extension ? await import('resource:///org/gnome/shell/ui/panelMenu.js') : null;
const DND = Extension ? await import('resource:///org/gnome/shell/ui/dnd.js') : null;
const AppDisplay = Extension ? await import('resource:///org/gnome/shell/ui/appDisplay.js') : null;
const AppFavorites = Extension ? await import('resource:///org/gnome/shell/ui/appFavorites.js') : null;
const Clutter = Extension ? (await import('gi://Clutter')).default : null;
const Cogl = Extension ? (await import('gi://Cogl')).default : null;
const ModalDialog = Extension ? await import('resource:///org/gnome/shell/ui/modalDialog.js') : null;
const EndSessionDialog = Extension ? await import('resource:///org/gnome/shell/ui/endSessionDialog.js') : null;
const OsdWindow = Extension ? await import('resource:///org/gnome/shell/ui/osdWindow.js') : null;
const SwitcherPopup = Extension ? await import('resource:///org/gnome/shell/ui/switcherPopup.js') : null;
const Graphene = Extension ? (await import('gi://Graphene')).default : null;
const WorkspaceSwitcherPopup = Extension ? await import('resource:///org/gnome/shell/ui/workspaceSwitcherPopup.js') : null;
const BarLevel = Extension ? await import('resource:///org/gnome/shell/ui/barLevel.js') : null;
const QuickSettings = Extension ? await import('resource:///org/gnome/shell/ui/quickSettings.js') : null;

const UUID = 'gnome++@jukkapajarinen.com';

const CUSTOM_KEYBINDING_SCHEMA = 'org.gnome.settings-daemon.plugins.media-keys.custom-keybinding';
const CUSTOM_KEYBINDINGS_PATH = '/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings';

// The extension directory is symlinked from the dotfiles repo, so resolve the
// link to find the extension's folder in the repo (the theme's gtk.css is
// linked from there), and the repo root above it (images/).
function realDir(extensionDir) {
    const info = extensionDir.query_info('standard::is-symlink,standard::symlink-target', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null);
    return info.get_is_symlink() ? extensionDir.get_parent().resolve_relative_path(info.get_symlink_target()) : extensionDir;
}

const EXTENSION_DIR = realDir(Gio.File.new_for_uri(import.meta.url).get_parent());

// A fixed Ptyxis profile, so the same id works on every machine.
const PTYXIS_PROFILE = '0873604f9ef74146a50501a8dab47438';
const PTYXIS_PROFILE_SCHEMA = `org.gnome.Ptyxis.Profile:/org/gnome/Ptyxis/Profiles/${PTYXIS_PROFILE}/`;

// ##############################################################################
// Gnome configurations: [schema, key, value in GVariant text format]
// ##############################################################################
const SETTINGS = [
    // Dark style, Yaru's blue GTK 3 and icon themes, blue accent
    ['org.gnome.desktop.interface', 'color-scheme', "'prefer-dark'"],
    ['org.gnome.desktop.interface', 'gtk-theme', "'Yaru-blue-dark'"],
    ['org.gnome.desktop.interface', 'icon-theme', "'Yaru-blue-dark'"],
    ['org.gnome.desktop.interface', 'accent-color', "'blue'"],
    ['org.gnome.desktop.input-sources', 'sources', "[('xkb', 'fi+mac')]"],
    // Ubuntu's tiling assistant would clash with the extension's own tiling mode.
    ['org.gnome.shell', 'disabled-extensions', "['ubuntu-dock@ubuntu.com', 'tiling-assistant@ubuntu.com']"],
    ['org.gnome.desktop.peripherals.mouse', 'natural-scroll', 'true'],
    // No app grid folders: every app at the top level. An explicit empty list,
    // as an unset one makes the shell recreate its default folders.
    ['org.gnome.desktop.app-folders', 'folder-children', '[]'],
    ['org.gnome.desktop.calendar', 'show-weekdate', 'true'],
    ['org.gnome.desktop.default-applications.terminal', 'exec', "'ptyxis'"],
    ['org.gnome.desktop.interface', 'clock-show-seconds', 'true'],
    ['org.gnome.desktop.interface', 'clock-show-weekday', 'true'],
    ['org.gnome.desktop.interface', 'clock-format', "'24h'"],
    ['org.gnome.desktop.datetime', 'automatic-timezone', 'false'],
    ['org.gnome.desktop.wm.preferences', 'num-workspaces', '4'],
    ['org.gnome.mutter', 'dynamic-workspaces', 'false'],
    ['org.gnome.mutter', 'workspaces-only-on-primary', 'false'],
    // Multitasking > Active Screen Edges: no resizing windows dragged to the edges.
    ['org.gnome.mutter', 'edge-tiling', 'false'],
    ['org.gnome.shell.extensions.ding', 'start-corner', "'top-left'"],
    ['org.gnome.shell.extensions.ding', 'show-home', 'true'],
    ['org.gnome.shell.extensions.ding', 'show-trash', 'true'],
    ['org.gnome.shell.extensions.ding', 'show-volumes', 'false'],
    ['org.gnome.shell.extensions.ding', 'show-network-volumes', 'false'],
    ['org.gtk.gtk4.Settings.FileChooser', 'show-hidden', 'true'],

    // ##########################################################################
    // Ptyxis terminal (its palette is ptyxis.palette, linked by INSTALL.sh)
    // ##########################################################################
    ['org.gnome.Ptyxis', 'restore-session', 'false'],
    ['org.gnome.Ptyxis', 'toast-on-copy-clipboard', 'false'],
    ['org.gnome.Ptyxis', 'profile-uuids', `['${PTYXIS_PROFILE}']`],
    ['org.gnome.Ptyxis', 'default-profile-uuid', `'${PTYXIS_PROFILE}'`],
    ['org.gnome.Ptyxis', 'interface-style', "'dark'"],
    ['org.gnome.Ptyxis', 'use-system-font', 'false'],
    // The same text as VS Code's integrated terminal: Mona Sans Mono at 14px
    // (10.5pt), bold text in the bright colours. Nerd Font icons fall back to
    // JetBrainsMono Nerd Font through fontconfig.
    ['org.gnome.Ptyxis', 'font-name', "'Mona Sans Mono 10.5'"],
    ['org.gnome.Ptyxis', 'cursor-shape', "'block'"],
    ['org.gnome.Ptyxis', 'cursor-blink-mode', "'on'"],
    [PTYXIS_PROFILE_SCHEMA, 'label', "'Dotfiles'"],
    [PTYXIS_PROFILE_SCHEMA, 'palette', "'dotfiles'"],
    [PTYXIS_PROFILE_SCHEMA, 'opacity', '1.0'],
    [PTYXIS_PROFILE_SCHEMA, 'bold-is-bright', 'true'],
    [PTYXIS_PROFILE_SCHEMA, 'limit-scrollback', 'true'],
    [PTYXIS_PROFILE_SCHEMA, 'scrollback-lines', '4096'],

    // ##########################################################################
    // Gnome keybindings
    // ##########################################################################
    ['org.gnome.settings-daemon.plugins.media-keys', 'custom-keybindings', `['${CUSTOM_KEYBINDINGS_PATH}/custom0/']`],
    ['org.gnome.settings-daemon.plugins.media-keys', 'screensaver', "['<Super>l']"],
    [`${CUSTOM_KEYBINDING_SCHEMA}:${CUSTOM_KEYBINDINGS_PATH}/custom0/`, 'binding', "'<Super>Return'"],
    [`${CUSTOM_KEYBINDING_SCHEMA}:${CUSTOM_KEYBINDINGS_PATH}/custom0/`, 'command', "'ptyxis --new-window'"],
    [`${CUSTOM_KEYBINDING_SCHEMA}:${CUSTOM_KEYBINDINGS_PATH}/custom0/`, 'name', "'Ptyxis terminal'"],
    ['org.gnome.desktop.wm.keybindings', 'move-to-workspace-1', "['<Shift><Control><Super>1']"],
    ['org.gnome.desktop.wm.keybindings', 'move-to-workspace-2', "['<Shift><Control><Super>2']"],
    ['org.gnome.desktop.wm.keybindings', 'move-to-workspace-3', "['<Shift><Control><Super>3']"],
    ['org.gnome.desktop.wm.keybindings', 'move-to-workspace-4', "['<Shift><Control><Super>4']"],
    ['org.gnome.desktop.wm.keybindings', 'switch-applications', "['<Super>Tab']"],
    ['org.gnome.desktop.wm.keybindings', 'switch-applications-backward', "['<Shift><Super>Tab']"],
    ['org.gnome.desktop.wm.keybindings', 'switch-to-workspace-1', "['<Control><Super>1']"],
    ['org.gnome.desktop.wm.keybindings', 'switch-to-workspace-2', "['<Control><Super>2']"],
    ['org.gnome.desktop.wm.keybindings', 'switch-to-workspace-3', "['<Control><Super>3']"],
    ['org.gnome.desktop.wm.keybindings', 'switch-to-workspace-4', "['<Control><Super>4']"],
];

function applySettings(dir) {
    const source = Gio.SettingsSchemaSource.get_default();

    for (const [schemaSpec, key, text] of [...SETTINGS, ...wallpaperSettings(dir)]) {
        const [schemaId, path] = schemaSpec.split(':');
        const schema = source.lookup(schemaId, true);
        if (!schema?.has_key(key)) {
            console.warn(`${UUID}: skipping missing ${schemaId} ${key}`);
            continue;
        }

        try {
            const settings = new Gio.Settings(path ? {settings_schema: schema, path} : {settings_schema: schema});
            const type = schema.get_key(key).get_value_type();
            const value = GLib.Variant.parse(type, text, null, null);
            if (!settings.get_value(key).equal(value))
                settings.set_value(key, value);
        } catch (e) {
            console.error(`${UUID}: failed to set ${schemaSpec} ${key}: ${e.message}`);
        }
    }

    Gio.Settings.sync();
}

function setTimezone(timezone) {
    if (!timezone)
        return;

    // The timezone is system-wide, so it lives in systemd-timedated rather than
    // gsettings. Ubuntu's polkit rules let sudo users change it without a prompt.
    try {
        const timedate = Gio.DBusProxy.new_for_bus_sync(Gio.BusType.SYSTEM, Gio.DBusProxyFlags.NONE, null,
            'org.freedesktop.timedate1', '/org/freedesktop/timedate1', 'org.freedesktop.timedate1', null);
        if (timedate.get_cached_property('Timezone')?.unpack() === timezone)
            return;

        timedate.call_sync('SetTimezone', new GLib.Variant('(sb)', [timezone, false]), Gio.DBusCallFlags.NONE, -1, null);
    } catch (e) {
        console.error(`${UUID}: failed to set timezone ${timezone}: ${e.message}`);
    }
}

// Top bar clock, e.g. "Ke 30.09.2026 - 16.06:41". GNOME has no setting for a
// custom format, so overwrite the label each time the shell's clock ticks. Our
// handler is connected after the shell's text binding, so it runs last.
function formatClock() {
    const now = GLib.DateTime.new_now_local();
    return [config.weekdays[now.get_day_of_week() - 1], now.format(config.clockFormat)].filter(text => text).join(' ');
}

// i3-style workspace buttons in place of the Activities dots. Clicking a number
// switches to that workspace; clicking the current one opens the overview,
// double-clicking a number switches that workspace between tiling mode and
// default mode, as does its right-click menu. Numbers
// of workspaces in tiling mode get a dotted border, and their dots in the
// popup shown when switching workspaces with the keyboard become squares.
function createWorkspaceButtons() {
    const manager = global.workspace_manager;
    const box = new St.BoxLayout({style_class: 'gnomeplusplus-workspaces', reactive: true});
    const tiler = new Tiler(() => update());

    const popup = WorkspaceSwitcherPopup.MonitorWorkspaceSwitcherPopup.prototype;
    const redisplay = popup.redisplay;
    popup.redisplay = function (...args) {
        redisplay.apply(this, args);
        this._list.get_children().forEach((indicator, i) => {
            if (tiler.isTiling(manager.get_workspace_by_index(i)))
                indicator.add_style_class_name('gnomeplusplus-tiling');
        });
    };

    box.connect('destroy', () => {
        tiler.destroy();
        popup.redisplay = redisplay;
    });

    // A click on the current number toggles the overview right away, without
    // waiting out the double-click time; a double-click toggles it back.
    let lastClick = null;

    // Right-clicking a number opens a menu to pick its mode. Both modes are
    // always listed; the current one is dotted and greyed out. The menus join
    // the top bar's own, so with any top bar menu open, moving the pointer
    // onto a number switches to its menu, and from there on to the next.
    const createModeMenu = (button, i) => {
        const menu = createPanelMenu(button);
        const items = [true, false].map(tiling => {
            const item = menu.addAction(tiling ? 'Tiling mode' : 'Default mode', () => {
                const workspace = manager.get_workspace_by_index(i);
                if (tiler.isTiling(workspace) !== tiling)
                    tiler.toggle(workspace);
            });
            return [item, tiling];
        });
        menu.connect('open-state-changed', (_menu, open) => {
            if (!open)
                return;
            const current = tiler.isTiling(manager.get_workspace_by_index(i));
            for (const [item, tiling] of items) {
                item.setSensitive(tiling !== current);
                item.setOrnament(tiling === current ? PopupMenu.Ornament.DOT : PopupMenu.Ornament.NONE);
            }
        });
        return menu;
    };

    const rebuild = () => {
        box.destroy_all_children();
        for (let i = 0; i < manager.n_workspaces; i++) {
            const content = new St.Widget({layout_manager: new Clutter.BinLayout(), x_expand: true, y_expand: true});
            content.add_child(new St.Label({
                text: `${i + 1}`,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
            }));
            content.add_child(createDottedBorder());
            const button = new St.Button({
                child: content,
                style_class: 'gnomeplusplus-workspace',
                accessible_name: `${i + 1}`,
                button_mask: St.ButtonMask.ONE | St.ButtonMask.THREE,
            });
            const menu = createModeMenu(button, i);
            addTooltip(button, () => {
                const mode = tiler.isTiling(manager.get_workspace_by_index(i)) ? 'tiling' : 'default';
                return `Workspace ${i + 1} – ${mode} mode`;
            }, menu);
            button.connect('clicked', (_button, clickedButton) => {
                if (clickedButton === Clutter.BUTTON_SECONDARY) {
                    menu.toggle();
                    return;
                }
                menu.close();

                const time = global.get_current_time();
                const {double_click_time: doubleClickTime} = Clutter.Settings.get_default();
                const doubleClick = lastClick?.index === i && time - lastClick.time <= doubleClickTime;
                const current = i === manager.get_active_workspace_index();
                // Only a first click on the current number toggled the overview.
                const toggledOverview = doubleClick && lastClick.toggledOverview;
                lastClick = doubleClick ? null : {index: i, time, toggledOverview: current};

                if (doubleClick) {
                    if (toggledOverview)
                        Main.overview.toggle();
                    tiler.toggle(manager.get_workspace_by_index(i));
                } else if (current) {
                    Main.overview.toggle();
                } else {
                    manager.get_workspace_by_index(i).activate(time);
                }
            });
            manager.get_workspace_by_index(i).connectObject(
                'window-added', () => update(),
                'window-removed', () => update(),
                button);
            box.add_child(button);
        }
        update();
    };
    const update = () => box.get_children().forEach((button, i) => {
        const workspace = manager.get_workspace_by_index(i);
        button.checked = i === manager.get_active_workspace_index();
        button.child.last_child.visible = tiler.isTiling(workspace);
        // Other workspaces that have windows get a white number.
        const occupied = global.display.get_tab_list(Meta.TabList.NORMAL, workspace)
            .some(window => !window.is_on_all_workspaces());
        if (occupied && !button.checked)
            button.add_style_class_name('gnomeplusplus-occupied');
        else
            button.remove_style_class_name('gnomeplusplus-occupied');
    });

    manager.connectObject(
        'notify::n-workspaces', rebuild,
        'active-workspace-changed', update,
        box);
    box.connect('scroll-event', (_actor, event) => Main.wm.handleWorkspaceScroll(event));

    rebuild();
    return box;
}

// Mutter's grab ops are bit flags: a window base, keyboard and unconstrained
// flags, and the edges a resize pulls on (none when that's not known yet, as
// with a keyboard resize before the first key).
const GRAB_KEYBOARD = 0x100, GRAB_UNCONSTRAINED = 0x400;
const GRAB_WEST = 0x1000, GRAB_EAST = 0x2000, GRAB_SOUTH = 0x4000, GRAB_NORTH = 0x8000;

function isMoveGrab(op) {
    return (op & ~(GRAB_KEYBOARD | GRAB_UNCONSTRAINED)) === Meta.GrabOp.MOVING;
}

function isButtonHeld() {
    return Boolean(global.get_pointer()[2] & Clutter.ModifierType.BUTTON1_MASK);
}

// A menu under a top bar button, joined to the top bar's own menus.
function createPanelMenu(button) {
    const menu = new PopupMenu.PopupMenu(button, 0.5, St.Side.TOP);
    menu.actor.add_style_class_name('panel-menu');
    menu.actor.hide();
    Main.uiGroup.add_child(menu.actor);
    Main.panel.menuManager.addMenu(menu);
    button.connect('destroy', () => menu.destroy());
    return menu;
}

// Workspaces in tiling mode, with their tiled windows in order and split
// ratios. Kept outside
// the extension so the modes survive it being disabled and re-enabled, which
// the shell does around the lock screen.
const tiledWorkspaces = new Map();

// Called when a workspace switches between tiling mode and default mode.
const tilingListeners = new Set();

const BORDERED_TYPES = Meta ? [
    Meta.WindowType.NORMAL, Meta.WindowType.DIALOG,
    Meta.WindowType.MODAL_DIALOG, Meta.WindowType.UTILITY,
] : [];

// VS Code draws its own corners: all four rounded, less than other apps'.
const SMALL_CORNER_CLASSES = ['com.microsoft.VSCode', 'code', 'Code'];

// Chrome's windows and web apps, with a Chrome theme rather than the GTK one,
// round their top corners a little less than other apps.
const CHROME_CLASS = /^(google-)?chrome(-|$)/i;

// Whether a window's bottom corners are rounded like its top ones. Only
// libadwaita does that; other apps and the shell's X11 frames leave them square.
// An app whose libraries can't be read, e.g. a confined one, counts as square.
function hasRoundBottom(window) {
    try {
        const [, maps] = GLib.file_get_contents(`/proc/${window.get_pid()}/maps`);
        return new TextDecoder().decode(maps).includes('/libadwaita-1.so');
    } catch {
        return false;
    }
}

// A thin, faint blue border around the windows of workspaces in default mode, to tell
// overlapping windows apart. It is a child of the window's actor, so it moves,
// stacks and animates with it. It is destroyed rather than hidden when not
// needed, as an extra child would keep a fullscreen window from being shown
// directly, without compositing.
function setupWindowBorders() {
    const tracker = {};
    const borders = new Map(); // window -> its border, or null when it has none

    const update = window => {
        const actor = window.get_compositor_private();
        const wanted = actor && BORDERED_TYPES.includes(window.get_window_type()) &&
            !tiledWorkspaces.has(window.get_workspace()) && !window.is_fullscreen() &&
            !(window.maximized_horizontally && window.maximized_vertically);
        let border = borders.get(window);
        if (!wanted) {
            border?.destroy();
            return;
        }

        if (!border) {
            border = new St.Widget({style_class: 'gnomeplusplus-window-border', reactive: false});
            if (SMALL_CORNER_CLASSES.includes(window.get_wm_class()))
                border.add_style_class_name('gnomeplusplus-small-corners');
            else if (CHROME_CLASS.test(window.get_wm_class() ?? ''))
                border.add_style_class_name('gnomeplusplus-chrome');
            else if (hasRoundBottom(window))
                border.add_style_class_name('gnomeplusplus-round-bottom');
            border.connect('destroy', () => {
                if (borders.has(window))
                    borders.set(window, null);
            });
            actor.add_child(border);
            borders.set(window, border);
            // An app's shadow can change size without the window changing
            // size, for example when it loses focus: that moves the window
            // within its actor, so place the border again.
            actor.connectObject('notify::size', () => update(window), border);
        }
        // Snapped to a side of the screen, windows have square corners.
        if (window.maximized_vertically)
            border.add_style_class_name('gnomeplusplus-snapped');
        else
            border.remove_style_class_name('gnomeplusplus-snapped');

        // Just outside the frame. The actor also covers the app's own shadow.
        // Set only on a change: setting it can resize the actor, which calls
        // this again.
        const frame = window.get_frame_rect();
        const buffer = window.get_buffer_rect();
        const width = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        const [x, y] = [frame.x - buffer.x - width, frame.y - buffer.y - width];
        const [w, h] = [frame.width + 2 * width, frame.height + 2 * width];
        if (border.x !== x || border.y !== y)
            border.set_position(x, y);
        if (border.width !== w || border.height !== h)
            border.set_size(w, h);
    };
    const updateAll = () => [...borders.keys()].forEach(update);

    const watch = window => {
        if (borders.has(window))
            return;
        borders.set(window, null);
        const changed = () => update(window);
        window.connectObject(
            'size-changed', changed,
            'workspace-changed', changed,
            'notify::fullscreen', changed,
            'notify::maximized-horizontally', changed,
            'notify::maximized-vertically', changed,
            'notify::window-type', changed,
            // The border stays for the closing animation and goes with the actor.
            'unmanaging', () => {
                window.disconnectObject(tracker);
                borders.delete(window);
            },
            tracker);
        update(window);
    };

    // A new window only has its size once it has drawn.
    const pending = new Map(); // actor -> handler ids
    const forget = actor => {
        pending.get(actor)?.forEach(id => actor.disconnect(id));
        pending.delete(actor);
    };
    global.display.connectObject('window-created', (_display, window) => {
        const actor = window.get_compositor_private();
        if (!actor)
            return;
        pending.set(actor, [
            actor.connect('first-frame', () => {
                forget(actor);
                watch(window);
            }),
            actor.connect('destroy', () => forget(actor)),
        ]);
    }, tracker);
    global.get_window_actors().forEach(actor => watch(actor.meta_window));
    tilingListeners.add(updateAll);

    return () => {
        tilingListeners.delete(updateAll);
        global.display.disconnectObject(tracker);
        [...pending.keys()].forEach(forget);
        for (const [window, border] of [...borders]) {
            window.disconnectObject(tracker);
            border?.destroy();
        }
        borders.clear();
    };
}

// bspwm-style tiling mode, switched on per workspace. Its windows are tiled one
// monitor at a time: the first window in the list takes half of the screen,
// split along the longer side, and the rest are tiled into the other half the
// same way. New windows go first, into the left half. Dropping a dragged
// window onto another tile swaps the two, and the tile it would land on is
// tinted blue during the drag. Resizing a tiled window moves the splits along
// the edges it was resized by, so its neighbours resize with it, and the tiles
// keep those sizes. Switching it on brings fullscreen and maximized windows
// into the tiles.
// A fullscreen or maximized window goes back into its tile when another tiled window on its screen is focused.
class Tiler {
    constructor(onChange) {
        this._onChange = onChange;
        this._workspaces = new Map(); // workspace -> state, see _start
        this._queued = new Set();
        this._idleId = 0;
        this._heldId = 0;
        this._grabbing = false;

        global.display.connectObject(
            'window-created', (_display, window) => this._watchNewWindow(window),
            'window-entered-monitor', (_display, _monitor, window) => this._queue(window.get_workspace()),
            'notify::focus-window', () => this._onFocus(global.display.focus_window),
            'grab-op-begin', (_display, window, op) => this._onGrabBegin(window, op),
            'grab-op-end', (_display, window, op) => this._onGrabEnd(window, op),
            // Monitors or the top bar changing size move the tiles.
            'workareas-changed', () => this._workspaces.forEach((_state, workspace) => this._queue(workspace)),
            this);
        global.workspace_manager.connectObject('workspace-removed', () => this._forgetRemoved(), this);

        this._forgetRemoved();
        for (const [workspace, saved] of tiledWorkspaces)
            this._start(workspace, saved.windows, saved.ratios);
    }

    // Workspaces that are gone, also while the extension was disabled.
    _forgetRemoved() {
        const manager = global.workspace_manager;
        const existing = Array.from({length: manager.n_workspaces}, (_value, i) => manager.get_workspace_by_index(i));
        for (const workspace of [...tiledWorkspaces.keys()]) {
            if (existing.includes(workspace))
                continue;
            if (this._workspaces.has(workspace))
                this._stop(workspace);
            tiledWorkspaces.delete(workspace);
        }
    }

    isTiling(workspace) {
        return this._workspaces.has(workspace);
    }

    // Tiling mode on or off. Switching it off leaves windows where they are.
    toggle(workspace) {
        if (this._workspaces.has(workspace)) {
            this._stop(workspace);
            tiledWorkspaces.delete(workspace);
        } else {
            // Most recently used first, so the focused window gets the big tile.
            const {windows} = this._start(workspace, global.display.get_tab_list(Meta.TabList.NORMAL, workspace));
            // Fullscreen and maximized windows are brought into the tiles too.
            // Not when the mode is restored on re-enable, e.g. after the lock
            // screen, so a fullscreen video stays fullscreen then.
            for (const window of windows) {
                if (window.is_fullscreen())
                    window.unmake_fullscreen();
                // Also one going back to being maximized from before fullscreen.
                if (window.maximized_horizontally && window.maximized_vertically)
                    window.unmaximize();
            }
        }
        this._onChange();
        tilingListeners.forEach(listener => listener());
    }

    destroy() {
        global.display.disconnectObject(this);
        global.workspace_manager.disconnectObject(this);
        this._hideDropTint();
        this._endResize();
        if (this._idleId)
            GLib.source_remove(this._idleId);
        if (this._heldId)
            GLib.source_remove(this._heldId);
        for (const workspace of [...this._workspaces.keys()])
            this._stop(workspace);
    }

    // rects: each tiled window's tile. tiles: each monitor's tiled area, its
    // windows in order and its splits. ratios: each monitor's split ratios,
    // kept when the windows change.
    _start(workspace, windows, ratios = new Map()) {
        const state = {windows: [], rects: new Map(), tiles: new Map(), ratios};
        this._workspaces.set(workspace, state);
        tiledWorkspaces.set(workspace, state);
        windows.forEach(window => this._add(workspace, window, false));
        // Windows that came to the workspace while the extension was disabled.
        global.display.get_tab_list(Meta.TabList.NORMAL, workspace)
            .forEach(window => this._add(workspace, window, true));

        workspace.connectObject(
            'window-added', (_workspace, window) => this._add(workspace, window, true),
            'window-removed', (_workspace, window) => this._remove(workspace, window),
            this);
        this._queue(workspace);
        return state;
    }

    _stop(workspace) {
        workspace.disconnectObject(this);
        this._workspaces.get(workspace).windows.forEach(window => window.disconnectObject(this));
        this._workspaces.delete(workspace);
    }

    _add(workspace, window, first) {
        const {windows} = this._workspaces.get(workspace);
        if (windows.includes(window) || window.get_workspace() !== workspace || !isTileable(window))
            return;

        if (first)
            windows.unshift(window);
        else
            windows.push(window);
        window.connectObject(
            'notify::minimized', () => this._queue(workspace),
            'notify::fullscreen', () => this._queue(workspace),
            'notify::maximized-horizontally', () => this._queue(workspace),
            'notify::maximized-vertically', () => this._queue(workspace),
            // Showing on all workspaces takes it out of the tiles.
            'notify::on-all-workspaces', () => this._queue(workspace),
            this);
        this._queue(workspace);
    }

    _remove(workspace, window) {
        const {windows, rects} = this._workspaces.get(workspace);
        const index = windows.indexOf(window);
        if (index < 0)
            return;

        if (this._tornOut === window)
            this._tornOut = null;
        windows.splice(index, 1);
        rects.delete(window);
        window.disconnectObject(this);
        this._queue(workspace);
    }

    // A new window only has its final size and size limits once it has drawn,
    // so add it again, in case it looked unresizable before, and tile then.
    // Windows that open maximized, e.g. restoring their last state, are tiled
    // too; only maximizing one later takes it out of the tiles.
    _watchNewWindow(window) {
        // Opened by an app with the button down: a tab being dragged out.
        if (isButtonHeld() && this._workspaces.get(window.get_workspace())?.windows
            .some(other => other !== window && other.get_pid() === window.get_pid()))
            this._tornOut = window;

        const actor = window.get_compositor_private();
        const id = actor?.connect('first-frame', () => {
            actor.disconnect(id);
            const workspace = window.get_workspace();
            if (!this._workspaces.has(workspace))
                return;
            // What kind of window it is can also settle late, e.g. a dialog
            // being tied to its parent.
            if (isTileable(window))
                this._add(workspace, window, true);
            else
                this._remove(workspace, window);
            if (this._workspaces.get(workspace).windows.includes(window) &&
                window.maximized_horizontally && window.maximized_vertically)
                window.unmaximize();
            this._queue(workspace);
        });
    }

    // Only a tiled window counts, so e.g. a fullscreen app's own dialogs
    // don't knock it out of fullscreen.
    _onFocus(focused) {
        const workspace = focused?.get_workspace();
        const state = this._workspaces.get(workspace);
        if (!state?.windows.includes(focused))
            return;

        for (const window of state.windows) {
            if (window === focused || window.get_monitor() !== focused.get_monitor())
                continue;
            if (window.is_fullscreen())
                window.unmake_fullscreen();
            if (window.maximized_horizontally && window.maximized_vertically)
                window.unmaximize();
        }
    }

    _onGrabBegin(window, op) {
        this._grabbing = true;
        this._tornOut = null;
        // In case an earlier grab never said it ended.
        this._hideDropTint();
        this._endResize();
        const workspace = window?.get_workspace();
        const state = this._workspaces.get(workspace);
        if (!state?.windows.includes(window))
            return;
        if (!isMoveGrab(op)) {
            if (state.rects.has(window))
                this._beginResize(workspace, state, window, op);
            return;
        }

        // Tint the tile under the pointer, above its window but below the
        // dragged one.
        this._dropTint = new St.Widget({style_class: 'gnomeplusplus-tile-drop', visible: false});
        global.window_group.add_child(this._dropTint);
        this._dragged = window;
        window.connectObject('position-changed', () => {
            const target = this._dropTarget(state, window);
            const rect = state.rects.get(target);
            this._dropTint.visible = Boolean(target);
            if (!target)
                return;
            this._dropTint.set_position(rect.x, rect.y);
            this._dropTint.set_size(rect.width, rect.height);
            global.window_group.set_child_above_sibling(this._dropTint, target.get_compositor_private());
        }, this._dropTint);
    }

    _hideDropTint() {
        this._dragged?.disconnectObject(this._dropTint);
        this._dropTint?.destroy();
        this._dropTint = this._dragged = null;
    }

    // The tiled window whose tile is under the pointer, other than the dragged
    // one. The gap around a tile counts too, so a window can be dropped at the
    // very edge of the screen.
    _dropTarget(state, window) {
        const [x, y] = global.get_pointer();
        const gap = config.tileGap;
        const target = [...state.rects].find(([, rect]) =>
            x >= rect.x - gap && x < rect.x + rect.width + gap &&
            y >= rect.y - gap && y < rect.y + rect.height + gap)?.[0];
        return target === window ? undefined : target;
    }

    // Swap the window with the one whose tile it is dropped on.
    _drop(state, window) {
        const target = this._dropTarget(state, window);
        if (!target)
            return;

        const {windows} = state;
        const from = windows.indexOf(window), to = windows.indexOf(target);
        [windows[from], windows[to]] = [target, window];
    }

    // Follow a tiled window being resized, moving its neighbours along.
    _beginResize(workspace, state, window, op) {
        this._resizing = {window, op, start: window.get_frame_rect()};
        window.connectObject('size-changed', () => {
            this._resizeSplits(state, window, this._resizing);
            this._layout(workspace, window);
        }, this._resizing);
    }

    _endResize() {
        this._resizing?.window.disconnectObject(this._resizing);
        this._resizing = null;
    }

    // Move the splits along the edges the window is being resized by: those
    // the grab pulls on, or when it doesn't say, those that moved since start.
    // A window's frame needn't fill its tile exactly, e.g. a terminal's that
    // grows a character at a time, so only an edge being pulled moves a split.
    // A tile's right or bottom edge is its own split, when it isn't the last
    // tile; its left or top edge is the nearest earlier split that way.
    _resizeSplits(state, window, {op, start}) {
        const monitor = [...state.tiles].find(([, tiles]) => tiles.windows.includes(window))?.[0];
        if (monitor === undefined)
            return;

        const tiles = state.tiles.get(monitor);
        const index = tiles.windows.indexOf(window);
        if (!state.ratios.has(monitor))
            state.ratios.set(monitor, []);
        const ratios = state.ratios.get(monitor);
        const frame = window.get_frame_rect();
        const gap = config.tileGap;
        const setRatio = (i, first) => {
            const {area, vertical} = tiles.splits[i];
            const size = (vertical ? area.width : area.height) - gap;
            ratios[i] = Math.min(Math.max(first / size, MIN_SPLIT_RATIO), 1 - MIN_SPLIT_RATIO);
            // Splits after this one get their sizes from what is left of it.
            tiles.splits = splitArea(tiles.area, tiles.windows.length, ratios).splits;
        };
        const earlier = vertical => tiles.splits.findLastIndex((split, i) => i < index && split.vertical === vertical);
        const pulled = (flag, now, before) => (op & 0xf000 ? Boolean(op & flag) : now !== before);

        if (pulled(GRAB_WEST, frame.x, start.x) && earlier(true) >= 0) {
            const i = earlier(true);
            setRatio(i, frame.x - gap - tiles.splits[i].area.x);
        }
        if (pulled(GRAB_NORTH, frame.y, start.y) && earlier(false) >= 0) {
            const i = earlier(false);
            setRatio(i, frame.y - gap - tiles.splits[i].area.y);
        }
        const own = tiles.splits[index];
        if (own?.vertical && pulled(GRAB_EAST, frame.x + frame.width, start.x + start.width))
            setRatio(index, frame.x + frame.width - own.area.x);
        if (own && !own.vertical && pulled(GRAB_SOUTH, frame.y + frame.height, start.y + start.height))
            setRatio(index, frame.y + frame.height - own.area.y);
    }

    _onGrabEnd(window, op) {
        this._grabbing = false;
        this._hideDropTint();
        if (this._resizing?.window === window) {
            const state = this._workspaces.get(window.get_workspace());
            if (state)
                this._resizeSplits(state, window, this._resizing);
        }
        this._endResize();
        const workspace = window?.get_workspace();
        const state = this._workspaces.get(workspace);
        if (!state?.windows.includes(window)) {
            this._queue(workspace);
            return;
        }

        if (isMoveGrab(op))
            this._drop(state, window);
        // Anything dragged snaps back into its tile, and a resized window
        // into its resized one.
        this._queue(workspace);
    }

    // Tile the workspace soon, along with any still waiting from a drag.
    _queue(workspace) {
        if (this._workspaces.has(workspace))
            this._queued.add(workspace);
        if (!this._queued.size)
            return;

        this._idleId ||= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._idleId = 0;
            // Don't pull windows about mid-drag; the drag's end tiles again.
            if (this._grabbing) {
                // A dragged window without a tile yet gets one to be dropped in.
                const state = this._workspaces.get(this._dragged?.get_workspace());
                if (state && !state.rects.has(this._dragged))
                    this._plan(state, this._dragged.get_workspace());
                return GLib.SOURCE_REMOVE;
            }
            // A browser tab dragged out of its window opens a new one, whose
            // grab only begins once it shows. Resizing the old window before
            // that can leave it overlapping the new one after a quick drop, so
            // only plan the tiles until the button is released.
            if (isButtonHeld()) {
                this._queued.forEach(queued => this._plan(this._workspaces.get(queued), queued));
                this._heldId ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, () => {
                    this._heldId = 0;
                    this._queue(null);
                    return GLib.SOURCE_REMOVE;
                });
                return GLib.SOURCE_REMOVE;
            }
            // A quick drop can end before the grab begins, so do its part here.
            const tornOut = this._tornOut;
            this._tornOut = null;
            const state = this._workspaces.get(tornOut?.get_workspace());
            if (state?.windows.includes(tornOut)) {
                this._plan(state, tornOut.get_workspace());
                this._drop(state, tornOut);
            }
            this._queued.forEach(queued => this._layout(queued));
            this._queued.clear();
            return GLib.SOURCE_REMOVE;
        });
    }

    // Work out the workspace's tiles, without moving any windows. Minimized,
    // fullscreen and fully maximized windows stay out of the tiles.
    _plan(state, workspace) {
        if (!state)
            return;

        state.rects.clear();
        state.tiles.clear();
        const windows = state.windows.filter(window => isTileable(window) && !window.minimized &&
            !window.is_fullscreen() && !(window.maximized_horizontally && window.maximized_vertically));

        for (let monitor = 0; monitor < global.display.get_n_monitors(); monitor++) {
            const monitorWindows = windows.filter(window => window.get_monitor() === monitor);
            if (!monitorWindows.length)
                continue;

            // The work area already leaves the gap at the screen's edges (see
            // setupScreenGaps), so only the gaps between tiles are added here.
            // While a maximized window covers the screen, the tiles under it
            // reach the edges.
            const {x, y, width, height} = workspace.get_work_area_for_monitor(monitor);
            const area = {x, y, width, height};
            const {rects, splits} = splitArea(area, monitorWindows.length, state.ratios.get(monitor) ?? []);
            state.tiles.set(monitor, {area, windows: monitorWindows, splits});
            rects.forEach((rect, i) => state.rects.set(monitorWindows[i], rect));
        }
    }

    // Move the windows into their tiles. A window being resized is left where
    // it is.
    _layout(workspace, resizing = null) {
        const state = this._workspaces.get(workspace);
        if (!state)
            return;

        this._plan(state, workspace);
        for (const [window, rect] of [...state.rects]) {
            if (window === resizing)
                continue;
            // Half-screen edge tiling counts as maximized vertically.
            if (window.maximized_horizontally || window.maximized_vertically)
                window.unmaximize();
            window.move_resize_frame(true, rect.x, rect.y, rect.width, rect.height);
        }
    }
}

// Mutter says fullscreen and maximized windows can't be resized, but they can
// once restored, so they are tiled then.
function isTileable(window) {
    const resizable = window.allows_resize() || window.is_fullscreen() ||
        window.maximized_horizontally || window.maximized_vertically;
    return window.get_window_type() === Meta.WindowType.NORMAL && !window.get_transient_for() &&
        !window.is_on_all_workspaces() && !window.is_skip_taskbar() && resizable && !isDialogLike(window);
}

// System dialogs an app opens through the desktop portal, e.g. the file
// chooser, come up as ordinary windows, not always tied to the app's window.
// The file chooser is a window of Files that isn't one of its registered app
// windows; the same goes for other GTK apps' free-standing dialogs.
function isDialogLike(window) {
    return window.get_wm_class()?.startsWith('xdg-desktop-portal') ||
        Boolean(window.get_gtk_application_id() && !window.get_gtk_window_object_path());
}

// The smallest share of a split either side can be resized down to.
const MIN_SPLIT_RATIO = 0.1;

// Split an area into count rectangles: the first takes part of it, cut along
// the longer side, and the rest split the other part the same way. ratios[i]
// is the first rectangle's share of the i-th split, half when unset. Which way
// each split cuts is always that of the even halves, so resizing tiles only
// changes their sizes, never how they are arranged. Returns the rectangles
// and each split's area and direction.
function splitArea(area, count, ratios) {
    const rects = [], splits = [];
    const gap = config.tileGap;
    // What is left at each split with even halves, for its direction.
    let shape = {width: area.width, height: area.height};
    for (let i = 0; i < count - 1; i++) {
        const vertical = shape.width >= shape.height;
        if (vertical)
            shape = {width: shape.width - Math.floor((shape.width - gap) / 2) - gap, height: shape.height};
        else
            shape = {width: shape.width, height: shape.height - Math.floor((shape.height - gap) / 2) - gap};

        const size = vertical ? area.width : area.height;
        const first = Math.floor((size - gap) * (ratios[i] ?? 0.5));
        const tile = {...area}, rest = {...area};
        if (vertical) {
            tile.width = first;
            rest.x += first + gap;
            rest.width -= first + gap;
        } else {
            tile.height = first;
            rest.y += first + gap;
            rest.height -= first + gap;
        }
        splits.push({area, vertical});
        rects.push(tile);
        area = rest;
    }
    rects.push(area);
    return {rects, splits};
}

// A tooltip under a top bar button, shown after hovering it for a moment, in
// the theme's style for the dash's app names. getText is asked each time, so
// the text can change. For a button that opens a menu, pass the menu: the
// tooltip stays away while it is open. Returns a function that removes it.

// Fades a tooltip in, centred under the stretch of the top bar that starts at
// x and is width wide, kept on the screen. Returns it; destroy it to hide it.
// Returns nothing when tooltips are switched off.
function showTooltip(text, x, width) {
    if (!config.tooltips)
        return null;

    const tooltip = new St.Label({style_class: 'dash-label', text, opacity: 0});
    Main.uiGroup.add_child(tooltip);

    const [, panelY] = Main.panel.get_transformed_position();
    const monitor = Main.layoutManager.findMonitorForActor(Main.panel);
    const {scaleFactor} = St.ThemeContext.get_for_stage(global.stage);
    const margin = 6 * scaleFactor;
    const tooltipX = Math.min(
        Math.max(x + (width - tooltip.width) / 2, monitor.x + margin),
        monitor.x + monitor.width - tooltip.width - margin);
    tooltip.set_position(Math.round(tooltipX), Math.round(panelY + Main.panel.height + margin));
    tooltip.ease({opacity: 255, duration: 150, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
    return tooltip;
}

// While the pointer is on one of the top bar's clickable edges, its tooltip
// shows and the buttons' ones stay away.
let pointerOnEdge = false;
const hideButtonTooltips = new Set();

function addTooltip(button, getText, menu = null) {
    let tooltip = null;
    let timeoutId = 0;

    const hide = () => {
        if (timeoutId)
            GLib.source_remove(timeoutId);
        timeoutId = 0;
        tooltip?.destroy();
        tooltip = null;
    };

    const show = () => {
        if (pointerOnEdge)
            return;
        tooltip = showTooltip(getText(), button.get_transformed_position()[0], button.get_transformed_size()[0]);
    };
    hideButtonTooltips.add(hide);

    const ids = [
        button.connect('notify::hover', () => {
            hide();
            if (button.hover && !menu?.isOpen) {
                timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, config.tooltipDelay, () => {
                    timeoutId = 0;
                    show();
                    return GLib.SOURCE_REMOVE;
                });
            }
        }),
        button.connect('destroy', hide),
    ];
    if (button instanceof St.Button)
        ids.push(button.connect('clicked', hide));
    const menuId = menu?.connect('open-state-changed', hide);

    button.connect('destroy', () => hideButtonTooltips.delete(hide));
    return () => {
        ids.forEach(id => button.disconnect(id));
        if (menuId)
            menu.disconnect(menuId);
        hide();
        hideButtonTooltips.delete(hide);
    };
}

// Sliders and OSD levels fill with a gradient. The shell paints a bar level's
// filled part in one solid colour in code, so hand each repaint a drawing
// context that swaps that colour for a gradient across the bar, its colours
// from the -gnomeplusplus-gradient-start and -end CSS properties. Bars
// without them stay solid. Returns a function that undoes it.
function gradientBarLevels() {
    const proto = BarLevel.BarLevel.prototype;
    proto.get_context = function () {
        const cr = St.DrawingArea.prototype.get_context.call(this);
        const node = this.get_theme_node();
        const [hasStart, start] = node.lookup_color('-gnomeplusplus-gradient-start', false);
        const [hasEnd, end] = node.lookup_color('-gnomeplusplus-gradient-end', false);
        if (!hasStart || !hasEnd)
            return cr;

        const [width] = this.get_surface_size();
        const active = this._barLevelActiveColor;
        cr.setSourceColor = function (color) {
            if (color !== active) {
                Cairo.Context.prototype.setSourceColor.call(this, color);
                return;
            }
            const gradient = new Cairo.LinearGradient(0, 0, width, 0);
            [start, end].forEach(({red, green, blue, alpha}, i) =>
                gradient.addColorStopRGBA(i, red / 255, green / 255, blue / 255, alpha / 255));
            this.setSource(gradient);
        };
        return cr;
    };
    return () => delete proto.get_context;
}

// The dotfiles theme, switched on and off by a "Dotfiles Theme" toggle in
// quick settings: the shell's colours from theme.css, and GNOME
// apps' from gtk.css, linked as ~/.config/gtk-4.0/gtk.css (apps pick
// that up when they next start). Off is remembered in a file, so it lasts
// across logins. Returns a function that removes the toggle and the shell
// colours; the GTK link is left as the toggle last set it.
const THEME_OFF_FILE = GLib.build_filenamev([GLib.get_user_state_dir(), UUID, 'theme-off']);

function createThemeToggle(ownStylesheet) {
    const shellStylesheet = EXTENSION_DIR.get_child('theme.css');
    const gtkStylesheet = EXTENSION_DIR.get_child('gtk.css');
    const gtkLink = Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_config_dir(), 'gtk-4.0', 'gtk.css']));
    const offFile = Gio.File.new_for_path(THEME_OFF_FILE);
    const stTheme = () => St.ThemeContext.get_for_stage(global.stage).get_theme();

    // Where two stylesheets set the same thing with equally specific rules,
    // the shell uses the one loaded first, and it loads this extension's
    // stylesheet before calling enable(). So take ours out, load the theme,
    // and put ours back after it.
    let shellLoaded = false;
    const setShell = on => {
        const theme = stTheme();
        if (!on) {
            if (shellLoaded)
                theme.unload_stylesheet(shellStylesheet);
            shellLoaded = false;
            return;
        }
        if (shellLoaded)
            return;
        theme.unload_stylesheet(ownStylesheet);
        try {
            theme.load_stylesheet(shellStylesheet);
            shellLoaded = true;
        } catch (e) {
            console.warn(`${UUID}: theme stylesheet not loaded: ${e.message}`);
        }
        theme.load_stylesheet(ownStylesheet);
    };

    // Only ever adds or removes our own link, never a gtk.css of the user's.
    const setGtk = on => {
        let target = null;
        try {
            const info = gtkLink.query_info('standard::is-symlink,standard::symlink-target', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null);
            target = info.get_is_symlink() ? info.get_symlink_target() : '';
        } catch (e) {
            if (!e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)) {
                console.warn(`${UUID}: ${gtkLink.get_path()}: ${e.message}`);
                return;
            }
        }
        try {
            if (on && target === null && gtkStylesheet.query_exists(null)) {
                GLib.mkdir_with_parents(gtkLink.get_parent().get_path(), 0o755);
                gtkLink.make_symbolic_link(gtkStylesheet.get_path(), null);
            } else if (!on && target === gtkStylesheet.get_path()) {
                gtkLink.delete(null);
            }
        } catch (e) {
            if (!e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.EXISTS))
                console.warn(`${UUID}: ${gtkLink.get_path()}: ${e.message}`);
        }
    };

    const remember = on => {
        try {
            if (on) {
                offFile.delete(null);
            } else {
                GLib.mkdir_with_parents(offFile.get_parent().get_path(), 0o700);
                offFile.replace_contents(new Uint8Array(), null, false, Gio.FileCreateFlags.NONE, null);
            }
        } catch (e) {
            if (!e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
                console.warn(`${UUID}: ${THEME_OFF_FILE}: ${e.message}`);
        }
    };

    const on = !offFile.query_exists(null);
    setShell(on);
    setGtk(on);

    const toggle = new QuickSettings.QuickToggle({
        title: 'Dotfiles Theme',
        icon_name: 'preferences-desktop-appearance-symbolic',
        toggle_mode: true,
        checked: on,
    });
    toggle.connect('notify::checked', () => {
        setShell(toggle.checked);
        setGtk(toggle.checked);
        remember(toggle.checked);
    });

    const indicator = new QuickSettings.SystemIndicator();
    indicator.quickSettingsItems.push(toggle);
    Main.panel.statusArea.quickSettings.addExternalIndicator(indicator);

    return () => {
        toggle.destroy();
        indicator.destroy();
        setShell(false);
    };
}

// A dotted border around a workspace number, in its text colour, drawn by hand as the shell's
// CSS only has solid borders.
function createDottedBorder() {
    const border = new St.DrawingArea({x_expand: true, y_expand: true, visible: false});
    border.connect('repaint', area => {
        const {scaleFactor} = St.ThemeContext.get_for_stage(global.stage);
        const [width, height] = area.get_surface_size();
        const line = 2 * scaleFactor;
        const inset = line / 2;
        const radius = 4 * scaleFactor - inset; // the button's border-radius
        const right = width - inset, bottom = height - inset;

        const cr = area.get_context();
        cr.newSubPath();
        cr.arc(right - radius, inset + radius, radius, -Math.PI / 2, 0);
        cr.arc(right - radius, bottom - radius, radius, 0, Math.PI / 2);
        cr.arc(inset + radius, bottom - radius, radius, Math.PI / 2, Math.PI);
        cr.arc(inset + radius, inset + radius, radius, Math.PI, 3 * Math.PI / 2);
        cr.closePath();
        // Near zero-length dashes with round caps draw as dots. Cairo in GJS
        // refuses a dash of exactly zero.
        cr.setSourceColor(area.get_theme_node().get_foreground_color());
        cr.setLineWidth(line);
        cr.setLineCap(Cairo.LineCap.ROUND);
        cr.setDash([0.01, 4 * scaleFactor], 0);
        cr.stroke();
        cr.$dispose();
    });
    return border;
}

// Stopwatches right of the clock in the middle of the top bar. Each stopwatch's time so far in microseconds, and when it was last started
// if it is running. Kept outside the extension so they keep counting through
// it being disabled and re-enabled, which the shell does around the lock screen.
// The times are also saved to a file, so after a logout or reboot each
// stopwatch comes back paused at the time it had. Each also keeps a history of
// the times it had when it was ended in the last 24 hours, newest first:
// {elapsed, at}, with at the end's time in Unix seconds.
const STOPWATCH_FILE = GLib.build_filenamev([GLib.get_user_state_dir(), UUID, 'stopwatches.json']);

// Drop the measurements that ended longer ago than that.
function pruneStopwatchHistory(history) {
    const oldest = Math.floor(GLib.get_real_time() / 1e6) - config.stopwatchHistoryAge;
    return history.filter(entry => entry.at >= oldest);
}

function stopwatchElapsed(state) {
    return state.elapsed + (state.startedAt === null ? 0 : GLib.get_monotonic_time() - state.startedAt);
}

// A time in microseconds as hh:mm:ss.
function formatStopwatchTime(elapsed) {
    const seconds = Math.floor(elapsed / 1e6);
    const pad = number => `${number}`.padStart(2, '0');
    return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

// A time in hours to the nearest half, e.g. 0.5, 1 or 1.5, for a timesheet.
// Exact quarters round up, and any time at all counts as 0.5.
function stopwatchHours(elapsed) {
    return `${Math.max(1, Math.round(elapsed / (30 * 60 * 1e6))) / 2}`;
}

function loadStopwatches() {
    let saved = [];
    try {
        const [, contents] = GLib.file_get_contents(STOPWATCH_FILE);
        saved = JSON.parse(new TextDecoder().decode(contents));
    } catch {
        // No file yet, or an unreadable one: start from zero.
    }
    // Before the history, the file was just the list of times.
    const times = Array.isArray(saved) ? saved : saved?.times ?? [];
    const histories = Array.isArray(saved) ? [] : saved?.history ?? [];
    return Array.from({length: config.stopwatchCount}, (_value, i) => ({
        elapsed: Number.isFinite(times[i]) && times[i] > 0 ? times[i] : 0,
        startedAt: null,
        history: pruneStopwatchHistory((Array.isArray(histories[i]) ? histories[i] : [])
            .filter(entry => Number.isFinite(entry?.elapsed) && Number.isFinite(entry?.at))),
    }));
}

function saveStopwatches() {
    try {
        GLib.mkdir_with_parents(GLib.path_get_dirname(STOPWATCH_FILE), 0o700);
        GLib.file_set_contents(STOPWATCH_FILE, JSON.stringify({
            times: stopwatches.map(stopwatchElapsed),
            history: stopwatches.map(state => state.history),
        }));
    } catch (e) {
        console.error(`${UUID}: failed to save stopwatches: ${e.message}`);
    }
}

const stopwatches = Extension ? loadStopwatches() : [];

// A stopwatch in the top bar: click to start or pause it, right-click for a
// menu with a row of buttons to start, pause or end it; ending stores its
// time and zeroes it.
// The menu also lists its measurements, the time now and the times at its
// last Ends; clicking one copies it in hours.
function createStopwatch(index) {
    const state = stopwatches[index];
    const name = config.stopwatchCount > 1 ? `Stopwatch ${index + 1}` : 'Stopwatch';
    const button = new PanelMenu.Button(0.5, name);
    button.add_style_class_name('gnomeplusplus-stopwatch-button');
    const label = new St.Label({style_class: 'gnomeplusplus-stopwatch', y_align: Clutter.ActorAlign.CENTER});
    button.add_child(label);
    let timeoutId = 0;

    const elapsed = () => stopwatchElapsed(state);

    // Always hh:mm:ss. Running is blue, paused is white and an unused one is
    // dimmed.
    const update = () => {
        label.text = formatStopwatchTime(elapsed());

        const running = state.startedAt !== null;
        setActionSensitive(startAction, !running);
        setActionSensitive(pauseAction, running);
        const used = running || state.elapsed > 0;
        setActionSensitive(endAction, used);
        currentItem.visible = used;
        currentItem.label.text = `${label.text}  |  ${stopwatchHours(elapsed())} h  |  ${running ? 'In Progress' : 'Paused'}`;
        measurementsSeparator.visible = used || state.history.length > 0;
        setActionSensitive(clearAction, state.history.length > 0);
        for (const [name, on] of [['running', running], ['unused', !running && !state.elapsed]]) {
            if (on)
                label.add_style_class_name(`gnomeplusplus-stopwatch-${name}`);
            else
                label.remove_style_class_name(`gnomeplusplus-stopwatch-${name}`);
        }
        // The current measurement in the menu is blue while running as well.
        if (running)
            currentItem.label.add_style_class_name('gnomeplusplus-stopwatch-running');
        else
            currentItem.label.remove_style_class_name('gnomeplusplus-stopwatch-running');
    };

    // While it runs, redraw just after each whole second passes, and save the
    // time every few seconds: a shutdown gives no chance to.
    const tick = () => {
        if (timeoutId)
            GLib.source_remove(timeoutId);
        timeoutId = 0;
        update();
        if (state.startedAt === null)
            return;
        if (Math.floor(elapsed() / 1e6) % config.stopwatchSaveInterval === 0)
            saveStopwatches();
        const untilNextSecond = 1000 - Math.floor(elapsed() / 1000) % 1000;
        timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, untilNextSecond + 10, () => {
            timeoutId = 0;
            tick();
            return GLib.SOURCE_REMOVE;
        });
    };

    // The button's own gesture opens the menu on any click.
    button._clickGesture.set_enabled(false);
    const startPause = () => {
        if (state.startedAt === null) {
            state.startedAt = GLib.get_monotonic_time();
        } else {
            state.elapsed = elapsed();
            state.startedAt = null;
        }
        tick();
        saveStopwatches();
    };
    const click = new Clutter.ClickGesture({required_button: Clutter.BUTTON_PRIMARY});
    click.connect('recognize', () => {
        button.menu.close();
        startPause();
    });
    button.add_action(click);
    const openMenu = new Clutter.ClickGesture({required_button: Clutter.BUTTON_SECONDARY});
    openMenu.connect('recognize', () => button.menu.toggle());
    button.add_action(openMenu);

    // End stores the time as a measurement and goes back to zero.
    const end = () => {
        state.history.unshift({elapsed: elapsed(), at: Math.floor(GLib.get_real_time() / 1e6)});
        state.elapsed = 0;
        state.startedAt = null;
        showHistory();
        tick();
        saveStopwatches();
    };

    // Start, Pause and End side by side in one row, each a third of it. All
    // always there; the ones that don't apply right now are greyed out. The
    // menu stays open, so the measurements below show what they did.
    const actionsItem = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false});
    const actions = new St.BoxLayout({style_class: 'gnomeplusplus-stopwatch-actions', x_expand: true});
    actions.layout_manager.homogeneous = true;
    actionsItem.add_child(actions);
    button.menu.addMenuItem(actionsItem);
    const addAction = (text, callback) => {
        const action = new St.Button({label: text, style_class: 'button', x_expand: true, can_focus: true});
        action.connect('clicked', callback);
        actions.add_child(action);
        return action;
    };
    const setActionSensitive = (action, sensitive) => action.set({reactive: sensitive, can_focus: sensitive});
    const startAction = addAction('Start', startPause);
    const pauseAction = addAction('Pause', startPause);
    const endAction = addAction('End', end);

    // Measurements: the time now, kept up to date while it runs, then the
    // times at the Ends of the last 24 hours with when they ended, newest first, e.g.
    // "01:15:00 | 1.5 h | 30.09.2026 – 14.05:09". Clicking one copies its hours.
    // Copying says so for a moment, in a tooltip under the stopwatch.
    let copiedNote = null;
    let copiedTimeoutId = 0;
    const hideCopiedNote = () => {
        if (copiedTimeoutId)
            GLib.source_remove(copiedTimeoutId);
        copiedTimeoutId = 0;
        copiedNote?.destroy();
        copiedNote = null;
    };
    const copyHours = time => {
        St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, stopwatchHours(time));
        hideCopiedNote();
        copiedNote = showTooltip('Copied to clipboard', button.get_transformed_position()[0], button.get_transformed_size()[0]);
        copiedTimeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, config.copiedNoteTime, () => {
            copiedTimeoutId = 0;
            hideCopiedNote();
            return GLib.SOURCE_REMOVE;
        });
    };
    const measurementsSeparator = new PopupMenu.PopupSeparatorMenuItem('Measurements');
    button.menu.addMenuItem(measurementsSeparator);
    // Clear all, at the right end of that heading, forgets the ended ones.
    const clearAction = new St.Button({
        label: 'Clear all',
        style_class: 'button gnomeplusplus-stopwatch-clear',
        can_focus: true,
        y_align: Clutter.ActorAlign.CENTER,
    });
    clearAction.connect('clicked', () => {
        state.history = [];
        showHistory();
        update();
        saveStopwatches();
    });
    measurementsSeparator.add_child(clearAction);
    const currentItem = button.menu.addAction('', () => copyHours(elapsed()));
    const historySection = new PopupMenu.PopupMenuSection();
    button.menu.addMenuItem(historySection);
    const showHistory = () => {
        state.history = pruneStopwatchHistory(state.history);
        historySection.removeAll();
        for (const entry of state.history) {
            const when = GLib.DateTime.new_from_unix_local(entry.at).format('%d.%m.%Y – %H.%M:%S');
            const text = `${formatStopwatchTime(entry.elapsed)}  |  ${stopwatchHours(entry.elapsed)} h  |  ${when}`;
            historySection.addAction(text, () => copyHours(entry.elapsed));
        }
    };
    showHistory();
    // Also each time the menu opens, so ones that got too old are gone.
    button.menu.connect('open-state-changed', (_menu, open) => {
        if (open) {
            showHistory();
            update();
        }
    });

    addTooltip(button, () => name, button.menu);
    button.connect('destroy', () => {
        if (timeoutId)
            GLib.source_remove(timeoutId);
        hideCopiedNote();
        saveStopwatches();
    });
    tick();
    return button;
}

// Show desktop, in the top bar's right side between app indicators and the
// shell's own indicators: minimizes the current workspace's windows, and when
// none are left showing, a second click brings back the ones it minimized.
// From the overview or app grid it always closes them onto the bare desktop.
function createShowDesktopButton() {
    let minimized = [];
    const button = new St.Button({
        style_class: 'panel-button',
        child: new St.Icon({icon_name: 'user-desktop-symbolic', style_class: 'system-status-icon'}),
        accessible_name: 'Show Desktop',
    });
    addTooltip(button, () => 'Show Desktop');
    button.connect('clicked', () => {
        const workspace = global.workspace_manager.get_active_workspace();
        // Most recently used first.
        const windows = global.display.get_tab_list(Meta.TabList.NORMAL, workspace);
        const showing = windows.filter(window => !window.minimized && window.can_minimize());
        if (Main.overview.visible) {
            // Minimize first, so the overview closes straight onto the desktop.
            if (showing.length) {
                showing.forEach(window => window.minimize());
                minimized = showing;
            }
            Main.overview.hide();
        } else if (showing.length) {
            showing.forEach(window => window.minimize());
            minimized = showing;
        } else {
            // Back to front, so the last used window ends up on top and focused.
            const time = global.get_current_time();
            minimized.filter(window => windows.includes(window) && window.minimized)
                .reverse()
                .forEach(window => window.activate(time));
            minimized = [];
        }
    });
    return button;
}

// An app grid button and app launchers next to the workspace buttons. The
// launchers are the apps pinned to the (hidden) dash, so an app's "Pin to Dash"
// adds it. So does dropping it from the app grid among the launchers; dragging
// a launcher moves it, and its right-click menu unpins it.
// Clicking a launcher always opens a new window, even when the app is running,
// and closes the overview or app grid if it is open.
function createAppButtons() {
    const favorites = AppFavorites.getAppFavorites();
    const laters = global.compositor.get_laters();
    const box = new St.BoxLayout({style_class: 'gnomeplusplus-apps'});
    let launchers = []; // {id, button} of the pinned apps, in order
    let laterId = 0;

    const allApps = new St.Button({
        style_class: 'gnomeplusplus-app',
        child: new St.Icon({icon_name: 'view-app-grid-symbolic', style_class: 'gnomeplusplus-app-icon'}),
        accessible_name: 'Show Apps',
    });
    allApps.connect('clicked', toggleAppGrid);
    addTooltip(allApps, () => 'Show Apps');
    box.add_child(allApps);

    // Shows where a dragged app would land.
    const placeholder = new St.Widget({style_class: 'gnomeplusplus-app-placeholder'});
    let placeholderPosition = -1;
    const removePlaceholder = () => {
        if (placeholder.get_parent())
            box.remove_child(placeholder);
        placeholderPosition = -1;
    };

    // Changing the pinned apps rebuilds the launchers, so wait until the menu
    // item or drag that asked for it is done with them.
    const changeLater = change => {
        if (laterId)
            laters.remove(laterId);
        laterId = laters.add(Meta.LaterType.BEFORE_REDRAW, () => {
            laterId = 0;
            change();
            return GLib.SOURCE_REMOVE;
        });
    };

    const createLauncher = app => {
        const createIcon = () => new St.Icon({gicon: app.get_icon(), style_class: 'gnomeplusplus-app-icon'});
        const button = new St.Button({
            style_class: 'gnomeplusplus-app',
            child: createIcon(),
            accessible_name: app.get_name(),
            button_mask: St.ButtonMask.ONE | St.ButtonMask.THREE,
        });
        const menu = createPanelMenu(button);
        menu.addAction('Unpin', () => changeLater(() => favorites.removeFavorite(app.get_id())));
        // From the overview or app grid, close it so the new window shows.
        button.connect('clicked', (_button, clickedButton) => {
            if (clickedButton === Clutter.BUTTON_SECONDARY) {
                menu.toggle();
                return;
            }
            menu.close();
            Main.overview.hide();
            app.open_new_window(-1);
        });
        addTooltip(button, () => app.get_name(), menu);

        // The button stays in place, dimmed, while a copy of its icon is dragged.
        button._delegate = {app, getDragActor: createIcon, getDragActorSource: () => button};
        const draggable = DND.makeDraggable(button, {timeoutThreshold: 200});
        const endDrag = () => {
            button.opacity = 255;
            removePlaceholder();
        };
        draggable.connect('drag-begin', () => {
            menu.close();
            button.opacity = 100;
        });
        draggable.connect('drag-cancelled', endDrag);
        draggable.connect('drag-end', endDrag);
        return button;
    };

    const rebuild = () => {
        removePlaceholder();
        launchers.forEach(({button}) => button.destroy());
        launchers = [];
        for (const app of favorites.getFavorites()) {
            const button = createLauncher(app);
            launchers.push({id: app.get_id(), button});
            box.add_child(button);
        }
    };

    // The app of a dragged app grid icon or launcher.
    const getDraggedApp = source => {
        const app = source?.app;
        return app instanceof Shell.App && !app.is_window_backed() ? app : null;
    };

    // The launchers left of x, which is relative to the box.
    const getLaunchersBefore = x => launchers.filter(({button}) => {
        const {x1, x2} = button.get_allocation_box();
        return (x1 + x2) / 2 < x;
    });

    box._delegate = {
        handleDragOver(source, _actor, x) {
            const app = getDraggedApp(source);
            if (!app)
                return DND.DragMotionResult.NO_DROP;

            const position = getLaunchersBefore(x).length;
            if (position !== placeholderPosition) {
                // Skip the app grid button. The index is the one after taking
                // the placeholder out, as is the position.
                if (placeholder.get_parent())
                    box.set_child_at_index(placeholder, position + 1);
                else
                    box.insert_child_at_index(placeholder, position + 1);
                placeholderPosition = position;
            }
            return favorites.isFavorite(app.get_id()) ? DND.DragMotionResult.MOVE_DROP : DND.DragMotionResult.COPY_DROP;
        },

        acceptDrop(source, _actor, x) {
            const id = getDraggedApp(source)?.get_id();
            if (!id)
                return false;

            // Its place among the other pinned apps.
            const position = getLaunchersBefore(x).filter(launcher => launcher.id !== id).length;
            removePlaceholder();
            changeLater(() => {
                if (favorites.isFavorite(id))
                    favorites.moveFavoriteToPos(id, position);
                else
                    favorites.addFavoriteAtPos(id, position);
            });
            return true;
        },
    };

    // Drop the placeholder when the drag leaves the launchers or ends there
    // without a drop.
    const dragMonitor = {
        dragMotion: ({targetActor}) => {
            if (!targetActor || !box.contains(targetActor))
                removePlaceholder();
            return DND.DragMotionResult.CONTINUE;
        },
    };
    DND.addDragMonitor(dragMonitor);
    Main.overview.connectObject(
        'item-drag-end', removePlaceholder,
        'item-drag-cancelled', removePlaceholder,
        box);
    favorites.connectObject('changed', () => rebuild(), box);

    box.connect('destroy', () => {
        DND.removeDragMonitor(dragMonitor);
        if (laterId)
            laters.remove(laterId);
        removePlaceholder();
        placeholder.destroy();
    });

    rebuild();
    return box;
}

// Open the app grid, or close it if it is already showing. The overview
// ignores showApps() while it is open, so flip the (hidden) dash button then.
function toggleAppGrid() {
    const showAppsButton = Main.overview.dash.showAppsButton;
    if (!Main.overview.visible)
        Main.overview.showApps();
    else if (showAppsButton.checked)
        Main.overview.hide();
    else
        showAppsButton.checked = true;
}

// Simplified blur-my-shell: the top bar blurs whatever is behind it, and the
// overview and app grid sit on a blurred copy of the wallpaper.
function blurEffect(mode) {
    return new Shell.BlurEffect({mode, radius: config.blurRadius, brightness: config.blurBrightness});
}

// A blurred copy of one monitor's wallpaper, added to group.
function blurredWallpaper(group, monitorIndex) {
    const manager = new Background.BackgroundManager({container: group, monitorIndex});
    // The manager swaps in a new actor when the wallpaper changes. Its
    // wallpaper starts dimmed to 0.5; undo that so only the blur dims.
    const blur = () => {
        manager.backgroundActor.content.brightness = 1;
        manager.backgroundActor.add_effect(blurEffect(Shell.BlurMode.ACTOR));
    };
    manager.connect('changed', blur);
    blur();
    return manager;
}

function createOverviewBackground() {
    const group = new Meta.BackgroundGroup();
    let managers = [];

    const rebuild = () => {
        managers.forEach(manager => manager.destroy());
        managers = Main.layoutManager.monitors.map((_monitor, monitorIndex) => blurredWallpaper(group, monitorIndex));
    };

    Main.layoutManager.connectObject('monitors-changed', rebuild, group);
    group.connect('destroy', () => managers.forEach(manager => manager.destroy()));
    rebuild();
    return group;
}

// Fades out the corners of the actor it is on, rounding it to a radius. The
// texture it draws is padded a little around the actor, so find the actor's
// own pixels inside it first. The curve sits a pixel inside the radius, so the
// soft edge of the actor's own rounded border doesn't show it.
const CORNER_DECLARATIONS = `
uniform vec2 texture_size;
uniform vec2 size;
uniform float radius;
`;
const CORNER_CODE = `
vec2 position = cogl_tex_coord_in[0].xy * texture_size - (texture_size - size) * 0.5;
vec2 edge = min(position, size - position);
if (edge.x < radius && edge.y < radius)
    cogl_color_out *= clamp(radius - distance(edge, vec2(radius)) - 0.5, 0.0, 1.0);
`;

const CornerEffect = Extension ? GObject.registerClass(
class GnomePlusPlusCornerEffect extends Shell.GLSLEffect {
    vfunc_build_pipeline() {
        this.add_glsl_snippet(Cogl.SnippetHook.FRAGMENT, CORNER_DECLARATIONS, CORNER_CODE, false);
    }

    setRadius(radius) {
        this.set_uniform_float(this.get_uniform_location('radius'), 1, [radius]);
        this.queue_repaint();
    }

    vfunc_paint_target(node, paintContext) {
        const [, textureWidth, textureHeight] = this.get_target_size();
        const actor = this.get_actor();
        this.set_uniform_float(this.get_uniform_location('texture_size'), 2, [textureWidth, textureHeight]);
        this.set_uniform_float(this.get_uniform_location('size'), 2, [actor.width, actor.height]);
        super.vfunc_paint_target(node, paintContext);
    }
}) : null;

// Blur-my-shell's static popup blur: while the actor shows, a blurred copy of
// the wallpaper sits right behind it, rounded to the actor's own corners and
// faded with it. The shell's live blur can only cover a square area, which
// shows as dark corners around a rounded popup. Returns a function that undoes it.
function roundedWallpaperBlur(target) {
    let backdrop = null, wallpaper = null, manager = null, monitorIndex = -1, shownRadius = -1;

    let updateId = 0;
    const hide = () => backdrop?.destroy();
    // Also when the shell destroys the backdrop, e.g. on logout, which takes
    // the wallpaper actors with it before the manager can.
    const onBackdropDestroyed = () => {
        global.stage.disconnect(updateId);
        if (manager) {
            manager.backgroundActor = manager._newBackgroundActor = null;
            manager.destroy();
        }
        backdrop = wallpaper = manager = null;
        monitorIndex = -1;
        shownRadius = -1;
    };

    // Called before every frame while the target shows, to follow it about.
    const sync = () => {
        let top = target;
        while (top && top.get_parent() !== Main.uiGroup)
            top = top.get_parent();
        if (!top || !target.mapped) {
            hide();
            return;
        }

        const index = Main.layoutManager.findIndexForActor(target);
        if (index !== monitorIndex) {
            manager?.destroy();
            manager = blurredWallpaper(wallpaper, index);
            monitorIndex = index;
        }

        // Nothing to follow until the target has been laid out.
        const {origin: {x, y}, size: {width, height}} = target.get_transformed_extents();
        backdrop.visible = [x, y, width, height].every(Number.isFinite) && width > 0 && height > 0;
        if (!backdrop.visible)
            return;
        if (backdrop.x !== x || backdrop.y !== y || backdrop.width !== width || backdrop.height !== height) {
            backdrop.set_position(x, y);
            backdrop.set_size(width, height);
            wallpaper.set_position(-x, -y);
        }
        if (backdrop.get_next_sibling() !== top)
            Main.uiGroup.set_child_below_sibling(backdrop, top);
        backdrop.opacity = target.get_paint_opacity();

        // Scaled along with the target, e.g. while a menu zooms open.
        // Pill shapes have a huge radius in the theme.
        const themeRadius = target.get_theme_node().get_border_radius(St.Corner.TOPLEFT) * width / (target.width || 1);
        const radius = Math.min(themeRadius, width / 2, height / 2);
        if (radius !== shownRadius) {
            backdrop.get_effect('gnomeplusplus-corners').setRadius(radius);
            shownRadius = radius;
        }
    };

    const show = () => {
        if (backdrop)
            return;
        backdrop = new Clutter.Actor({clip_to_allocation: true});
        backdrop.connect('destroy', onBackdropDestroyed);
        backdrop.add_effect_with_name('gnomeplusplus-corners', new CornerEffect());
        wallpaper = new Meta.BackgroundGroup();
        backdrop.add_child(wallpaper);
        Main.uiGroup.add_child(backdrop);
        updateId = global.stage.connect('before-update', sync);
        sync();
    };

    const mappedId = target.connect('notify::mapped', () => (target.mapped ? show() : hide()));
    const destroyId = target.connect('destroy', hide);
    if (target.mapped)
        show();

    return () => {
        target.disconnect(mappedId);
        target.disconnect(destroyId);
        hide();
    };
}

// Top bar menus, notification popups, volume and brightness popups, the
// Alt+Tab and workspace switchers, dialogs, app folders and the log out /
// restart / shut down dialog blur what is behind them too. The shell creates
// these on demand, so blur each one as it first appears. The rounded popups
// and dialogs get the wallpaper blur, the full-screen folders and log out
// dialog the live blur. Returns a function that undoes it.
function blurPopups() {
    const blurred = new Map(); // actor -> function that undoes its blur
    const blur = (actor, rounded = false) => {
        if (blurred.has(actor))
            return;
        let undo;
        if (rounded) {
            undo = roundedWallpaperBlur(actor);
        } else {
            actor.add_effect_with_name('gnomeplusplus-blur', blurEffect(Shell.BlurMode.BACKGROUND));
            undo = () => actor.remove_effect_by_name('gnomeplusplus-blur');
        }
        actor.add_style_class_name('gnomeplusplus-blurred');
        blurred.set(actor, () => {
            undo();
            actor.remove_style_class_name('gnomeplusplus-blurred');
        });
        actor.connect('destroy', () => blurred.delete(actor));
    };

    const menuOpen = PopupMenu.PopupMenu.prototype.open;
    PopupMenu.PopupMenu.prototype.open = function (...args) {
        if (this.sourceActor && Main.panel.contains(this.sourceActor))
            blur(this.box, true);
        return menuOpen.apply(this, args);
    };

    // An open folder covers the screen and shades everything behind it almost
    // black. Blur that whole area instead, and re-aim the shell's shade fades
    // at a light tint right after it starts them.
    const folder = AppDisplay.AppFolderDialog.prototype;
    const {popup, _zoomAndFadeIn: zoomAndFadeIn, _setLighterBackground: setLighterBackground} = folder;
    const {_zoomAndFadeOut: zoomAndFadeOut} = folder;
    const FOLDER_ANIMATION_TIME = 200; // the shell's FOLDER_DIALOG_ANIMATION_TIME
    const shade = (dialog, alpha) => dialog.ease({
        background_color: new Cogl.Color({red: 0, green: 0, blue: 0, alpha}),
        duration: FOLDER_ANIMATION_TIME,
        mode: Clutter.AnimationMode.EASE_OUT_QUAD,
    });
    // The blur grows in as the folder zooms open and fades out as it closes.
    const easeBlur = (dialog, radius, brightness) => {
        if (!dialog.get_effect('gnomeplusplus-blur'))
            return;
        const params = {duration: FOLDER_ANIMATION_TIME, mode: Clutter.AnimationMode.EASE_OUT_QUAD};
        dialog.ease_property('@effects.gnomeplusplus-blur.radius', radius, params);
        dialog.ease_property('@effects.gnomeplusplus-blur.brightness', brightness, params);
    };
    folder.popup = function (...args) {
        blur(this);
        return popup.apply(this, args);
    };
    folder._zoomAndFadeIn = function (...args) {
        zoomAndFadeIn.apply(this, args);
        shade(this, config.folderShade);
        this.get_effect('gnomeplusplus-blur')?.set({radius: 0, brightness: 1});
        easeBlur(this, config.blurRadius, config.blurBrightness);
    };
    folder._zoomAndFadeOut = function (...args) {
        zoomAndFadeOut.apply(this, args);
        easeBlur(this, 0, 1);
    };
    folder._setLighterBackground = function (lighter) {
        setLighterBackground.call(this, lighter);
        shade(this, lighter ? config.folderShadeLighter : config.folderShade);
    };

    // The end session dialog is a full-screen layer holding the shade and the
    // dialog box, so blurring the layer blurs the whole screen behind it.
    const modalOpen = ModalDialog.ModalDialog.prototype.open;
    // Other dialogs, e.g. Alt+F2 and password prompts, blur just their box.
    ModalDialog.ModalDialog.prototype.open = function (...args) {
        if (this instanceof EndSessionDialog.EndSessionDialog)
            blur(this);
        else
            blur(this.dialogLayout._dialog, true);
        return modalOpen.apply(this, args);
    };

    const osdShow = OsdWindow.OsdWindow.prototype.show;
    OsdWindow.OsdWindow.prototype.show = function (...args) {
        blur(this._hbox, true);
        return osdShow.apply(this, args);
    };

    // Alt+Tab adds its window thumbnails as a second list later on.
    const switcherShow = SwitcherPopup.SwitcherPopup.prototype.show;
    SwitcherPopup.SwitcherPopup.prototype.show = function (...args) {
        this.connectObject('child-added', (_popup, child) => {
            if (child.has_style_class_name?.('switcher-list'))
                blur(child, true);
        }, this);
        return switcherShow.apply(this, args);
    };

    const workspacePopup = WorkspaceSwitcherPopup.WorkspaceSwitcherPopup.prototype;
    const workspacePopupDisplay = workspacePopup.display;
    workspacePopup.display = function (...args) {
        workspacePopupDisplay.apply(this, args);
        for (const monitorPopup of this)
            blur(monitorPopup._list, true);
    };

    const bannerBin = Main.messageTray._bannerBin;
    const bannerId = bannerBin.connect('child-added', (_bin, banner) => blur(banner, true));

    return () => {
        PopupMenu.PopupMenu.prototype.open = menuOpen;
        Object.assign(folder, {
            popup,
            _zoomAndFadeIn: zoomAndFadeIn,
            _zoomAndFadeOut: zoomAndFadeOut,
            _setLighterBackground: setLighterBackground,
        });
        ModalDialog.ModalDialog.prototype.open = modalOpen;
        OsdWindow.OsdWindow.prototype.show = osdShow;
        SwitcherPopup.SwitcherPopup.prototype.show = switcherShow;
        workspacePopup.display = workspacePopupDisplay;
        bannerBin.disconnect(bannerId);
        blurred.forEach(undo => undo());
    };
}

// The app grid leaves out the apps pinned to the dash, and unpins one that is
// dropped on the grid. Keep the pins from it, so that every app is always in
// the grid, pinned or not.
function showPinnedAppsInGrid() {
    const favorites = AppFavorites.getAppFavorites();
    const methods = [
        [AppDisplay.AppDisplay.prototype, '_loadApps'],
        [AppDisplay.AppDisplay.prototype, '_onDragBegin'],
        [AppDisplay.AppDisplay.prototype, 'acceptDrop'],
        [AppDisplay.FolderView.prototype, '_loadApps'],
    ].map(([prototype, name]) => [prototype, name, prototype[name]]);

    // These can run inside each other, e.g. dropping an icon out of a folder
    // reloads the grid before the drop checks for a pin, so only the
    // outermost one puts isFavorite back.
    let depth = 0;
    for (const [prototype, name, method] of methods) {
        prototype[name] = function (...args) {
            if (depth++ === 0)
                favorites.isFavorite = () => false;
            try {
                return method.apply(this, args);
            } finally {
                if (--depth === 0)
                    delete favorites.isFavorite;
            }
        };
    }
    // Reload the grid and its folders.
    favorites.emit('changed');

    return () => {
        for (const [prototype, name, method] of methods)
            prototype[name] = method;
        favorites.emit('changed');
    };
}

// The app grid follows its saved layout and puts the apps that turn up later
// at the end, and is in name order only as long as nothing is saved. Place
// its icons, and those in its folders, by name whatever the layout says.
function sortAppGrid() {
    const favorites = AppFavorites.getAppFavorites();
    const grid = AppDisplay.AppDisplay.prototype;
    const folder = AppDisplay.FolderView.prototype;
    const {_loadApps: loadApps, _getItemPosition: getItemPosition} = grid;
    const {_loadApps: loadFolderApps} = folder;
    // Each grid's icon ids in name order.
    const order = new WeakMap();

    grid._loadApps = function (...args) {
        const icons = loadApps.apply(this, args);
        order.set(this, icons
            .filter(icon => icon !== this._placeholder)
            .sort((a, b) => a.name.localeCompare(b.name))
            .map(icon => icon.id));
        return icons;
    };
    // An icon dragged in from the dash stays where it is held.
    grid._getItemPosition = function (item) {
        const index = item === this._placeholder ? -1 : order.get(this)?.indexOf(item.id) ?? -1;
        if (index === -1)
            return getItemPosition.call(this, item);
        const {itemsPerPage} = this._grid;
        return [Math.floor(index / itemsPerPage), index % itemsPerPage];
    };
    // A folder places its icons in the order of its app list.
    folder._loadApps = function (...args) {
        const icons = loadFolderApps.apply(this, args);
        this._apps.sort((a, b) => a.get_name().localeCompare(b.get_name()));
        return icons;
    };
    // Reload the grid and its folders.
    favorites.emit('changed');

    return () => {
        Object.assign(grid, {_loadApps: loadApps, _getItemPosition: getItemPosition});
        folder._loadApps = loadFolderApps;
        favorites.emit('changed');
    };
}

// A gap of config.tileGap along each screen's edges, below the top bar too, on
// workspaces in either mode: extra struts, the space the top bar reserves, so
// the work area shrinks by the gap and tiled and half-snapped windows get it
// at the screen's edges. A screen with a maximized window on a workspace has
// no gap there, so the window fills the screen. Returns a function that undoes
// it.
function setupScreenGaps() {
    const isMaximizedOn = (workspace, monitor) => workspace.list_windows().some(window =>
        window.get_monitor() === monitor && !window.minimized &&
        window.maximized_horizontally && window.maximized_vertically);
    const gapStruts = workspace => {
        const gap = config.tileGap;
        const struts = [];
        for (const monitor of Main.layoutManager.monitors) {
            if (isMaximizedOn(workspace, monitor.index))
                continue;
            const {x, y, width, height} = monitor;
            const top = gap + (monitor.index === Main.layoutManager.primaryIndex ? Main.layoutManager.panelBox.height : 0);
            for (const [rect, side] of [
                [{x, y, width, height: top}, Meta.Side.TOP],
                [{x, y: y + height - gap, width, height: gap}, Meta.Side.BOTTOM],
                [{x, y, width: gap, height}, Meta.Side.LEFT],
                [{x: x + width - gap, y, width: gap, height}, Meta.Side.RIGHT],
            ])
                struts.push(new Meta.Strut({rect: new Mtk.Rectangle(rect), side}));
        }
        return struts;
    };

    // The shell sets the same struts on every workspace; add each one's gaps.
    const workspace = Meta.Workspace.prototype;
    const {set_builtin_struts: setStruts} = workspace;
    workspace.set_builtin_struts = function (struts) {
        setStruts.call(this, [...struts, ...gapStruts(this)]);
    };

    // Set the struts again only when a screen gains or loses its gap.
    const tracker = {};
    const gapless = () => {
        const manager = global.workspace_manager;
        return Array.from({length: manager.n_workspaces}, (_value, i) => manager.get_workspace_by_index(i))
            .flatMap((ws, i) => Main.layoutManager.monitors
                .filter(monitor => isMaximizedOn(ws, monitor.index)).map(monitor => `${i}:${monitor.index}`))
            .join(' ');
    };
    let last = gapless();
    const check = () => {
        const now = gapless();
        if (now !== last) {
            last = now;
            Main.layoutManager._queueUpdateRegions();
        }
    };
    const watch = window => window.connectObject(
        'notify::maximized-horizontally', check,
        'notify::maximized-vertically', check,
        'notify::minimized', check,
        'workspace-changed', check,
        'unmanaged', () => {
            window.disconnectObject(tracker);
            check();
        },
        tracker);
    global.get_window_actors().forEach(actor => watch(actor.meta_window));
    global.display.connectObject(
        'window-created', (_display, window) => watch(window),
        'window-entered-monitor', check,
        tracker);
    global.workspace_manager.connectObject(
        'workspace-added', check,
        'workspace-removed', check,
        'workspaces-reordered', check,
        tracker);
    Main.layoutManager._queueUpdateRegions();

    return () => {
        global.display.disconnectObject(tracker);
        global.workspace_manager.disconnectObject(tracker);
        global.get_window_actors().forEach(actor => actor.meta_window.disconnectObject(tracker));
        workspace.set_builtin_struts = setStruts;
        Main.layoutManager._queueUpdateRegions();
    };
}

// Dropping an app icon on another in the app grid no longer makes a folder
// of the two (the folders themselves are emptied in SETTINGS). Dragging icons
// still reorders them. Returns a function that undoes it.
function preventAppFolders() {
    const icon = AppDisplay.AppIcon.prototype;
    const {_canAccept: canAccept} = icon;
    icon._canAccept = () => false;
    return () => (icon._canAccept = canAccept);
}

// Double-clicking empty top bar space sets off a few fireworks around the
// middle of the primary screen, each with the bang of assets/firework.wav, while
// assets/celebration.wav plays over them. Returns a function that undoes it.
function setupFireworks(dir) {
    const sound = dir.get_child('assets/firework.wav');
    const music = dir.get_child('assets/celebration.wav');
    let fireworks = null;
    let timeoutId = 0;
    let bangIds = [];

    const bang = () => global.display.get_sound_player().play_from_file(sound, 'Firework', null);

    const stop = () => {
        if (timeoutId)
            GLib.source_remove(timeoutId);
        timeoutId = 0;
        bangIds.forEach(id => GLib.source_remove(id));
        bangIds = [];
        if (fireworks) {
            fireworks.destroy();
            fireworks = null;
            global.compositor.enable_unredirect();
        }
    };

    const dot = (size, [red, green, blue]) => new St.Widget({
        width: size,
        height: size,
        // St keeps the radius to half the size, which makes a circle.
        style: `background-color: rgb(${red}, ${green}, ${blue}); border-radius: 999px;`,
        pivot_point: new Graphene.Point({x: 0.5, y: 0.5}),
    });

    const burst = (cx, cy, radius, delay, life, scaleFactor) => {
        const {fireworkColors: colors} = config;
        const {fireworkSparks: sparks} = config;
        const pick = () => colors[Math.floor(Math.random() * colors.length)];
        const [main, accent] = [pick(), pick()];

        // Hidden until its turn, so its sparks don't sit at the center.
        const group = new Clutter.Actor({opacity: 0});
        fireworks.add_child(group);
        group.ease({opacity: 255, delay, duration: 1});

        // Its bang, as it goes off.
        if (delay) {
            const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.round(delay), () => {
                bangIds = bangIds.filter(other => other !== id);
                bang();
                return GLib.SOURCE_REMOVE;
            });
            bangIds.push(id);
        } else {
            bang();
        }

        // A flash where it goes off.
        const flashSize = 24 * scaleFactor;
        const flash = dot(flashSize, [255, 255, 255]);
        flash.set_position(cx - flashSize / 2, cy - flashSize / 2);
        group.add_child(flash);
        flash.ease({
            scale_x: 3,
            scale_y: 3,
            opacity: 0,
            delay,
            duration: 350,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });

        for (let i = 0; i < sparks; i++) {
            const size = (3 + Math.random() * 3) * scaleFactor;
            const angle = (i + Math.random() * 0.5) / sparks * 2 * Math.PI;
            // Most sparks make the shell, the rest fill it in.
            const reach = radius * (i % 3 ? 0.85 + Math.random() * 0.15 : 0.3 + Math.random() * 0.5);

            // The carrier flies out from the center and slows down, the
            // spark inside it falls and fades. Two actors, since one
            // property can't take two easings at once. Translation rather
            // than x/y: changing the position re-lays out the whole layer
            // every frame, translation only changes how it's drawn.
            const carrier = new Clutter.Actor({x: cx - size / 2, y: cy - size / 2});
            const spark = dot(size, i % 4 ? main : accent);
            carrier.add_child(spark);
            group.add_child(carrier);

            const duration = life * (0.75 + Math.random() * 0.25);
            carrier.ease({
                translation_x: Math.cos(angle) * reach,
                translation_y: Math.sin(angle) * reach,
                delay,
                duration,
                mode: Clutter.AnimationMode.EASE_OUT_EXPO,
            });
            spark.ease({
                translation_y: radius * 0.4,
                delay,
                duration,
                mode: Clutter.AnimationMode.EASE_IN_QUAD,
            });
            spark.ease({
                opacity: 0,
                scale_x: 0.3,
                scale_y: 0.3,
                delay,
                duration,
                mode: Clutter.AnimationMode.EASE_IN_CUBIC,
            });
        }
    };

    const celebrate = () => {
        if (fireworks)
            return;

        const {width, height} = global.stage;
        const monitor = Main.layoutManager.primaryMonitor;
        const {scaleFactor} = St.ThemeContext.get_for_stage(global.stage);
        fireworks = new Clutter.Actor({width, height});
        // A fullscreen window skips the compositor and goes straight to the
        // screen, which leaves no shell drawing on top of it. Composite while
        // the fireworks go off so they show over e.g. fullscreen Chrome.
        global.compositor.disable_unredirect();
        Main.layoutManager.uiGroup.add_child(fireworks);
        global.display.get_sound_player().play_from_file(music, 'Celebration', null);

        // Each burst lasts about half the show, and they go off one after
        // another over the rest, the first at once.
        const {fireworkBursts: bursts, fireworksDuration: total} = config;
        const life = total / 2;
        const short = Math.min(monitor.width, monitor.height);
        for (let b = 0; b < bursts; b++) {
            const step = (total - life) / Math.max(1, bursts - 1);
            const delay = b ? step * (b - 0.3 + Math.random() * 0.3) : 0;
            burst(
                monitor.x + monitor.width * (0.5 + (Math.random() - 0.5) * 0.3),
                monitor.y + monitor.height * (0.45 + (Math.random() - 0.5) * 0.25),
                short * (0.15 + Math.random() * 0.1),
                delay, life, scaleFactor);
        }

        timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, total, () => {
            timeoutId = 0;
            stop();
            return GLib.SOURCE_REMOVE;
        });
    };

    // Count clicks ourselves, watching presses before the top bar's own
    // gesture sees them: with a maximized window that gesture starts a window
    // move, which takes over input and swallows a gesture's second click.
    let last = null;
    const pressId = Main.panel.connect('captured-event::button', (_panel, event) => {
        if (event.type() !== Clutter.EventType.BUTTON_PRESS || event.get_button() !== Clutter.BUTTON_PRIMARY)
            return Clutter.EVENT_PROPAGATE;

        // Only presses on the top bar itself, not on its buttons or its
        // clickable edges.
        const [x, y] = event.get_coords();
        if (global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, x, y) !== Main.panel ||
            (config.edgeClick && edgeAt(x, y))) {
            last = null;
            return Clutter.EVENT_PROPAGATE;
        }

        const settings = Clutter.Settings.get_default();
        const time = event.get_time();
        if (last && time - last.time <= settings.double_click_time &&
            Math.hypot(x - last.x, y - last.y) <= settings.double_click_distance) {
            last = null;
            celebrate();
        } else {
            last = {time, x, y};
        }
        return Clutter.EVENT_PROPAGATE;
    });

    return () => {
        Main.panel.disconnect(pressId);
        stop();
    };
}

// The top bar has an empty strip at its left end, EDGE_WIDTH wide (the
// stylesheet leaves the room), which the pointer lands on when thrown into
// the top-left corner of the screen. Clicking it toggles the app grid.
const EDGE_WIDTH = 1;
const EDGES = [
    {
        text: 'Show Apps',
        start: () => Main.panel.get_transformed_position()[0],
        activate: () => toggleAppGrid(),
    },
];

function edgeWidth() {
    return EDGE_WIDTH * St.ThemeContext.get_for_stage(global.stage).scaleFactor;
}

// The edge at a point of the screen, if any.
function edgeAt(x, y) {
    const [, panelY] = Main.panel.get_transformed_position();
    if (y < panelY || y >= panelY + Main.panel.height)
        return null;
    return EDGES.find(edge => x >= edge.start() && x < edge.start() + edgeWidth()) ?? null;
}

// Returns a function that undoes it.
function setupEdgeClicks() {
    const pressId = Main.panel.connect('captured-event::button', (_panel, event) => {
        if (event.type() !== Clutter.EventType.BUTTON_PRESS || event.get_button() !== Clutter.BUTTON_PRIMARY)
            return Clutter.EVENT_PROPAGATE;

        const edge = edgeAt(...event.get_coords());
        if (!edge)
            return Clutter.EVENT_PROPAGATE;
        edge.activate();
        return Clutter.EVENT_STOP;
    });

    return () => Main.panel.disconnect(pressId);
}

// Tooltips for the top bar's clickable edges. They aren't buttons of
// their own, so follow the pointer over the top bar; once it is on an edge,
// keep checking it is still there, as leaving the bar sends no more motion.
// Returns a function that undoes it.
function setupEdgeTooltips() {
    let hovered = null;
    let tooltip = null;
    let timeoutId = 0;
    let pollId = 0;

    const leave = () => {
        for (const id of [timeoutId, pollId]) {
            if (id)
                GLib.source_remove(id);
        }
        timeoutId = pollId = 0;
        tooltip?.destroy();
        tooltip = hovered = null;
        pointerOnEdge = false;
    };

    const enter = edge => {
        leave();
        hovered = edge;
        pointerOnEdge = true;
        hideButtonTooltips.forEach(hide => hide());
        timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, config.tooltipDelay, () => {
            timeoutId = 0;
            tooltip = showTooltip(edge.text, edge.start(), edgeWidth());
            return GLib.SOURCE_REMOVE;
        });
        // Check against where the edge is now: the top bar has no size for a
        // moment while the shell lays itself out again, e.g. as the app grid
        // opens, which would look like the pointer having left.
        const [left, right] = [edge.start(), edge.start() + edgeWidth()];
        const [, top] = Main.panel.get_transformed_position();
        const bottom = top + Main.panel.height;
        pollId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 100, () => {
            const [x, y] = global.get_pointer();
            if (x >= left && x < right && y >= top && y < bottom)
                return GLib.SOURCE_CONTINUE;
            pollId = 0;
            leave();
            return GLib.SOURCE_REMOVE;
        });
    };

    const eventId = Main.panel.connect('captured-event', (_panel, event) => {
        if (event.type() === Clutter.EventType.MOTION) {
            const edge = edgeAt(...event.get_coords());
            if (edge !== hovered) {
                if (edge)
                    enter(edge);
                else
                    leave();
            }
        } else if (event.type() === Clutter.EventType.BUTTON_PRESS) {
            leave();
        }
        return Clutter.EVENT_PROPAGATE;
    });

    return () => {
        Main.panel.disconnect(eventId);
        leave();
    };
}

function wallpaperSettings(dir) {
    const wallpaper = realDir(dir).resolve_relative_path('../images/Wallpaper.svg');
    if (!wallpaper.query_exists(null)) {
        console.warn(`${UUID}: wallpaper not found at ${wallpaper.get_path()}`);
        return [];
    }

    const uri = new GLib.Variant('s', wallpaper.get_uri()).print(false);
    return [
        ['org.gnome.desktop.background', 'picture-uri', uri],
        ['org.gnome.desktop.background', 'picture-uri-dark', uri],
        ['org.gnome.desktop.background', 'picture-options', "'zoom'"],
    ];
}

if (!Extension) {
    applySettings(Gio.File.new_for_uri(import.meta.url).get_parent());
    setTimezone(config.timezone);
}

export default class GnomePlusPlusExtension extends (Extension ?? Object) {
    // Sets up the features that are switched on in settings.js, each leaving
    // behind a function that undoes it.
    enable() {
        applySettings(this.dir);
        setTimezone(config.timezone);

        const undo = this._undo = [];

        undo.push(createThemeToggle(this.dir.get_child('stylesheet.css')));
        const {dateMenu, quickSettings} = Main.panel.statusArea;

        const update = () => dateMenu._clockDisplay.set_text(formatClock());
        // Tied to the label, so the handler goes away if the shell destroys the
        // label first (on logout).
        dateMenu._clock.connectObject('notify::clock', update, dateMenu._clockDisplay);
        update();
        undo.push(() => {
            dateMenu._clock.disconnectObject(dateMenu._clockDisplay);
            dateMenu._clockDisplay.set_text(dateMenu._clock.clock);
        });

        if (config.workspaceButtons) {
            const {container: activities} = Main.panel.statusArea.activities;
            const workspaces = createWorkspaceButtons();
            activities.hide();
            Main.panel._leftBox.insert_child_at_index(workspaces, 0);
            undo.push(() => {
                workspaces.destroy();
                activities.show();
            });
        }

        if (config.windowBorders)
            undo.push(setupWindowBorders());

        const apps = createAppButtons();
        Main.panel._leftBox.insert_child_at_index(apps, 1);
        undo.push(() => apps.destroy());

        undo.push(
            addTooltip(dateMenu, () => 'Calendar and Notifications', dateMenu.menu),
            addTooltip(quickSettings, () => 'Quick Settings', quickSettings.menu));

        if (config.showDesktopButton) {
            const showDesktop = createShowDesktopButton();
            const shellIndicators = Main.sessionMode.panel.right.map(name => Main.panel.statusArea[name]?.container);
            const firstShellIndicator = Main.panel._rightBox.get_children().find(child => shellIndicators.includes(child));
            Main.panel._rightBox.insert_child_below(showDesktop, firstShellIndicator ?? null);
            undo.push(() => showDesktop.destroy());
        }

        if (config.stopwatch) {
            stopwatches.forEach((_state, i) => {
                const stopwatch = createStopwatch(i);
                // Right after the clock, and after the stopwatches before it.
                const position = Main.panel._centerBox.get_children().indexOf(dateMenu.container) + 1 + i;
                Main.panel.addToStatusArea(`gnomeplusplus-stopwatch-${i + 1}`, stopwatch, position, 'center');
                undo.push(() => stopwatch.destroy());
            });
        }

        // Hide the favourites dash in the overview. It stays "visible" because a
        // hidden dash never styles its icons and then errors when resizing them;
        // height 0 frees its space, and the clip and opacity hide what is left.
        Main.overview.dash.set({height: 0, opacity: 0, clip_to_allocation: true});
        undo.push(() => Main.overview.dash.set({height: -1, opacity: 255, clip_to_allocation: false}));

        if (config.blur) {
            // The overview already sits on a blurred wallpaper, so the top bar
            // doesn't blur it again.
            const panelBlur = blurEffect(Shell.BlurMode.BACKGROUND);
            Main.panel.add_effect(panelBlur);
            Main.overview.connectObject(
                'shown', () => (panelBlur.enabled = false),
                'hiding', () => (panelBlur.enabled = true),
                this);
            const overviewBackground = createOverviewBackground();
            Main.layoutManager.overviewGroup.insert_child_at_index(overviewBackground, 0);
            undo.push(() => {
                Main.overview.disconnectObject(this);
                Main.panel.remove_effect(panelBlur);
                overviewBackground.destroy();
            }, blurPopups());
        }

        undo.push(sortAppGrid(), showPinnedAppsInGrid(), preventAppFolders(), gradientBarLevels(), setupScreenGaps());
        if (config.fireworks)
            undo.push(setupFireworks(this.dir));
        if (config.edgeClick)
            undo.push(setupEdgeClicks(), setupEdgeTooltips());
    }

    disable() {
        // Settings are persistent preferences; only the panel changes need undoing.
        this._undo.reverse().forEach(undo => undo());
        this._undo = null;
    }
}
