// Cada cena é um conjunto de números; trocar de cena é interpolar entre eles.
// luz: aurora, lua, amanhecer, Via Láctea · ar: nuvens, névoa, neve, vento
export const CENAS = {
    'aurora': {luz: [1, 0.35, 0, 0.35], ar: [0.22, 0.45, 0, 1], altura: 1.5, meteoros: 1, raios: 0},
    'via-lactea': {luz: [0.12, 0, 0, 1], ar: [0, 0.35, 0, 0.7], altura: 1.5, meteoros: 2, raios: 0},
    'nevasca': {luz: [0.45, 0.6, 0, 0], ar: [0.55, 0.8, 1, 1.6], altura: 1.5, meteoros: 0, raios: 0},
    'amanhecer': {luz: [0, 0, 1, 0], ar: [0.42, 0.75, 0, 1], altura: 1.5, meteoros: 0, raios: 0},
    'tempestade': {luz: [0, 0.35, 0, 0], ar: [0.95, 0.6, 0, 2], altura: 1.5, meteoros: 0, raios: 1},
};

// Sobre as imagens do usuário: só a aurora no céu, sem nuvens, Via Láctea nem tempestade.
CENAS['fotos'] = {luz: [1, 0, 0, 0], ar: [0, 0, 0, 1], altura: 1.5, meteoros: 1, raios: 0};

export const SEQUENCIA = ['aurora', 'via-lactea', 'nevasca', 'amanhecer', 'tempestade'];

// base, meio e topo das cortinas
export const CORES = {
    'classica': [[0.10, 1, 0.36], [0.10, 0.62, 0.62], [0.52, 0.16, 0.72]],
    'violeta': [[0.30, 0.55, 1], [0.55, 0.28, 1], [0.95, 0.16, 0.62]],
    'gelo': [[0.12, 0.90, 0.85], [0.14, 0.50, 1], [0.22, 0.24, 0.85]],
    'brasa': [[1, 0.42, 0.08], [1, 0.16, 0.22], [0.62, 0.10, 0.70]],
    'rubra': [[0.42, 0.95, 0.22], [0.95, 0.36, 0.22], [0.85, 0.08, 0.20]],
};

// Cores que representam a paisagem para quem quiser combinar com ela, como as barras:
// base e dois destaques.
const REPRESENTANTES = {
    'via-lactea': ['#141a33', '#8f9be8', '#d9a6d6'],
    'amanhecer': ['#2c2a45', '#f2884b', '#e58aa0'],
    'tempestade': ['#1b2430', '#7fa3c9', '#a9bccf'],
};

export function coresDaCena(cena, cores) {
    const hex = c => `#${c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
    const [base, , topo] = CORES[cores];
    return REPRESENTANTES[cena] ?? ['#0d1a2b', hex(base), hex(topo)];
}

const achatar = c => [...c.luz, ...c.ar, c.altura, c.meteoros, c.raios];

export class Mistura {
    constructor(nome, cores) {
        this._valores = achatar(CENAS[nome]);
        this._cores = CORES[cores].flat();
        this.mirar(nome, cores);
    }

    mirar(nome, cores) {
        this._alvo = achatar(CENAS[nome]);
        this._alvoCores = CORES[cores].flat();
        this._deValores = [...this._valores];
        this._deCores = [...this._cores];
        this._progresso = 0;
    }

    avancar(dt, duracao = 14) {
        if (this._progresso >= 1)
            return;
        this._progresso = Math.min(1, this._progresso + dt / duracao);
        const p = this._progresso ** 2 * (3 - 2 * this._progresso);
        const m = (de, ate) => de.map((v, i) => v + (ate[i] - v) * p);
        this._valores = m(this._deValores, this._alvo);
        this._cores = m(this._deCores, this._alvoCores);
    }

    get luz() { return this._valores.slice(0, 4); }
    get ar() { return this._valores.slice(4, 8); }
    get altura() { return this._valores[8]; }
    get meteoros() { return this._valores[9]; }
    get raios() { return this._valores[10]; }
    get cores() { return [0, 3, 6].map(i => this._cores.slice(i, i + 3)); }
}
