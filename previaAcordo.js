// Endereço da prévia no barramento da sessão, comum à extensão e à janela de ajustes.
export const CAMINHO = '/org/gnome/Shell/Extensions/AuroraViva';
export const NOME = 'org.gnome.Shell.Extensions.AuroraViva';
export const INTERFACE = `
<node>
  <interface name="${NOME}">
    <method name="Quadro"><arg type="ay" direction="out" name="png"/></method>
  </interface>
</node>`;
