# Estado da verificação — FAP 2.0.0 (uso interno)

Este arquivo lista o que foi verificado de verdade e o que ainda é **hipótese** até rodar num Fedora real.
Não faz parte do material público.

## Verificado (automatizado, `npm test`)
- Manifesto: ids únicos, referências, ciclos, todas as receitas resolvem; só passos `sh` com texto fixo.
- Receitas: recusam metacaracteres, subcomandos fora da lista, caminhos fora dos prefixos permitidos, parâmetros fora da regex.
- Servidor: Host/Origin/token, `Content-Type`, corpo limitado, campos de comando ignorados, ids falsos recusados.
- Planejador: dependências, conflitos, Atomic, desfazer sem receita, parâmetros obrigatórios, EAC com dados inválidos vira bloqueio.
- Helper instalado em `/usr/libexec/fap-helper` (sandbox, como root): recusa id falso, ignora campos extras, executa e desfaz arquivos.
- i18n: pt-BR e en com as mesmas chaves, nenhuma chave faltando no manifesto, idioma novo é descoberto só com arquivos.
- Interface (Chromium, modo demo): todas as telas, escuro e claro, pt-BR e en, sem erros no console; fluxo Início → Plano → Executando.
- Instalador: instala/desinstala em `--destdir` e em `/`; sintaxe de `install.sh` e do `.sh` exportado (`bash -n`).

## NÃO verificado — testar num Fedora real
1. **Compilar o container** (`src/fap-container.c`) com `webkit2gtk4.1-devel`. Só foi checada a sintaxe com cabeçalhos falsos.
2. **polkit**: `pkexec /usr/libexec/fap-helper` com `auth_admin_keep` (uma senha por plano) e `PKEXEC_UID`.
3. **`dnf5`**: `dnf group install development-tools`, `dnf swap`, `dnf config-manager setopt/addrepo`, `dnf copr enable`, saída da prévia (`dnf remove --assumeno` como usuário comum). O parser foi testado com um texto escrito à mão, não capturado.
4. **Flatpak por usuário** dentro do helper (`runuser` + `DBUS_SESSION_BUS_ADDRESS`) e em plano só de Flatpaks (sem pkexec).
5. **Container WebKit**: seletor de arquivo (importar plano) e salvar em `~/Downloads` pelo servidor.
6. **EAC no Fedora**: lockdown e BPF LSM já ativos por padrão com Secure Boot? IOMMU padrão? `grubby --add-kernel --copy-default` cria a entrada "Fedora-EAC" em BLS? O `kernel-install` recria essa entrada a cada kernel novo (suspeita: não)? Nenhum jogo confirmado com o EAC v2.
7. **NVIDIA**: compilação do akmods, Secure Boot, aviso de reinício.
8. **ntsync**: receita do 1.6.2 adaptada (`ntsync-autoload` e `modprobe`); conferir o nome do pacote.
9. Fedora Atomic: o item "Flatpak e Flathub" ainda tenta `dnf install flatpak`.
10. Itens com `sh` que baixam da internet (fontes Microsoft, repositório da Opera).

11. **ZRAM com zstd** (item `zram-zstd`): conferir no Fedora real que o drop-in `/etc/systemd/zram-generator.conf.d/99-fap-zram.conf` é lido (o manual do zram-generator diz que sim), que após reiniciar `zramctl` mostra `zstd` e `[SWAP]`, e que `vm.swappiness` acima de 100 é aceito (kernel 5.8 ou mais novo). O guia afirma que o padrão do Fedora é `lz4-rle`; as fontes consultadas indicam algoritmo não definido (padrão do kernel) e tamanho `min(ram, 8192)`, então a interface não repete essa afirmação.

12. **Seleção persistente do avançado** e ordem "reinício por último": conferir que `selecao.json` sobrevive ao reinício.
13. **Flathub duplicado** (`flathub-corrigir`): `runuser` com `HOME` e `flatpak install --system` dos apps de usuário, depois remoção do remoto de usuário. Só testado com `bash -n` e inspeção do script.
14. **Remover repositórios Flatpak do Fedora**: comandos do FAP 1.6.2 adaptados (`--system`); detecção "remotos ausentes" via `flatpak remotes`.
15. **NVIDIA**: classificação pelo nome do `lspci` (tabela do 1.6.2 + Kepler/Fermi/GT 10xx corrigidos), pacote `akmod-nvidia-580xx` para Maxwell/Pascal/Volta e `akmod-nvidia-open` para RTX 50; reinício de segurança em 10 min e rollback. A detecção "módulo carregado" usa `/sys/module/nvidia`.
16. **Recriar entrada de recuperação**: `rm /boot/*-rescue-*` + `kernel-install add $(uname -r) /lib/modules/$(uname -r)/vmlinuz` (receita dos fóruns do Fedora; o FAP guarda a antiga e restaura se falhar). Não confirmado em documentação oficial do Fedora 45.

