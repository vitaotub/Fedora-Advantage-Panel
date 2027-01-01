# EAC Linux v2 e as chaves do Secure Boot (MOK)

## Resposta curta
**Sim, podem atrapalhar.** A chave local que o Fedora usa para o driver NVIDIA (e VirtualBox, câmera virtual do OBS, xpadneo, r8168, broadcom-wl) é uma chave criada no computador do usuário e cadastrada como MOK. O Easy Anti-Cheat Linux v2 só aceita chaves "conhecidas" (como a Fedora Secure Boot CA) e trata **todas** as MOKs cadastradas como confiáveis para assinar módulos. Uma MOK local reprova o computador, mesmo com o kernel do Fedora.

## O que a Epic diz (anúncio oficial do EAC Linux v2)
- Secure Boot ligado e "only well-known keys are used to boot".
- Kernel e módulos precisam ser assinados com chave conhecida; módulos fora do kernel (citam o driver NVIDIA) precisam ter sido compilados por uma organização e assinados com chave conhecida.
- "all enrolled MOKs are typically trusted for kernel module signature verification", portanto todas as MOKs precisam ser conhecidas. Quem quer chaves próprias deve usá-las em outro caminho de boot, no `db` do Secure Boot e não como MOK.
- Lista (parcial, a Epic diz que vai crescer): Fedora Secure Boot CA, Microsoft UEFI CA, Canonical, Debian, openSUSE, SUSE, Rocky, AlmaLinux, Universal Blue.
- Fonte: https://onlineservices.epicgames.com/news/introducing-easy-anti-cheat-linux-v2 (há discussão sobre a interpretação em https://discourse.nixos.org/t/eac-linux-v2-requirements-vs-boot-security-work-in-549372/80560; ali um participante lê o requisito de forma mais branda, mas o texto oficial fala em todas as MOKs).

## O que o FAP 2.0 faz com chaves

- **Como o FAP sabe que a chave está cadastrada, sem pedir senha:** lê `mokutil --list-enrolled` (qualquer usuário lê) e procura a chave desta máquina; com o driver NVIDIA já carregado e Secure Boot ligado, isso também é prova. Só se nada disso bastar aparece "não verificado" e o botão "Verificar agora", que pede a senha uma vez.
- O FAP **não cria chave nenhuma**. O cadastro da chave do Secure Boot (`kmodgenca -a` e `mokutil --import`) continua guiado. **Desde a 2.1.2 ele também sabe remover e restaurar chaves MOK** (veja a seção "FAP 2.1.2" abaixo); a confirmação sempre acontece na tela azul do firmware, que nenhum programa consegue confirmar por você.
- Quem cria uma chave local cria o conflito com o EAC. Por isso o FAP avisa antes.

## O que foi alterado (ainda em 2.0.0)
1. **Tela do EAC:** o requisito "Kernel e módulos assinados" deixa de ser sempre "não dá para verificar". Se houver MOK que não esteja na lista conhecida, vira **Não atendido**, com o nome da chave, uma explicação e o que fazer.
2. **Revisão e prévia do plano:** itens do EAC avisam se já existe chave local; itens que geram módulo local (driver NVIDIA proprietário e aberto, VirtualBox, câmera virtual do OBS, xpadneo, r8168, broadcom-wl) avisam que, com Secure Boot, isso conflita com o EAC. Placas AMD e Intel usam drivers do kernel e não têm o problema.
3. Aviso do driver NVIDIA e do módulo "externos" na tela do EAC reescritos para dizer isso.

## O que não dá para resolver, e por quê
- Manter o driver NVIDIA proprietário no Fedora **e** passar no EAC: o módulo é compilado na máquina (akmods) e assinado com chave local. Não existe, hoje, módulo NVIDIA pré-assinado por chave conhecida para o Fedora. É uma limitação do ecossistema, não do FAP.
- Remover a MOK sem reinício: não existe. O FAP (2.1.2) pede a remoção e guarda uma cópia, mas ela só vale depois do reinício e da confirmação na tela azul. Além disso, sem a chave o driver NVIDIA proprietário deixa de carregar.
- Alternar rápido entre "modo jogo EAC" e "modo NVIDIA": a MOK vale para todos os boots. A alternância por boot que a Epic cita depende de chaves no `db` do firmware, o que o FAP não faz.

