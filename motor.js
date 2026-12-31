// Desenha a cena na placa de vídeo em três passos e entrega uma única textura,
// compartilhada por todos os lugares onde o papel de parede aparece.
import Cogl from 'gi://Cogl';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {recorteDe} from './imagens.js';

Gio._promisify(GdkPixbuf.Pixbuf, 'new_from_stream_async', 'new_from_stream_finish');
Gio._promisify(GdkPixbuf.Pixbuf, 'new_from_stream_at_scale_async', 'new_from_stream_finish');
Gio._promisify(GdkPixbuf.Pixbuf, 'get_file_info_async', 'get_file_info_finish');
Gio._promisify(Gio.File.prototype, 'read_async');
Gio._promisify(Gio.File.prototype, 'load_contents_async');

const CABECALHO = `
#define AP_TEX(s, p) texture2D(s, p)
#define AP_ESC 4.0
`;
const QUALIDADES = {
    'alta': {cena: [1920, 1080], ceu: [640, 252]},
    'leve': {cena: [1280, 720], ceu: [480, 189]},
};
const {LINEAR, LINEAR_MIPMAP_LINEAR} = Cogl.PipelineFilter;
const {REPEAT, CLAMP_TO_EDGE} = Cogl.PipelineWrapMode;

class Passo {
    constructor(ctx, camadas, declaracoes, corpo) {
        this.pipeline = Cogl.Pipeline.new(ctx);
        let nomes = '';
        camadas.forEach(({nome, textura, repetir}, i) => {
            this.pipeline.set_layer_texture(i, textura);
            this.pipeline.set_layer_wrap_mode(i, repetir ? REPEAT : CLAMP_TO_EDGE);
            this.pipeline.set_layer_filters(i, repetir ? LINEAR_MIPMAP_LINEAR : LINEAR, LINEAR);
            nomes += `#define ${nome} cogl_sampler${i}\n`;
        });
        const trecho = Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT,
            CABECALHO + nomes + declaracoes, null);
        trecho.set_replace(corpo);
        this.pipeline.add_snippet(trecho);
        this.pipeline.set_blend(
            'RGBA = ADD(SRC_COLOR*(CONSTANT[A]), DST_COLOR*(1-CONSTANT[A]))');
        this.fundir(1);
        this._locais = new Map();
    }

    definir(nome, valor) {
        const v = Array.isArray(valor) ? valor : [valor];
        if (!this._locais.has(nome))
            this._locais.set(nome, this.pipeline.get_uniform_location(nome));
        const local = this._locais.get(nome);
        if (local >= 0)
            this.pipeline.set_uniform_float(local, v.length, 1, v);
    }

    // 1 substitui o que havia no alvo; menos que isso mistura com ele
    fundir(valor) {
        const b = Math.round(valor * 255);
        if (b === this._fusao)
            return;
        this._fusao = b;
        this.pipeline.set_blend_constant(new Cogl.Color({red: b, green: b, blue: b, alpha: b}));
    }

    desenhar(alvo) {
        alvo.draw_textured_rectangle(this.pipeline, -1, 1, 1, -1, 0, 0, 1, 1);
    }
}

export class Motor {
    constructor(pasta) {
        this._pasta = pasta;
        this._ctx = global.stage.context.get_backend().get_cogl_context();
        this._quadro = 0;
    }

    async carregar(cancelavel) {
        const texto = async nome => {
            const [bytes] = await this._pasta.resolve_relative_path(`glsl2/${nome}.glsl`)
                .load_contents_async(cancelavel);
            return new TextDecoder().decode(bytes);
        };
        const imagem = nome => this._imagem(
            this._pasta.resolve_relative_path(`texturas/${nome}.png`), cancelavel);
        [this._comum, this._ceuGlsl, this._mediaGlsl, this._efeitosGlsl, this._cenaGlsl, this._fotoGlsl,
            this._ruido, this._terra, this._ceuHd] = await Promise.all([
            texto('comum'), texto('ceu'), texto('media'), texto('efeitos'),
            texto('cena'), texto('foto'),
            imagem('ruido'), imagem('paisagem'), imagem('ceu')]);
    }

