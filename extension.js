// Aurora viva: papel de parede animado. Não altera o papel de parede configurado:
// a animação é desenhada por cima dele e some quando a extensão é desligada.
import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Mtk from 'gi://Mtk';

import {EventEmitter} from 'resource:///org/gnome/shell/misc/signals.js';
import * as Background from 'resource:///org/gnome/shell/ui/background.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension, InjectionManager} from 'resource:///org/gnome/shell/extensions/extension.js';

import {Mistura, SEQUENCIA, coresDaCena} from './cenas.js';
import {Energia} from './energia.js';
import {listarImagens, pastaDasImagens} from './imagens.js';
import {Motor} from './motor.js';
import {Previa} from './previa.js';

// Efeitos das imagens do usuário, cada um com seu interruptor nos ajustes
const EFEITOS = ['aurora', 'chamas', 'estrelas', 'brasas', 'neve', 'ondas', 'meteoros'];
const INTERVALO_VERIFICACAO = 400; // ms
const QUADROS_REDUZIDOS = 12;
const QUADROS_PARA_FIRMAR = 8; // o céu soma quadros: um só sai granulado
const sorteio = (a, b) => a + Math.random() * (b - a);

// Uma vista da textura, filha do fundo do GNOME. Preenche cortando as sobras e
// repete os cantos arredondados que o GNOME aplica na visão geral.
const Vista = GObject.registerClass(
class AuroraVivaVista extends Clutter.Actor {
    _init(fundo, pipeline) {
        super._init({reactive: false});
        this._conteudo = fundo.content;
        this._pipeline = pipeline.copy();
        this._uTam = this._pipeline.get_uniform_location('av_tam');
        this._uCaixa = this._pipeline.get_uniform_location('av_caixa');
        this._uRaio = this._pipeline.get_uniform_location('av_raio');
        this._corte = null;
        this.add_constraint(new Clutter.BindConstraint({
            source: fundo, coordinate: Clutter.BindCoordinate.SIZE,
        }));
        const original = this._conteudo.set_rounded_clip_bounds;
        this._conteudo.set_rounded_clip_bounds = r => {
            this._corte = r ? [r.origin.x, r.origin.y, r.size.width, r.size.height] : null;
            original.call(this._conteudo, r);
            this.queue_redraw();
        };
        this._conteudo.connectObject('notify::rounded-clip-radius',
            () => this.queue_redraw(), this);
        this.connect('destroy', () => {
            delete this._conteudo.set_rounded_clip_bounds;
            this._conteudo.disconnectObject(this);
        });
        fundo.add_child(this);
    }

    trocarTextura(textura) {
        this._pipeline.set_layer_texture(0, textura);
        this.queue_redraw();
    }

    vfunc_paint_node(raiz, _contexto) {
        const [w, h] = this.allocation.get_size();
        if (w <= 0 || h <= 0)
            return;
        const raio = this._conteudo.rounded_clip_radius;
        // o recorte do GNOME vem em medidas do monitor, não do tamanho reduzido na tela
        const m = Main.layoutManager.monitors[this._conteudo.monitor] ?? {width: w, height: h};
        this._pipeline.set_uniform_float(this._uTam, 2, 1, [m.width, m.height]);
        this._pipeline.set_uniform_float(this._uCaixa, 4, 1,
            this._corte ?? [0, 0, m.width, m.height]);
        this._pipeline.set_uniform_float(this._uRaio, 1, 1, [raio]);
        const a = this.get_paint_opacity();
        this._pipeline.set_color(new Cogl.Color({red: a, green: a, blue: a, alpha: a}));
        const no = new Clutter.PipelineNode(this._pipeline);
        no.add_rectangle(new Clutter.ActorBox({x1: 0, y1: 0, x2: w, y2: h}));
        raiz.add_child(no);
    }
});

