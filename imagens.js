import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

// Imagem que marca as pessoas em claro, feita pelo usuário: mesmo nome, em PNG, na
// subpasta .mascaras da pasta das imagens.
export function recorteDe(caminho) {
    const nome = `${GLib.path_get_basename(caminho).replace(/\.[^.]+$/, '')}.png`;
    const arquivo = Gio.File.new_for_path(GLib.path_get_dirname(caminho))
        .resolve_relative_path(`.mascaras/${nome}`);
    return arquivo.query_exists(null) ? arquivo : null;
}

// A pasta escolhida nos ajustes ou, sem escolha, a de imagens do usuário.
export const pastaDasImagens = ajustes => ajustes.get_string('pasta') ||
    (GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_PICTURES) ?? GLib.get_home_dir());

// Imagens de uma pasta, em ordem alfabética. Somente leitura.
export function listarImagens(pasta) {
    const lista = [];
    try {
        const dir = Gio.File.new_for_path(pasta);
        for (const info of dir.enumerate_children('standard::name,standard::type', 0, null)) {
            if (info.get_file_type() !== Gio.FileType.DIRECTORY &&
                /\.(png|jpe?g|webp)$/i.test(info.get_name()))
                lista.push(dir.get_child(info.get_name()).get_path());
        }
    } catch (_e) { /* pasta ausente: sem imagens */ }
    return lista.sort((a, b) => a.localeCompare(b));
}