    async _imagem(arquivo, cancelavel, largura = 0, altura = 0) {
        const fluxo = await arquivo.read_async(GLib.PRIORITY_DEFAULT, cancelavel);
        const pix = largura
            ? await GdkPixbuf.Pixbuf.new_from_stream_at_scale_async(
                fluxo, largura, altura, false, cancelavel)
            : await GdkPixbuf.Pixbuf.new_from_stream_async(fluxo, cancelavel);
        fluxo.close(null);
        const formato = pix.get_has_alpha() ? Cogl.PixelFormat.RGBA_8888 : Cogl.PixelFormat.RGB_888;
        return Cogl.Texture2D.new_from_data(this._ctx, pix.get_width(), pix.get_height(),
            formato, pix.get_rowstride(), pix.get_pixels());
    }

    // Lê a imagem do usuário (nunca grava nela) já no tamanho da tela.
    async carregarFoto(caminho, cancelavel) {
        const [, w, h] = await GdkPixbuf.Pixbuf.get_file_info_async(caminho, cancelavel);
        if (!w || !h)
            throw new Error(`imagem não reconhecida: ${caminho}`);
        const escala = Math.min(1, Math.max(1920 / w, 1080 / h));
        const [lw, lh] = [Math.round(w * escala), Math.round(h * escala)];
        const recorte = recorteDe(caminho);
        const temRecorte = recorte !== null;
        const [imagem, mascara] = await Promise.all([
            this._imagem(Gio.File.new_for_path(caminho), cancelavel, lw, lh),
            temRecorte ? this._imagem(recorte, cancelavel) : null]);
        const prop = (w / h) / (16 / 9);
        return {caminho, imagem, mascara, arquivoRecorte: recorte?.get_path() ?? null,
            recorte: [Math.min(1, 1 / prop), Math.min(1, prop), temRecorte ? 1 : 0, 1]};
    }

    _camadasComuns() {
        return [
            {nome: 'ap_ruido', textura: this._ruido, repetir: true},
            {nome: 'ap_ceubx', textura: this._ceuBaixo.textura},
            {nome: 'ap_ceuhd', textura: this._ceuHd}];
    }

    // O fundo é a paisagem (sem foto) ou uma imagem do usuário.
    passoDe(foto) {
        const chave = foto ?? this;
        let passo = this._passos.get(chave);
        if (passo)
            return passo;
        const comum = this._comum + this._efeitosGlsl;
        if (foto) {
            passo = new Passo(this._ctx, [...this._camadasComuns(),
                {nome: 'ap_imagem', textura: foto.imagem},
                {nome: 'ap_mascara', textura: foto.mascara ?? this._ruido}],
            comum + this._fotoGlsl,
            'cogl_color_out = vec4(ap_cenaFoto(cogl_tex_coord_in[0].xy), 1.0);');
            passo.definir('ap_foto', foto.recorte);
        } else {
            passo = new Passo(this._ctx, [...this._camadasComuns(),
                {nome: 'ap_terra', textura: this._terra},
                {nome: 'ap_medio', textura: this._medio.textura}],
            comum + this._cenaGlsl,
            'cogl_color_out = vec4(ap_cena(cogl_tex_coord_in[0].xy), 1.0);');
        }
        passo.definir('ap_px', this._tamanho.cena);
        passo.definir('ap_bx', this._tamanho.ceu);
        this._passos.set(chave, passo);
        return passo;
    }

    // O quadro atual em tamanho pequeno, para a prévia dos ajustes.
    miniatura() {
        if (!this._mini) {
            this._mini = this._alvo(640, 360, false);
            // Quatro amostras por ponto, para as linhas finas não serrilharem.
            this._passoMini = new Passo(this._ctx, [{nome: 'ap_final', textura: this.textura}], '', `
                vec2 ap_p = cogl_tex_coord_in[0].xy;
                vec2 ap_d = vec2(0.25 / 640.0, 0.25 / 360.0);
                cogl_color_out = vec4((AP_TEX(ap_final, ap_p + ap_d).rgb + AP_TEX(ap_final, ap_p - ap_d).rgb +
                    AP_TEX(ap_final, ap_p + vec2(ap_d.x, -ap_d.y)).rgb +
                    AP_TEX(ap_final, ap_p + vec2(-ap_d.x, ap_d.y)).rgb) * 0.25, 1.0);`);
        }
        this._passoMini.desenhar(this._mini.quadro);
        this._mini.quadro.flush();
        return this._mini.textura;
    }