17. **Botão Parar 🔶:** causa do relato do amigo não reproduzida (o executor para entre itens em teste automatizado). Adicionados o arquivo-sinal em `/run/user/<uid>/fap-parar-<id>` e a confirmação `parando`. Testar com vários programas, apertando Parar no meio.
18. **Avisos de atualização 🔶:** a chave do KDE (`PlasmaDiscoverUpdates/Global/RequiredNotificationInterval`) foi confirmada em fonte da comunidade KDE; se vale sem sair da sessão/reiniciar e a chave `download-updates-notify` do GNOME Software vêm de memória/relatos e o script só a usa se `gsettings list-keys` a listar. **KDE:** a chave `RequiredNotificationInterval` (arquivo `~/.config/PlasmaDiscoverUpdates`) aparece no bug KDE 466693, mas esse bug ("Discover verifica todo dia apesar da frequência") está REABERTO e usuários de Fedora relatam que o intervalo continua sendo ignorado; o Discover também grava `LastNotificationTime` em `~/.local/state/discovernotifierstaterc`. Ou seja: o FAP faz o ajuste certo, mas o Discover pode não respeitar 🔶. Conferido em fonte: `update_interval` (minutos) do dnfdragora (man `dnfdragora.yaml`). **Não aplicado de propósito:** `FreqRefresh` do PackageKit (não achei essa chave na documentação nem no `PackageKit.conf` atual; a sugestão vem de uma IA), `allow-updates`/`download-updates` do GNOME (mudam mais que o aviso) e remover o dnfdragora-updater. O timer de usuário e a notificação (`dnf check-upgrade` + `notify-send`) só foram simulados com programas falsos.
20. **Verificação do Secure Boot sem senha:** `mokutil --test-key`, depois `mokutil --list-enrolled` como usuário (confirmado sem sudo numa máquina Fedora 45 de teste), depois "módulo de fora carregado com Secure Boot ligado", depois o botão **Verificar agora** (root, vale no boot). Da lista só conta a chave **desta máquina** (`CN=<nome-da-máquina>_<número>_<hash>`, `CN=<máquina> Secure Boot Module Signature key` ou `akmods local signing CA`); chaves de outras instalações não valem. 🔶 Se o nome da máquina mudou depois de criar a chave, aparece "não verificado".
20c. **NVIDIA (RTX 5060, relato) 🔶:** correção do `pkill` que encerrava o próprio script e da reinstalação do driver ao aplicar o VA-API (dependência já instalada não roda de novo). Repetir: instalar o driver → reiniciar → instalar o VA-API e conferir que o log não menciona "Trocando o driver".
20b. **Popup de chaves 🔶:** conferir num PC com várias MOKs que os nomes aparecem sem repetição e que a contagem bate com `mokutil --list-enrolled`.
20d. **Entrada Fedora-EAC 🔶:** a detecção tem três camadas (BLS legível; parâmetros no `/proc/cmdline`; marca do FAP em `~/.local/state/fap/entrada-eac.json`). A causa real no PC do teste (provável: `/boot/loader/entries` ilegível ao usuário) não foi confirmada; os testes cobrem as três camadas.
20e. **Fontes Microsoft 🔶:** o usuário relatou botão ainda habilitado após instalar; a causa real não foi confirmada (o método antigo extraía o rpm sem passar pelo %post). Agora usa o instalador oficial e detecta por fc-list ou arquivos; falta conferir num Fedora real.
20f. **Auditoria de detecção:** todos os itens com ação têm detecção, exceto cinco de propósito (repetíveis ou sem desfazer): firmwares Wi-Fi/Bluetooth, downloads do DNF (parâmetro configurável), limpeza do sistema, remover kernel e entrada de recuperação do GRUB. Relógio dual-boot ganhou detecção por `/etc/adjtime` 🔶.
20g. **"Este boot" do EAC 🔶:** lê `/proc/cmdline` e `/sys` do kernel em execução; testado com leituras simuladas.
20h. **Entrada Fedora-EAC feita à mão 🔶:** sem permissão de administrador o FAP não sabe; agora diz "Não deu para verificar" e verifica como administrador (`grubby --info=ALL`, com os arquivos BLS como reserva). Remover usa `grubby --remove-kernel=TITLE=Fedora-EAC`, tolerante se não existir. Não testado num Fedora real.
20i. **Desfazer em lote 🔶:** usa o mesmo desfazer de cada item (testado: passos idênticos, dependentes primeiro). Itens com estado "não deu para verificar" ficam fora do lote.
20j. **OpenShot AppImage 🔶:** versão mais recente pelo redirecionamento de `/releases/latest` (não pela API); sem hash publicado pelo projeto, confere tamanho (>20 MB) e tipo ELF. Se não achar a versão, usa a v4.3.0. Scripts testados com `bash -n`; falta rodar num Fedora real. O padrão do `pkill` que fecha o programa foi testado para não casar com o próprio script.
20k. **ASUS ROG/TUF 🔶 (agora na sessão Notebooks):** pacotes e repositório conferidos nos guias do opengamingcollective.github.io/asusctl e do asus-linux.org (os dois divergem sobre o `power-profiles-daemon` x `tuned`, então o FAP não mexe). Detecção pelo DMI (`sys_vendor`, `product_family`, `product_name`, `board_name`, `chassis_type`) testada com valores simulados; falta um notebook real. `asusd` sobe por regra do udev; o item pede reinício por precaução.

