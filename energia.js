// Decide quando a animação deve economizar: na bateria, com pouca carga, em jogos
// e em tela cheia. Só lê o estado do sistema; nunca inicia nenhum serviço.
import Gio from 'gi://Gio';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const UPOWER = 'org.freedesktop.UPower';
const JOGOS = 'com.feralinteractive.GameMode';

function observar(barramento, nome, caminho, interface_, cancelavel) {
    const {DO_NOT_AUTO_START} = Gio.DBusProxyFlags;
    const proxy = new Gio.DBusProxy({
        g_bus_type: barramento, g_name: nome, g_object_path: caminho,
        g_interface_name: interface_, g_flags: DO_NOT_AUTO_START,
    });
    proxy.init_async(0, cancelavel, (p, res) => {
        try {
            p.init_finish(res);
        } catch { /* sem o serviço: vale o estado normal */ }
    });
    return proxy;
}

const ler = (proxy, nome) => proxy.get_cached_property(nome)?.deepUnpack();

export class Energia {
    constructor(ajustes, cancelavel) {
        this._ajustes = ajustes;
        const {SYSTEM, SESSION} = Gio.BusType;
        this._fonte = observar(SYSTEM, UPOWER, '/org/freedesktop/UPower', UPOWER, cancelavel);
        this._carga = observar(SYSTEM, UPOWER, '/org/freedesktop/UPower/devices/DisplayDevice',
            `${UPOWER}.Device`, cancelavel);
        this._gameMode = observar(SESSION, JOGOS, '/com/feralinteractive/GameMode', JOGOS, cancelavel);
    }

    _naBateria() {
        if (!ler(this._fonte, 'OnBattery'))
            return 'normal';
        const carga = ler(this._carga, 'IsPresent') ? ler(this._carga, 'Percentage') : undefined;
        return carga <= this._ajustes.get_int('bateria-limite')
            ? 'pausar' : this._ajustes.get_string('bateria');
    }

    _ehJogo(janela) {
        if (janela.minimized || !janela.showing_on_its_workspace() ||
            janela.get_window_type() === Meta.WindowType.DESKTOP)
            return false;
        if (/^steam_app_\d+$/.test(janela.get_wm_class() ?? ''))
            return true;
        const app = Shell.WindowTracker.get_default().get_window_app(janela);
        return app?.get_app_info()?.get_categories()?.split(';').includes('Game') ?? false;
    }

    _jogando() {
        return ler(this._gameMode, 'ClientCount') > 0 ||
            Main.layoutManager.monitors.some(m => m.inFullscreen) ||
            global.get_window_actors().some(a => a.meta_window && this._ehJogo(a.meta_window));
    }

    // 'normal', 'reduzir' ou 'pausar': vale o mais econômico
    get modo() {
        const jogos = this._ajustes.get_string('jogos');
        const modos = [this._naBateria()];
        if (jogos !== 'normal' && !modos.includes('pausar') && this._jogando())
            modos.push(jogos);
        return ['pausar', 'reduzir'].find(m => modos.includes(m)) ?? 'normal';
    }
}