    esquecer(foto) {
        this._passos?.delete(foto);
    }

    _alvo(largura, altura, flutuante) {
        const textura = flutuante
            ? Cogl.Texture2D.new_with_format(this._ctx, largura, altura,
                Cogl.PixelFormat.RGBA_FP_16161616)
            : Cogl.Texture2D.new_with_size(this._ctx, largura, altura);
        if (flutuante)
            textura.set_premultiplied(false);
        const quadro = Cogl.Offscreen.new_with_texture(textura);
        quadro.allocate();
        // memória nova pode conter lixo (NaN), que a soma entre quadros nunca esqueceria
        quadro.clear4f(Cogl.BufferBit.COLOR, 0, 0, 0, 1);
        return {textura, quadro};
    }

    preparar(qualidade) {
        const q = QUALIDADES[qualidade];
        this._tamanho = q;
        this._ceuBaixo = this._alvo(...q.ceu, true);
        this._medio = this._alvo(24, 1, true);
        this._final = this._alvo(...q.cena, false);
        this._mini = this._passoMini = null;

        const ruido = {nome: 'ap_ruido', textura: this._ruido, repetir: true};
        const ceuBx = {nome: 'ap_ceubx', textura: this._ceuBaixo.textura};
        this._passoCeu = new Passo(this._ctx, [ruido], this._comum + this._ceuGlsl, `
            vec4 ap_r = ap_ceu(cogl_tex_coord_in[0].xy, gl_FragCoord.xy);
            cogl_color_out = vec4(sqrt(clamp(ap_r.rgb, 0.0, 64.0) / AP_ESC), clamp(ap_r.a, 0.0, 1.0));`);
        this._passoMedia = new Passo(this._ctx, [ceuBx], this._mediaGlsl,
            'cogl_color_out = ap_media(cogl_tex_coord_in[0].xy);');
        this._passos = new Map();
        this._quadro = 0;
    }

    get textura() {
        return this._final.textura;
    }

    // fundos: lista de {foto, peso}, do mais antigo para o mais novo
    desenhar(e) {
        const comuns = {ap_t: e.tempo, ap_luz: e.luz, ap_ar: e.ar, ap_raio: e.raio,
            ap_cor1: e.cores[0], ap_cor2: e.cores[1], ap_cor3: e.cores[2]};
        const clarao = e.raio[0] > 0.01 || this._claraoAntes;
        // o céu muda devagar: um quadro sim, outro não, somado aos anteriores
        if (clarao || this._quadro % 2 === 0 || this._quadro < 8) {
            for (const [n, v] of Object.entries(comuns))
                this._passoCeu.definir(n, v);
            this._passoCeu.definir('ap_q', this._quadro % 1024);
            this._passoCeu.fundir(this._quadro === 0 ? 1 : clarao ? 0.6 : 0.22);
            this._passoCeu.desenhar(this._ceuBaixo.quadro);
            this._passoMedia.desenhar(this._medio.quadro);
        }
        this._claraoAntes = e.raio[0] > 0.01;
        for (const {foto, peso} of e.fundos) {
            const passo = this.passoDe(foto);
            for (const [n, v] of Object.entries(comuns))
                passo.definir(n, v);
            passo.definir('ap_met', e.meteoro);
            passo.definir('ap_efeitos', e.efeitos);
            passo.definir('ap_extras', e.extras);
            passo.fundir(peso);
            passo.desenhar(this._final.quadro);
        }
        this._final.quadro.flush();
        this._quadro++;
    }

    destruir() {
        for (const k of Object.keys(this))
            this[k] = null;
    }
}