## Decisões tomadas sem consultar
- Flatpak por usuário (`--user`), a pedido.
- Versão única `2.0.0` em todas as etapas.
- ZRAM: drop-in próprio do FAP em vez de sobrescrever `/etc/systemd/zram-generator.conf`; perfil por RAM escolhido pelo servidor (nunca pelo navegador); entra só no plano Jogos (não em "Só deixar pronto", por ser otimização extra e não padrão do Fedora), além do Modo avançado e do Montar. Substituiu o antigo item "Uso inteligente de memória e cache", que foi removido (era o outro dono de `vm.swappiness`; também deixou de existir o `vm.vfs_cache_pressure=50` dele).
- Instalação em `/usr/lib/fap` (root), porque o helper roda como root e o código dele não pode ser editável pelo usuário.
- URL do instalador igual à do FAP 1 (`vitaotub/Fedora-Advantage-Panel`, ramo `main`); ajustar se o repositório do FAP 2 for outro.

- 🔶 EAC x MOK local: formato de `mokutil --list-enrolled` e lista de chaves conhecidas. Veja `docs/EAC-E-CHAVES-SECURE-BOOT.md`.
- 🔶 Epic Games Launcher: download do AppImage (URL fornecida pela página oficial), checagem de tamanho/ELF, ícone extraído por `--appimage-extract .DirIcon` e atalho em `~/.local/share/applications`. Testado só com download simulado; falta rodar no Fedora real (FUSE 2, login no navegador, atalho no menu). Passo 71 do roteiro.
- 🔶 FAP série 1: a detecção e a remoção do aplicativo antigo (`~/.local/share/fedora-advantage-panel`, links, atalhos, ícones, caches) foram testadas só com uma pasta falsa. Falta uma série 1 real instalada (passos 73 a 75): versão lida, janela antiga encerrada, `fap` no terminal passando a abrir o FAP 2.0.
- 🔶 EAC: a entrada "Fedora-EAC" (do FAP ou feita à mão) é detectada lendo o título em `/boot/loader/entries/*.conf`; confirmar que o arquivo é legível sem root e que `grubby --remove-kernel=TITLE=Fedora-EAC` remove só essa entrada. Passos 52 e 54 do roteiro.
- 🔶 Secure Boot guiado: `openssl passwd -6 -stdin` + `mokutil --import --hash-file`, `mokutil --list-new`/`--test-key` e a tela azul do MOK (senha inteira). Veja o passo 61a do roteiro.

- 🔶 Secure Boot (relato de um testador com RTX 5060): depois de criar a chave, o botão de cadastrar ficou desabilitado. Causa não confirmada. Ajustes feitos: a detecção da chave não trata mais "sem permissão de leitura" como "não criada" e a tela explica por que o botão está desabilitado. Falta repetir em máquina real (passo 77).
- 🔶 Secure Boot (2º relato do testador com RTX 5060): depois de cadastrar a chave e reiniciar, o FAP continuou mostrando "cadastrar chave". Hipótese: o usuário comum não consegue ler a chave, então `mokutil --test-key` não responde. Ajuste: estado "não verificado", botão **Verificar agora** (confere como administrador, pelo helper) e bloco "O que o FAP leu". Não confirmado em máquina real (passo 78); a outra hipótese é a tela azul não ter sido concluída.
20l. **Notebooks 🔶:** a marca é identificada pelo DMI (ASUS ROG/TUF, Surface, TUXEDO/Clevo, Razer Blade; Legion, ThinkPad, System76, Acer, MSI, MacBook e Slimbook só para mostrar a área). Surface e TUXEDO usam o repositório oficial do fabricante (instruções conferidas nas páginas oficiais, não em hardware real). Surface: o kernel-surface troca o kernel padrão; com Secure Boot ligado o FAP instala antes o pacote surface-secureboot (passo documentado na wiki do linux-surface; que o pacote abra o pedido de cadastro do MOK com a senha "surface" vem dessa wiki e não foi visto em hardware real) e, se existir, o kernel-surface-default-watchdog. TUXEDO: o repositório oficial documenta o Fedora 40; usamos `$releasever` com `skip_if_unavailable=1`, e a existência de pacotes para o Fedora 45 não foi confirmada. Fora de propósito (só COPR pessoal, módulo da comunidade ou sem pacote para Fedora): Legion, throttled, System76, Acer, isw/MControlCenter, t2linux, Slimbook, Battery Health Charging, Auto-CPUFreq/TLP UI.
20m. **RPM Fusion e Flathub já prontos 🔶:** o FAP já pulava dependências detectadas; agora o RPM Fusion só vale como pronto com livre e não-livre, e planos prontos escondem os dois quando completos. Conferir em um Fedora real com os repositórios incompletos.