## Caminhos para o usuário (texto para documentação)
- **AMD/Intel:** nada a fazer. Kernel e módulos são do Fedora.
- **NVIDIA:** escolha entre driver proprietário (sem EAC) ou ficar sem chave local (driver aberto da comunidade, quando atender ao jogo) e aceitar o desempenho dele.
- **Já tem MOK local e quer EAC:** remover a chave (`mokutil --delete`, reiniciar, confirmar), desinstalar os módulos que dependem dela e conferir de novo na tela do EAC.

## A verificar na máquina real
- 🔶 O formato de `mokutil --list-enrolled` (campos `Subject:`/`Issuer:` e `[key N]`) foi escrito pela documentação e testado com texto simulado. Rode `mokutil --list-enrolled | head -40` e confira se a tela do EAC lista as chaves certas.
- 🔶 Se a MOK do akmods realmente aparece com nome reconhecível (ex.: `akmods local key`).
- 🔶 A lista de chaves conhecidas é a parcial da Epic; precisa ser revisada quando ela crescer (`CHAVES_CONHECIDAS` em `lib/eac.js`).

## Atualização: beta do Fortnite no Linux e guia oficial para o Fedora
Fontes: [anúncio do beta do Fortnite](https://onlineservices.epicgames.com/news/eac-linux-v2-brings-fortnite-to-linux-in-beta), [guia de configuração do easy.ac](https://www.easy.ac/support/articles#linux-setup) (não consegui abrir esta página daqui; o comando abaixo é o que foi informado pelo usuário a partir dela), [discussão no fórum do Fedora](https://discussion.fedoraproject.org/t/to-what-extent-is-fedora-workstation-good-to-go-for-easy-anti-cheat-v2/204992) e [CachyOS](https://wiki.cachyos.org/configuration/easy_anti_cheat/) (para comparar).

**O que mudou desde a primeira versão do FAP**
- A Epic lançou o Fortnite para Linux em beta (via Proton, pelo Epic Games Launcher) com o EAC Linux v2 e diz ter testado com sucesso Bazzite, CachyOS, **Fedora**, Omarchy e Ubuntu. Continuam de fora: Steam Deck, Steam Machine e torneios.
- A Epic reforça: o EAC v2 **não instala módulo de kernel**; usa recursos do kernel mainline, eBPF e um serviço que só roda durante a partida.
- O requisito de chaves não mudou: Secure Boot "com uma chave que reconhecemos". A Fedora Secure Boot CA é reconhecida.

**Guia oficial para o Fedora (easy.ac)**
- Ativar: `sudo grubby --update-kernel=ALL --args="lockdown=integrity iommu.passthrough=0 intel_iommu=on sysctl.kernel.kexec_load_disabled=1"` e reiniciar.
- Reverter: o mesmo comando com `--remove-args` e reiniciar. (O texto repete `intel_iommu=on` na reversão; é só uma repetição.)
- Não há `lsm=`: no Fedora o BPF LSM já vem ativo. `intel_iommu=on` só vale para Intel.

**Comparação com o FAP e o que foi corrigido**
- Mesmo objetivo e mesmos parâmetros, mas o FAP aplica numa **entrada de boot separada** (a Epic recomenda manter uma entrada separada). Assim o boot normal e o uso de máquinas virtuais com passthrough não mudam. Com `--update-kernel=ALL` o `iommu.passthrough=0` vale para todos os kernels instalados.
- **Corrigido: kexec.** O FAP gravava um arquivo `sysctl.d` que valia para todos os boots. Agora a entrada leva `sysctl.kernel.kexec_load_disabled=1`, como no guia oficial, e vale só nela. O ajuste antigo continua existindo apenas para ser desfeito.
- **Corrigido: parâmetros.** `lsm=` só é passado se o BPF LSM não estiver ativo (no Fedora costuma estar), e na AMD não se passa parâmetro para ligar o IOMMU (o antigo `amd_iommu=on` não é um valor documentado). Na Intel usa `intel_iommu=on`, como no guia.
- 🔶 Uma diferença entre usar a entrada separada e o método oficial: a entrada não acompanha os kernels novos; depois de atualizar o kernel é preciso desfazer e aplicar de novo (a tela avisa). Não confirmei se o EAC faz alguma verificação extra que dependa de o parâmetro estar na entrada padrão.

**NVIDIA no Fedora hoje**
- A Epic exige que módulos fora do kernel (cita o NVIDIA) sejam compilados por uma organização e assinados com chave conhecida, e que **todas** as MOKs cadastradas sejam conhecidas. O fluxo atual do Fedora (RPM Fusion `akmod-nvidia`, compilado na máquina e assinado com a chave local `kmodgenca`) **não atende**. No fórum do Fedora, o mantenedor do RPM Fusion diz que não pretende distribuir módulos pré-assinados para isso, e outro participante espera "que drivers assinados por MOK sejam um problema". Isso é opinião de participantes, não regra do Fedora.
- Possíveis saídas (todas fora do controle do FAP): a Epic aceitar chaves de mantenedores de distribuição (citado no fórum como possibilidade); o driver aberto Nova, em desenvolvimento no kernel, que seria assinado pelo próprio kernel (sem prazo definido); ou distribuições como o Bazzite, que entregam o módulo NVIDIA já assinado.
- O que o usuário NVIDIA pode fazer hoje: (1) jogar com EAC em outro PC ou com AMD/Intel; (2) usar o driver livre do kernel (nouveau com Vulkan NVK do Mesa), que vem do kernel assinado pelo Fedora e portanto não gera chave local, aceitando o desempenho e a compatibilidade dele 🔶 (não testei com o Fortnite); (3) manter o driver proprietário e não jogar com EAC.
- Não é possível ter o driver proprietário via akmods **e** passar no EAC ao mesmo tempo: a MOK vale para todos os boots, então a entrada Fedora-EAC também falharia. Remover a MOK para jogar e cadastrar de novo depois exige reiniciar e confirmar na tela azul a cada troca. Por isso o FAP não automatiza isso.
- O FAP continua fazendo o que dá: detecta MOK local, marca "Kernel e módulos assinados" como não atendido com o nome da chave, e avisa antes de instalar o driver NVIDIA ou outros módulos locais que isso conflita com o EAC.

## FAP 2.1.2: verificação igual à do Bazzite e gerenciador de chaves MOK
Fontes: guia do easy.ac (Linux setup), o comando `ujust check-anticheat` do Bazzite e a documentação do `mokutil` (o texto que o usuário passou como "documentação da Red Hat" é, na verdade, da Oracle Linux: docs.oracle.com, "Removing keys using mokutil"; o procedimento é o mesmo do `mokutil` upstream).

**A verificação agora cobre os seis itens do Bazzite**, mais os parâmetros de boot que o FAP já checava:
1. Kernel assinado: o FAP lê a assinatura (PE/Authenticode) de `/boot/vmlinuz-<versão>` e confere o signatário (Fedora Secure Boot Signing = ok).
2. Módulos assinados: `lsmod` + `modinfo`; módulos carregados sem assinatura ou assinados por quem não é conhecido reprovam.
3. TPM 2.0.
4. Secure Boot ligado.
5. **Só chaves MOK conhecidas** (antes ficava junto do kernel assinado).
6. Boot medido (measured boot).

**Cartão "Chaves MOK" na tela do EAC**
- Lista todas as MOKs (`mokutil --list-enrolled`) e diz o que é cada uma: chave conhecida (por exemplo `fedoraca`, a CA do Fedora: o FAP nunca remove), chave local de módulos (akmods/DKMS, nome da máquina), Ventoy, VMware, VirtualBox e outras de terceiros.
- Cada chave mostra o risco de remover: **alto** (assina módulos que estão carregados agora, ou há `akmod-nvidia` instalado e a chave é local: o driver NVIDIA proprietário deixa de carregar), **médio** (chave local de módulos, VMware, VirtualBox) e **baixo** (Ventoy e outras: só afeta aquela ferramenta).
- **Remover chaves:** abre a lista das chaves que o EAC não reconhece. As de risco alto começam desmarcadas e só entram com um aceite explícito; para NVIDIA a janela recomenda antes trocar para o driver livre (sessão Vídeo) e só depois remover. O usuário cria uma senha provisória (8 a 16 letras e números), o FAP guarda uma cópia do certificado em `/var/lib/fap/mok-backup/` e roda `mokutil --delete`. Nada muda até reiniciar e confirmar na tela azul (Perform MOK management → Delete MOK → View key → Continue → Yes → senha → Reboot); a janela mostra esses passos.
- **Restaurar chaves:** cadastra a cópia de novo (`mokutil --import`) ou, se a remoção ainda não foi confirmada, só cancela o pedido (`--revoke-delete`). **Cancelar pedidos pendentes** usa `--revoke-delete` e `--revoke-import`.
- O FAP **nunca** usa `mokutil --reset`, nunca remove chave conhecida e só aceita impressões digitais (SHA1) vindas da lista que ele mesmo leu. O helper privilegiado recebe só identificadores, nunca comandos.
- Avisos sempre mostrados: remover chaves do Secure Boot pode mudar as medições do TPM (BitLocker no Windows, disco Linux criptografado preso ao TPM): deixe a chave de recuperação à mão. As cópias não são apagadas quando o FAP é desinstalado.

**Quem usa NVIDIA, quem usa AMD/Intel**
- AMD/Intel: normalmente não há chave local; se houver (VirtualBox, câmera virtual do OBS), é risco médio e a remoção é segura.
- NVIDIA com driver proprietário (akmod-nvidia): a chave local assina o módulo. Remover a chave faz o driver parar de carregar no próximo boot (tela preta ou driver livre). O FAP trata como risco alto, exige aceite, recomenda trocar antes para o driver livre e mantém a cópia para restaurar.

**A verificar na máquina real 🔶**
- Formato exato de `mokutil --list-enrolled` (linha `SHA1 Fingerprint:`) e de `mokutil --export` (arquivos `MOK-000N.der` na pasta atual) no Fedora 45; `--delete` com vários arquivos e `--hash-file`; `--revoke-delete`/`--revoke-import`. Testado só com `mokutil` simulado e certificados reais do `openssl`.
- Se `/boot/vmlinuz-*` é legível sem root (se não, o requisito do kernel aparece como "não verificável" em vez de chutar).
- Se o nome do signatário em `modinfo` bate com o nome da chave (usado para marcar "em uso agora").
- As palavras exatas da tela azul do MOK (a janela de passos segue a documentação do `mokutil`).

**2.1.3: entrada Fedora-EAC como padrão**
- Num teste real, o launcher da Epic pediu o comando `grubby --update-kernel=ALL` mesmo com o boot feito pela entrada Fedora-EAC. Hipótese (não confirmada): ele confere a configuração do sistema, provavelmente a entrada padrão, e não só o `/proc/cmdline`.
- Por isso o FAP agora também define a Fedora-EAC como entrada padrão (`grubby --set-default-index=N`, com o índice lido de `grubby --info=ALL`). As outras entradas não são alteradas. O kernel padrão anterior fica em `/var/lib/fap/eac-padrao-anterior.json` e o desfazer o restaura.
- O FAP não aplica mais os parâmetros em todas as entradas.