export default class AuroraViva extends Extension {
    enable() {
        this._ajustes = this.getSettings();
        this._vistas = new Set();
        // Outras extensões, como a das barras, acompanham o fundo por aqui.
        this.avisos = new EventEmitter();
        this.fundoAtual = null;
        this._cancelavel = new Gio.Cancellable();
        this._motor = new Motor(this.dir);
        this._iniciar(this._motor, this._cancelavel).catch(e => {
            if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                console.error(`Aurora viva: ${e.message}\n${e.stack}`);
        });
    }

    async _iniciar(motor, cancelavel) {
        await motor.carregar(cancelavel);
        if (cancelavel.is_cancelled())
            return;
        this._qualidade = this._ajustes.get_string('qualidade');
        motor.preparar(this._qualidade);
        this._criarPipeline();

        this._fundos = [{foto: null, peso: 1}];
        this._indiceFundo = 0;
        this._noFundo = 0;
        await this._trocarFundo(true);
        if (cancelavel.is_cancelled())
            return;

        this._tempo = sorteio(100, 3000);
        this._indice = 0;
        this._naCena = 0;
        this._meteoro = [0, 0, 0, 0];
        this._proximoMeteoro = sorteio(5, 15);
        this._raio = [0, 0.4, 0.3];
        this._proximoRaio = 4;
        this._faseChama = sorteio(0, 500);
        this._efeitos = EFEITOS.map(n => this._alvoEfeito(n));
        this._mistura = new Mistura(this._cenaAtual(), this._ajustes.get_string('cores'));

        this._anunciarFundo();

        this._ajustes.connectObject('changed', (_a, chave) => this._aoMudar(chave), this);

        this._energia = new Energia(this._ajustes, cancelavel);

        this._previa = new Previa(() => this._motor.miniatura(), () => this._verificar());

        this._desenhar(0);

        const ext = this;
        this._injecoes = new InjectionManager();
        this._injecoes.overrideMethod(Background.BackgroundManager.prototype,
            '_createBackgroundActor', original => function () {
                const ator = original.call(this);
                ext._anexar(ator);
                return ator;
            });
        this._procurar(global.stage);

        this._ultimo = GLib.get_monotonic_time();
        this._verificacao = GLib.timeout_add(GLib.PRIORITY_DEFAULT, INTERVALO_VERIFICACAO, () => {
            this._verificar();
            return GLib.SOURCE_CONTINUE;
        });
        this._verificar();
    }

