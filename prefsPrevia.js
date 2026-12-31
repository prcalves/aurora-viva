// Prévia ao vivo no pé da janela de ajustes: quadros do próprio papel de parede animado,
// pedidos à extensão enquanto a janela está à vista.
import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {CAMINHO, NOME} from './previaAcordo.js';

const INTERVALO = 100; // ms entre um quadro e o próximo pedido
const ESPERA_ERRO = 1500;
const ALTURA = 210;

export function juntarPrevia(janela) {
    const quadro = new Gtk.Picture({content_fit: Gtk.ContentFit.COVER,
        alternative_text: 'Prévia do papel de parede', overflow: Gtk.Overflow.HIDDEN, css_classes: ['card']});
    const aviso = new Gtk.Label({wrap: true, justify: Gtk.Justification.CENTER, margin_start: 12,
        margin_end: 12, css_classes: ['dim-label'], label: 'Abrindo a prévia…'});
    const pilha = new Gtk.Stack({transition_type: Gtk.StackTransitionType.CROSSFADE});
    pilha.add_child(aviso);
    pilha.add_child(quadro);

    const caixa = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, margin_top: 12, margin_bottom: 12});
    // Sem os limites, a prévia tomaria o tamanho do quadro recebido.
    const largura = Math.round(ALTURA * 16 / 9);
    caixa.append(new Adw.Clamp({maximum_size: largura, tightening_threshold: largura,
        child: new Adw.Clamp({orientation: Gtk.Orientation.VERTICAL, maximum_size: ALTURA,
            tightening_threshold: ALTURA, height_request: ALTURA, child: pilha})}));
    const conteudo = janela.content;
    janela.content = null;
    conteudo.vexpand = true;
    const tudo = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL});
    tudo.append(conteudo);
    tudo.append(new Gtk.Separator());
    tudo.append(caixa);
    janela.content = tudo;

    const cancelavel = new Gio.Cancellable();
    let relogio = 0;
    const agendar = espera => {
        relogio = GLib.timeout_add(GLib.PRIORITY_DEFAULT, espera, () => {
            relogio = 0;
            pedir();
            return GLib.SOURCE_REMOVE;
        });
    };
    const pedir = () => Gio.DBus.session.call('org.gnome.Shell', CAMINHO, NOME, 'Quadro', null,
        new GLib.VariantType('(ay)'), Gio.DBusCallFlags.NO_AUTO_START, 3000, cancelavel,
        (barramento, res) => {
            let espera = INTERVALO;
            try {
                const png = barramento.call_finish(res).get_child_value(0).get_data_as_bytes();
                quadro.paintable = Gdk.Texture.new_from_bytes(png);
                pilha.visible_child = quadro;
            } catch {
                if (cancelavel.is_cancelled())
                    return;
                // Extensão desligada, ou ainda na versão anterior até a próxima sessão.
                aviso.label = 'A prévia aparece quando a Aurora viva está ligada. ' +
                    'Se ela acabou de ser atualizada, saia e entre de novo na sessão.';
                pilha.visible_child = aviso;
                espera = ESPERA_ERRO;
            }
            agendar(espera);
        });
    pedir();
    janela.connect('close-request', () => {
        cancelavel.cancel();
        if (relogio)
            GLib.source_remove(relogio);
        relogio = 0;
        return false;
    });
}
