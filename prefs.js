import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {listarImagens, pastaDasImagens} from './imagens.js';
import {juntarPrevia} from './prefsPrevia.js';

// Fica como está ao restaurar: a escolha das imagens não é aparência.
const NAO_RESTAURAR = ['pasta', 'imagem'];

// Volta as chaves ao padrão e oferece desfazer.
function voltarAoPadrao(janela, ajustes, chaves, title) {
    const antes = chaves.map(c => [c, ajustes.get_user_value(c)]).filter(([, valor]) => valor);
    chaves.forEach(c => ajustes.reset(c));
    const toast = new Adw.Toast({title, button_label: 'Desfazer', timeout: 10,
        priority: Adw.ToastPriority.HIGH});
    toast.connect('button-clicked', () => antes.forEach(([c, valor]) => ajustes.set_value(c, valor)));
    janela.add_toast(toast);
}

export default class AuroraVivaPrefs extends ExtensionPreferences {
    fillPreferencesWindow(janela) {
        const s = this.getSettings();
        janela._ajustes = s;
        janela.set_default_size(720, 860);
        const pagina = new Adw.PreferencesPage();
        janela.add(pagina);
        const sobre = new Adw.PreferencesGroup();
        const cartao = new Adw.ActionRow({title: this.metadata.name,
            subtitle: `Versão ${this.metadata['version-name']}`});
        cartao.add_prefix(new Gtk.Image({pixel_size: 48, margin_top: 8, margin_bottom: 8,
            file: `${this.path}/icones/aurora-viva.svg`}));
        sobre.add(cartao);
        pagina.add(sobre);
        const grupo = (title, description = null) => {
            const g = new Adw.PreferencesGroup({title, description});
            pagina.add(g);
            return g;
        };
        // Botão no título de um grupo que devolve só os ajustes dele ao padrão.
        const padrao = (g, ...chaves) => {
            const botao = new Gtk.Button({icon_name: 'edit-undo-symbolic', valign: Gtk.Align.CENTER,
                tooltip_text: 'Voltar este grupo ao padrão', css_classes: ['flat']});
            botao.connect('clicked', () => voltarAoPadrao(janela, s, chaves, `${g.title}: padrão restaurado`));
            g.header_suffix = botao;
        };
        const lista = (g, chave, title, opcoes) => {
            const ids = Object.keys(opcoes);
            const linha = new Adw.ComboRow({title, model: Gtk.StringList.new(Object.values(opcoes))});
            linha.selected = ids.indexOf(s.get_string(chave));
            linha.connect('notify::selected', () => {
                if (ids[linha.selected] !== s.get_string(chave))
                    s.set_string(chave, ids[linha.selected]);
            });
            s.connect(`changed::${chave}`, () => (linha.selected = ids.indexOf(s.get_string(chave))));
            g.add(linha);
        };
        const numero = (g, chave, title, lower, upper, passo, digits = 0) => {
            const linha = new Adw.SpinRow({title, digits,
                adjustment: new Gtk.Adjustment({lower, upper, step_increment: passo})});
            s.bind(chave, linha, 'value', Gio.SettingsBindFlags.DEFAULT);
            g.add(linha);
        };
        const chave = (g, nome, title) => {
            const linha = new Adw.SwitchRow({title});
            s.bind(nome, linha, 'active', Gio.SettingsBindFlags.DEFAULT);
            g.add(linha);
        };

        const fundo = grupo('Fundo');
        lista(fundo, 'fundo', 'Fundo', {'fotos': 'Meus papéis de parede',
            'paisagem': 'Montanhas e lago', 'ambos': 'Alternar os dois'});
        const pasta = new Adw.ActionRow({title: 'Pasta das imagens', subtitle: pastaDasImagens(s)});
        const botao = new Gtk.Button({label: 'Escolher…', valign: Gtk.Align.CENTER});
        pasta.add_suffix(botao);
        fundo.add(pasta);
        const imagem = new Adw.ComboRow({title: 'Imagem'});
        fundo.add(imagem);
        let nomes = [], montando = false;
        const montar = () => {
            montando = true;
            nomes = ['', ...listarImagens(pastaDasImagens(s)).map(c => GLib.path_get_basename(c))];
            imagem.model = Gtk.StringList.new(['Alternar todas',
                ...nomes.slice(1).map(n => n.replace(/\.[^.]+$/, '').replaceAll('_', ' '))]);
            imagem.selected = Math.max(0, nomes.indexOf(s.get_string('imagem')));
            montando = false;
        };
        montar();
        imagem.connect('notify::selected', () => {
            if (!montando)
                s.set_string('imagem', nomes[imagem.selected] ?? '');
        });
        botao.connect('clicked', () => {
            const dialogo = new Gtk.FileDialog({title: 'Pasta das imagens',
                initial_folder: Gio.File.new_for_path(pastaDasImagens(s))});
            dialogo.select_folder(janela, null, (_d, res) => {
                try {
                    s.set_string('pasta', dialogo.select_folder_finish(res).get_path());
                    s.set_string('imagem', '');
                    pasta.subtitle = pastaDasImagens(s);
                    montar();
                } catch (_e) { /* cancelado */ }
            });
        });
        numero(fundo, 'minutos-foto', 'Minutos em cada fundo', 1, 120, 1);


        const fotos = grupo('Efeitos nos meus papéis de parede');
        chave(fotos, 'foto-chamas', 'Chamas correndo nas linhas');
        numero(fotos, 'foto-chamas-forca', 'Força das chamas', 0.2, 3, 0.1, 1);
        numero(fotos, 'foto-chamas-velocidade', 'Velocidade das chamas', 0.2, 4, 0.1, 1);
        chave(fotos, 'foto-ondas', 'Linhas ondulando de leve');
        chave(fotos, 'foto-aurora', 'Aurora ao fundo');
        chave(fotos, 'foto-estrelas', 'Estrelas');
        chave(fotos, 'foto-meteoros', 'Estrelas cadentes');
        chave(fotos, 'foto-brasas', 'Brasas');
        chave(fotos, 'foto-neve', 'Neve');

        padrao(fotos, ...s.settings_schema.list_keys().filter(c => c.startsWith('foto-')));

        const aurora = grupo('Aurora');
        lista(aurora, 'cores', 'Cores da aurora', {'classica': 'Verde e violeta',
            'violeta': 'Azul e rosa', 'gelo': 'Gelo', 'rubra': 'Vermelha',
            'brasa': 'Brasa (laranja e rosa)'});
        numero(aurora, 'intensidade', 'Intensidade da aurora', 0.2, 2, 0.1, 1);
        numero(aurora, 'velocidade', 'Velocidade', 0.2, 3, 0.1, 1);
        padrao(aurora, 'cores', 'intensidade', 'velocidade');

        const cena = grupo('Montanhas e lago', 'Só valem quando o fundo é a paisagem.');
        lista(cena, 'cena', 'Cena', {'alternar': 'Alternar todas', 'aurora': 'Aurora boreal',
            'via-lactea': 'Via Láctea', 'nevasca': 'Neve com aurora', 'amanhecer': 'Amanhecer',
            'tempestade': 'Tempestade'});
        numero(cena, 'minutos', 'Minutos em cada cena', 1, 120, 1);

        numero(cena, 'nevoa', 'Névoa sobre o lago', 0, 2, 0.1, 1);
        chave(cena, 'meteoros', 'Estrelas cadentes');
        chave(cena, 'relampagos', 'Relâmpagos na tempestade');
        padrao(cena, 'cena', 'minutos', 'nevoa', 'meteoros', 'relampagos');

        const consumo = grupo('Desempenho e energia',
            'A animação para sozinha quando as janelas cobrem o papel de parede. ' +
            'Reduzir usa até 12 quadros por segundo e resolução leve; pausar deixa a imagem parada.');
        numero(consumo, 'quadros', 'Quadros por segundo', 10, 60, 1);
        lista(consumo, 'qualidade', 'Resolução', {'alta': 'Alta (1920 × 1080)', 'leve': 'Leve (1280 × 720)'});
        lista(consumo, 'bateria', 'Na bateria', {'normal': 'Igual à tomada',
            'reduzir': 'Reduzir', 'pausar': 'Pausar'});
        numero(consumo, 'bateria-limite', 'Pausar com esta carga ou menos (%)', 0, 100, 5);
        lista(consumo, 'jogos', 'Em jogos e em tela cheia', {'normal': 'Não mudar',
            'reduzir': 'Reduzir', 'pausar': 'Pausar'});
        padrao(consumo, 'quadros', 'qualidade', 'bateria', 'bateria-limite', 'jogos');

        const tudo = new Adw.PreferencesGroup();
        const restaurar = new Adw.ButtonRow({title: 'Restaurar o padrão de tudo…',
            start_icon_name: 'edit-undo-symbolic', css_classes: ['destructive-action']});
        restaurar.connect('activated', () => this._restaurarTudo(janela, s));
        tudo.add(restaurar);
        pagina.add(tudo);

        juntarPrevia(janela);
    }

    _restaurarTudo(janela, s) {
        const d = new Adw.AlertDialog({
            heading: 'Restaurar o padrão de tudo?',
            body: 'Os efeitos, a aurora, a paisagem e a economia de energia voltam ao original. ' +
                'A pasta das imagens e a imagem escolhida ficam como estão.',
            close_response: 'nao', default_response: 'nao',
        });
        d.add_response('nao', 'Cancelar');
        d.add_response('sim', 'Restaurar');
        d.set_response_appearance('sim', Adw.ResponseAppearance.DESTRUCTIVE);
        d.connect('response', (_d, r) => {
            if (r === 'sim') {
                voltarAoPadrao(janela, s, s.settings_schema.list_keys()
                    .filter(c => !NAO_RESTAURAR.includes(c)), 'Padrão restaurado');
            }
        });
        d.present(janela);
    }
}
