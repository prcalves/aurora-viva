// Entrega à janela de ajustes um quadro reduzido do que está sendo desenhado no papel de
// parede. Só há trabalho enquanto a janela pede quadros.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import {CAMINHO, INTERFACE} from './previaAcordo.js';

const VALIDADE = 1.5; // s sem pedidos até a animação voltar a parar sozinha

export class Previa {
    // textura(): o quadro reduzido, ou null se ainda não há. aoComecar(): primeiro pedido.
    constructor(textura, aoComecar) {
        this._textura = textura;
        this._aoComecar = aoComecar;
        this._ultimoPedido = -Infinity;
        this._objeto = Gio.DBusExportedObject.wrapJSObject(INTERFACE, this);
        this._objeto.export(Gio.DBus.session, CAMINHO);
    }

    get ativa() {
        return GLib.get_monotonic_time() / 1e6 - this._ultimoPedido < VALIDADE;
    }

    QuadroAsync(_parametros, pedido) {
        const comecou = !this.ativa;
        this._ultimoPedido = GLib.get_monotonic_time() / 1e6;
        try {
            if (comecou)
                this._aoComecar();
            const textura = this._textura();
            const fluxo = Gio.MemoryOutputStream.new_resizable();
            Shell.Screenshot.composite_to_stream(textura, 0, 0, -1, -1, 1, null, 0, 0, 1, fluxo,
                (_o, res) => {
                    try {
                        Shell.Screenshot.composite_to_stream_finish(res);
                        fluxo.close(null);
                        const png = GLib.Variant.new_from_bytes(
                            new GLib.VariantType('ay'), fluxo.steal_as_bytes(), true);
                        pedido.return_value(GLib.Variant.new_tuple([png]));
                    } catch (e) {
                        this._recusar(pedido, e);
                    }
                });
        } catch (e) {
            this._recusar(pedido, e);
        }
    }

    _recusar(pedido, e) {
        pedido.return_dbus_error('org.gnome.Shell.Extensions.AuroraViva.Erro', e.message);
    }

    destruir() {
        this._objeto.unexport();
        this._objeto = this._textura = this._aoComecar = null;
    }
}