    _criarPipeline() {
        const ctx = global.stage.context.get_backend().get_cogl_context();
        this._pipeline = Cogl.Pipeline.new(ctx);
        this._pipeline.set_layer_texture(0, this._motor.textura);
        this._pipeline.set_layer_filters(0, Cogl.PipelineFilter.LINEAR, Cogl.PipelineFilter.LINEAR);
        const trecho = Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, `
            uniform vec2 av_tam;
            uniform vec4 av_caixa;
            uniform float av_raio;`, null);
        trecho.set_replace(`
            vec2 av_uv = cogl_tex_coord_in[0].xy;
            float av_prop = (av_tam.x / av_tam.y) / 1.7777778;
            vec2 av_e = av_prop > 1.0 ? vec2(1.0, 1.0 / av_prop) : vec2(av_prop, 1.0);
            vec4 av_c = vec4(texture2D(cogl_sampler0, (av_uv - 0.5) * av_e + 0.5).rgb, 1.0);
            if (av_raio > 0.0) {
                vec2 av_m = av_caixa.zw * 0.5;
                vec2 av_p = abs(av_uv * av_tam - av_caixa.xy - av_m) - av_m + av_raio;
                float av_d = length(max(av_p, 0.0)) + min(max(av_p.x, av_p.y), 0.0) - av_raio;
                av_c *= clamp(0.5 - av_d, 0.0, 1.0);
            }
            cogl_color_out = av_c * cogl_color_in.a;`);
        this._pipeline.add_snippet(trecho);
    }

    _procurar(ator) {
        if (ator instanceof Meta.BackgroundActor)
            this._anexar(ator);
        else
            ator.get_children().forEach(f => this._procurar(f));
    }

    _anexar(fundo) {
        const vista = new Vista(fundo, this._pipeline);
        this._vistas.add(vista);
        vista.connect('destroy', () => this._vistas.delete(vista));
    }

    _cenaAtual() {
        // as cenas pertencem à paisagem; as imagens do usuário têm efeitos próprios
        if (this._fundos.at(-1).foto)
            return 'fotos';
        const escolha = this._ajustes.get_string('cena');
        return escolha === 'alternar' ? SEQUENCIA[this._indice] : escolha;
    }

    // Fundos em rodízio: null é a paisagem, texto é o caminho de uma imagem.
    _listaFundos() {
        const modo = this._ajustes.get_string('fundo');
        if (modo === 'paisagem')
            return [null];
        const escolhida = this._ajustes.get_string('imagem');
        const todas = listarImagens(pastaDasImagens(this._ajustes));
        const uma = todas.filter(c => GLib.path_get_basename(c) === escolhida);
        const fotos = uma.length ? uma : todas;
        return modo === 'ambos' || !fotos.length ? [null, ...fotos] : fotos;
    }

    async _trocarFundo(imediato = false) {
        const pedido = this._pedido = {};
        const cancelavel = this._cancelavel;
        const motor = this._motor;
        const lista = this._listaFundos();
        const atual = this._fundos.at(-1).foto;
        const caminho = lista[this._indiceFundo % lista.length];
        this._noFundo = 0;
        if ((atual?.caminho ?? null) === caminho)
            return;
        let foto = null;
        if (caminho) {
            try {
                foto = await motor.carregarFoto(caminho, cancelavel);
            } catch (e) {
                if (!cancelavel.is_cancelled())
                    console.warn(`Aurora viva: não abriu ${caminho}: ${e.message}`);
                return;
            }
        }
        if (cancelavel.is_cancelled() || pedido !== this._pedido)
            return;
        // uma troca no meio de outra: a anterior termina na hora
        this._fundos.slice(0, -1).forEach(f => motor.esquecer(f.foto));
        const antigo = this._fundos.at(-1);
        antigo.peso = 1;
        if (imediato) {
            motor.esquecer(antigo.foto);
            this._fundos = [{foto, peso: 1}];
        } else {
            this._fundos = [antigo, {foto, peso: 0}];
            this._mirar(4);
            if (!this._quadros)
                this._firmar();
        }
    }

    _avancarFundo(dt) {
        const novo = this._fundos.at(-1);
        if (this._fundos.length > 1) {
            novo.peso = Math.min(1, novo.peso + dt / 3);
            if (novo.peso >= 1)
                this._fundos.splice(0, 1).forEach(f => this._motor.esquecer(f.foto));
            return;
        }
        this._noFundo += dt;
        if (this._noFundo > this._ajustes.get_int('minutos-foto') * 60) {
            this._indiceFundo++;
            this._trocarFundo().catch(console.error);
        }
    }

    _aoMudar(chave) {
        if (chave === 'cena' || chave === 'cores') {
            this._naCena = 0;
            this._mirar(3);
        } else if (['fundo', 'pasta', 'imagem'].includes(chave)) {
            this._indiceFundo = 0;
            this._trocarFundo().catch(console.error);
        } else if (['quadros', 'qualidade', 'bateria', 'bateria-limite', 'jogos'].includes(chave)) {
            this._verificar();
        }
        // parada, a imagem também precisa mostrar o ajuste novo
        if (!this._quadros && !this._atualizacao) {
            this._atualizacao = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => {
                this._atualizacao = 0;
                if (!this._quadros)
                    this._firmar();
                return GLib.SOURCE_REMOVE;
            });
        }
    }

    _usarQualidade(qualidade) {
        if (qualidade === this._qualidade)
            return;
        this._qualidade = qualidade;
        this._motor.preparar(qualidade);
        for (let i = 0; i < QUADROS_PARA_FIRMAR; i++)
            this._desenhar(0);
        this._pipeline.set_layer_texture(0, this._motor.textura);
        this._vistas.forEach(v => v.trocarTextura(this._motor.textura));
    }

    // Conclui o que estava no meio (troca de imagem, efeitos, estrela cadente) e deixa
    // uma imagem limpa na tela enquanto a animação está parada.
    _firmar() {
        this._fundos.splice(0, this._fundos.length - 1).forEach(f => this._motor.esquecer(f.foto));
        this._fundos[0].peso = 1;
        this._mistura.avancar(1e6, 1);
        this._efeitos = EFEITOS.map(n => this._alvoEfeito(n));
        this._meteoro[2] = 0;
        this._raio[0] = 0;
        for (let i = 0; i < QUADROS_PARA_FIRMAR; i++)
            this._desenhar(0);
    }

    _alvoEfeito(nome) {
        const a = this._ajustes;
        if (!a.get_boolean(`foto-${nome}`))
            return 0;
        return nome === 'chamas' ? a.get_double('foto-chamas-forca') : 1;
    }

    _mirar(duracao) {
        this._duracao = duracao;
        this._mistura.mirar(this._cenaAtual(), this._ajustes.get_string('cores'));
        this._anunciarFundo();
    }

    // Uma imagem do usuário (caminho e recorte das pessoas) ou as cores da paisagem.
    _anunciarFundo() {
        const {foto} = this._fundos.at(-1);
        this.fundoAtual = foto
            ? {caminho: foto.caminho, recorte: foto.arquivoRecorte}
            : {cores: coresDaCena(this._cenaAtual(), this._ajustes.get_string('cores'))};
        this.avisos.emit('fundo-mudou');
    }

    // Só há animação quando existe um pedaço do papel de parede à mostra.
    _visivel() {
        if (global.backend.get_monitor_manager().power_save_mode > 0)
            return false;
        if (Main.overview.visible)
            return true;
        const janelas = global.get_window_actors()
            .filter(a => a.visible && a.opacity === 255)
            .map(a => a.meta_window)
            .filter(j => j && !j.minimized && !j.skip_taskbar &&
                j.get_window_type() !== Meta.WindowType.DESKTOP);
        return Main.layoutManager.monitors.some((_m, i) => {
            const area = Mtk.Region.create_rectangle(Main.layoutManager.getWorkAreaForMonitor(i));
            janelas.forEach(j => area.subtract_rectangle(j.get_frame_rect()));
            return !area.is_empty();
        });
    }

    _verificar() {
        const modo = this._energia.modo;
        let quadros = modo !== 'pausar' && (this._previa.ativa || this._visivel()) ? this._ajustes.get_int('quadros') : 0;
        if (modo === 'reduzir')
            quadros = Math.min(quadros, QUADROS_REDUZIDOS);
        if (quadros)
            this._usarQualidade(modo === 'reduzir' ? 'leve' : this._ajustes.get_string('qualidade'));
        if (quadros === this._quadros)
            return;
        this._quadros = quadros;
        this._pararRelogio();
        if (!quadros) {
            this._firmar();
            return;
        }
        this._ultimo = GLib.get_monotonic_time();
        this._relogio = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.round(1000 / quadros), () => {
            const agora = GLib.get_monotonic_time();
            const dt = Math.min(0.25, (agora - this._ultimo) / 1e6);
            this._ultimo = agora;
            this._desenhar(dt);
            return GLib.SOURCE_CONTINUE;
        });
    }

    _pararRelogio() {
        if (this._relogio)
            GLib.source_remove(this._relogio);
        this._relogio = 0;
    }

    _acasos(dt) {
        const m = this._meteoro;
        if (m[2] > 0) {
            m[2] += dt / 1.1;
            if (m[2] >= 1)
                m[2] = 0;
        } else if (this._mistura.meteoros > 0.5 &&
            this._ajustes.get_boolean(this._fundos.at(-1).foto ? 'foto-meteoros' : 'meteoros')) {
            this._proximoMeteoro -= dt * this._mistura.meteoros;
            if (this._proximoMeteoro <= 0) {
                const direita = Math.random() < 0.5;
                this._meteoro = [direita ? sorteio(0.05, 0.5) : sorteio(0.5, 0.95),
                    sorteio(0, 0.16), 0.01, direita ? sorteio(0.25, 0.7) : Math.PI - sorteio(0.25, 0.7)];
                this._proximoMeteoro = sorteio(18, 60);
            }
        }

        // Clarão suave: sobe rápido, apaga devagar e nunca se repete em menos de 6 s.
        const r = this._raio;
        r[0] = r[0] > 0.012 ? r[0] * Math.exp(-dt * 3.6) : 0;
        if (this._mistura.raios > 0.8 && this._ajustes.get_boolean('relampagos')) {
            this._proximoRaio -= dt;
            if (this._proximoRaio <= 0) {
                this._raio = [sorteio(0.4, 0.75), sorteio(0.15, 0.62), Math.random()];
                this._proximoRaio = sorteio(6, 16);
            }
        }
    }

    _desenhar(dt) {
        const a = this._ajustes;
        this._naCena += dt;
        if (a.get_string('cena') === 'alternar' && this._naCena > a.get_int('minutos') * 60) {
            this._naCena = 0;
            this._indice = (this._indice + 1) % SEQUENCIA.length;
            this._mirar(20);
        }
        this._tempo = (this._tempo + dt * a.get_double('velocidade')) % 36000;
        this._mistura.avancar(dt, this._duracao);
        this._avancarFundo(dt);
        this._acasos(dt);

        // liga e desliga aos poucos, sem corte seco
        const k = Math.min(1, dt * 2.5);
        this._efeitos = this._efeitos.map((v, i) => {
            const alvo = this._alvoEfeito(EFEITOS[i]);
            return Math.abs(alvo - v) < 0.004 ? alvo : v + (alvo - v) * k;
        });
        this._faseChama = (this._faseChama + dt * a.get_double('foto-chamas-velocidade')) % 36000;
        const [aurora, chamas, estrelas, brasas, neve, ondas, meteoros] = this._efeitos;

        const m = this._mistura;
        const luz = m.luz, ar = m.ar;
        luz[0] *= a.get_double('intensidade');
        ar[1] *= a.get_double('nevoa');
        if (this._fundos.every(f => f.foto) && !aurora)
            luz[0] = 0; // ninguém vê a aurora: poupa a placa de vídeo
        this._motor.desenhar({
            tempo: this._tempo, luz, ar, cores: m.cores, fundos: this._fundos,
            raio: [...this._raio, m.altura], meteoro: this._meteoro,
            efeitos: [aurora, chamas, estrelas, brasas],
            extras: [neve, ondas, this._faseChama, meteoros],
        });
        this._vistas.forEach(v => v.queue_redraw());
    }

    disable() {
        this._cancelavel?.cancel();
        this._cancelavel = null;
        this._previa?.destruir();
        this._previa = null;
        this._pararRelogio();
        if (this._verificacao)
            GLib.source_remove(this._verificacao);
        this._verificacao = 0;
        if (this._atualizacao)
            GLib.source_remove(this._atualizacao);
        this._atualizacao = 0;
        this._quadros = undefined;
        this._qualidade = null;
        this._injecoes?.clear();
        this._injecoes = null;
        [...this._vistas ?? []].forEach(v => v.destroy());
        this._vistas = null;
        this._ajustes?.disconnectObject(this);
        this._ajustes = null;
        this._pipeline = null;
        this._motor?.destruir();
        this._motor = null;
        this._mistura = null;
        this._fundos = null;
        this.fundoAtual = null;
        this.avisos = null;
        this._pedido = null;
        this._energia = null;
    }
}
