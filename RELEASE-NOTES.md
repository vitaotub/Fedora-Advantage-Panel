# FAP 2.0.0

> [!WARNING]
> **A série 1 do FAP (1.x) foi descontinuada e não recebe mais atualizações.** O FAP 2.0 é um aplicativo novo, inspirado no FAP 1, e **não há migração automática**: use o FAP 2.0.
>
> - **Quem tem a série 1 instalada:** instale o FAP 2.0 com `FAP_IGNORAR_SERIE1=1 bash <(curl -s https://raw.githubusercontent.com/vitaotub/Fedora-Advantage-Panel/main/install.sh)`. O FAP 2.0 detecta a série 1 e mostra um aviso na tela inicial, com um botão para **removê-la** (só o aplicativo antigo, sem senha). Seus pacotes e os ajustes de sistema que ela fez continuam como estão.
> - **Quer guardar a série 1** (backup ou uso local)? Baixe o backup do FAP 1.6.2: [https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP](https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP) (a página leva ao arquivo no Google Drive). A série 1 não terá suporte nem atualizações.

---

**FAP 2.0.0 / FAP 2.0.0 (English summary below)**

## Agradecimentos

Obrigado ao **FGC** ([YouTube @FGC_0647](https://www.youtube.com/@FGC_0647) · [Telegram @FoxtrotGolfCharlie](https://t.me/FoxtrotGolfCharlie)), que fez todos os testes com placa de vídeo NVIDIA (RTX 5060) e testou o FAP inteiro, e a todas as pessoas que deram ideias, sugestões e feedback. Aparecem também em Modo avançado → Sobre o FAP.

## Versionamento

2.0.0 é a primeira versão. Correções viram 2.0.1, 2.0.2…; recursos novos ou atualizações grandes viram 2.1.0, 2.2.0…; sem datas no número.

## Novidades

- **Log de itens que só gravam arquivos:** itens como as variáveis de ambiente de vídeo da NVIDIA (que só criam um arquivo) não mostravam nada no log. Agora aparece "Arquivo gravado: …" ou "Arquivo removido: …".
- **Driver NVIDIA: três correções a partir do teste com uma RTX 5060:** (1) o script se matava ao compilar o módulo (`pkill -f` casava com a própria linha de comando), o que fazia a tela dizer "concluído/falhou" antes de o PC reiniciar; agora usa `pkill -x akmods`. (2) O `akmod-nvidia`, que o `akmod-nvidia-open` traz como dependência, era confundido com "outro driver" e provocava remoção e reinstalação; agora só conflita o que realmente conflita. (3) Dependência que o computador já tem (o driver, ao instalar o VA-API) **não roda de novo**; o que você pede sempre roda.
- **Botão Parar corrigido e confirmado:** o pedido de parada agora chega ao FAP de root por dois caminhos (mensagem e um arquivo-sinal na pasta de runtime do usuário), o FAP de root confirma ("parando") e a tela mostra que o pedido foi recebido. O FAP termina o passo em andamento (interromper um `dnf` no meio pode deixar o sistema pela metade) e **não começa os próximos programas**. Antes, um amigo relatou que a instalação seguia por todos os programas. A causa exata não foi reproduzida aqui 🔶; teste numa instalação de vários programas.
- **Textos técnicos atrás de botão:** no EAC, a lista de chaves locais (MOK) saiu da tela. A mensagem mostra só a **quantidade** de chaves e um botão **Ver as chaves** abre um popup com os nomes sem repetição (com a contagem de certificados iguais). O mesmo vale para o requisito "Kernel e módulos assinados". O aviso "O FAP verifica e prepara…" virou três linhas curtas. Nas telas de placa de vídeo e Secure Boot, os parágrafos longos ganharam "Qual driver para qual placa" e "Por que isso é preciso" recolhidos.
- **Log do Epic Games Launcher limpo:** o download não mostra mais a barra de progresso do curl, e o ícone (`.DirIcon`, que no AppImage é um link para outro arquivo) agora é resolvido; o erro `head: cannot open …/.DirIcon` não aparece mais. Sem ícone, o genérico é usado.
- **Frequência dos avisos de atualização (todos os ambientes):** em Desempenho e manutenção, **um único item com menu** (5, 15 ou 30 dias); **Desfazer** devolve o padrão do Fedora. No **KDE** usa a chave real do Discover (`PlasmaDiscoverUpdates` → `Global` → `RequiredNotificationInterval`, em segundos; se não notar efeito, saia da sessão e entre de novo ou reinicie 🔶; no KDE isso só mexe no notificador do Discover (há um bug aberto no KDE, nº 466693, em que o Discover às vezes ignora o intervalo), que é o aviso de atualização do KDE). No **GNOME** o aplicativo Programas não tem frequência configurável: o FAP silencia o aviso dele (`download-updates-notify`) e usa um aviso próprio. No **XFCE, Cinnamon, MATE e LXQt com dnfdragora-updater** muda a chave oficial `update_interval` (minutos, `~/.config/dnfdragora.yaml`, cópia guardada para o Desfazer; vale no próximo login 🔶); nos demais usa o aviso próprio (um timer de usuário que confere `dnf check-upgrade` e notifica no máximo uma vez por intervalo). Nada instala sozinho. Desfazer devolve o padrão do ambiente.
- **Entrada "Fedora-EAC" sempre reconhecida:** se o usuário comum não consegue ler `/boot/loader/entries`, o FAP agora também reconhece a entrada pelo boot atual (parâmetros `lockdown=integrity`, `iommu.passthrough=0`, `kexec_load_disabled=1`) ou pela anotação que ele mesmo faz ao criar. Antes mostrava "Não aplicado" e "Nada a desfazer" mesmo com a entrada existindo 🔶. (O EAC continua não funcionando com chaves locais de Secure Boot.)
- **Fontes da Microsoft:** o FAP confere as 11 famílias com `fc-list`; se todas já existem (instaladas por ele ou por você), o botão de instalar fica bloqueado e o de desfazer, liberado 🔶.
- **"Este boot" na tela do EAC:** um cartão e um selo dizem se o Fedora foi iniciado pela entrada Fedora-EAC ou pela normal, e o botão "Ver parâmetros deste boot" lista `lockdown=integrity`, `kexec_load_disabled=1`, `iommu.passthrough=0` (e os opcionais) com a confirmação de que estão valendo no kernel em execução, mais o que muda nessa entrada 🔶.
- **Entrada Fedora-EAC feita à mão ou por outra versão:** como só o administrador lê a lista de entradas de boot, o FAP agora mostra "Não deu para verificar" (em vez de "Não aplicado") e oferece **Verificar a entrada de boot** (pede a senha uma vez; o resultado fica guardado). Também há **Remover a entrada Fedora-EAC**, que apaga só essa entrada e seus parâmetros do GRUB, mesmo que o FAP não a tenha criado 🔶.
- **Desfazer em lote:** no Modo avançado, o interruptor **Selecionar para desfazer** deixa marcar vários itens já aplicados (ou todos de uma vez) e desfazer tudo com um botão e uma senha só. Cada item roda o próprio desfazer, com todos os passos e resíduos; quem depende de outro item vem antes (ex.: tradutor VA-API antes do driver); para no primeiro erro. Só entram itens que o FAP confirma como aplicados 🔶.
- **OpenShot pelo AppImage oficial:** o item "OpenShot" agora baixa sempre a versão mais recente do AppImage do GitHub do projeto (descobre a versão pelo redirecionamento de `/releases/latest`), salva em `~/Applications/OpenShot.AppImage`, dá permissão de execução e cria o atalho no menu. Substituiu a versão Flatpak. Desfazer remove o programa, o atalho, o ícone e `~/.openshot_qt` (configuração, cache, miniaturas, backups automáticos); projetos e vídeos salvos em outras pastas não são tocados. Se você tinha o OpenShot em Flatpak, o FAP não o enxerga mais: remova-o à parte (`flatpak uninstall org.openshot.OpenShot`) 🔶.
- **Sessão Notebooks:** uma área por modelo, todas visíveis, mas só a do seu notebook (identificado pelo DMI) fica habilitada. **ASUS ROG/TUF** (asusctl e ROG Control Center, repositório Terra), **Microsoft Surface** (kernel-surface e iptsd, repositório oficial linux-surface; com Secure Boot ligado instala antes a chave do projeto, surface-secureboot, e você confirma na tela azul do MOK com a senha "surface"), **TUXEDO/Clevo/Tongfang** (TUXEDO Control Center, repositório oficial) e **Razer Blade** (OpenRazer + Polychromatic, que também serve a mouse e teclado Razer). Lenovo Legion, ThinkPad (throttled), System76, Acer, MSI, MacBook T2, Slimbook e as extensões/ferramentas genéricas de bateria **não são instalados** (só COPR pessoal, módulo da comunidade ou sem pacote para Fedora); a área de cada um explica o motivo. O plano **Notebooks** da tela inicial reúne os itens do seu modelo. Não testado em notebook real 🔶.
- **Tela do EAC:** o texto da lista de ajustes não ultrapassa mais a coluna lateral.
- **Texto "false" na tela de execução:** corrigido (aparecia enquanto o plano rodava, por um valor lógico solto na lista de elementos).
- **Fontes Microsoft corrigidas:** a instalação agora usa o método oficial do projeto mscorefonts2 (o `.rpm` é o instalador e baixa as fontes em `/usr/share/fonts/msttcore`) e confere se `arial.ttf`, `times.ttf` etc. chegaram; a detecção reconhece pelo `fc-list` **ou** pelos arquivos nas pastas conhecidas. Relógio em dual-boot também passou a ser detectado (`/etc/adjtime`) 🔶.
- **Travas do driver NVIDIA com Secure Boot:** com Secure Boot ligado (ou sem conseguir confirmar), o botão do driver NVIDIA fica travado até a chave estar cadastrada, com explicação. Sem Secure Boot, não há trava. A verificação da chave **não pede senha**: o FAP lê a lista de chaves cadastradas (como o FAP 1.6.2) e só aceita a chave **desta máquina** (nome do computador ou "akmods local signing CA"; chaves de outras instalações não valem). Com o driver já carregado, isso também serve de prova; se mesmo assim não der para saber, mostra "não verificado" e o botão **Verificar agora** (esse sim pede a senha, só quando você clicar). Se `mokutil` não responder, o FAP lê a variável EFI do Secure Boot. Depois do driver, o FAP mostra o aviso de reinício automático em 10 minutos com contagem e como cancelar.
- **EAC em uma tela só:** requisitos, ajustes (cada um com estado e botão), **Aplicar o que falta**, **Desfazer tudo do EAC** (com explicação do que sai, do que não muda e do reinício necessário), jogos e ferramentas opcionais, módulos externos e serviço. O cartão lateral, o card "Jogos competitivos (EAC v2)" e a sessão EAC do modo avançado agora levam todos a essa tela; os ajustes do EAC não aparecem mais soltos no avançado. O FAP passa a detectar a entrada "Fedora-EAC" pelo arquivo de boot, mesmo quando você não iniciou por ela.
- **Epic Games Launcher oficial (Preview) na sessão Jogos:** baixa o AppImage do site da Epic para `~/Applications`, dá permissão de execução e cria o atalho no menu (com ícone extraído do próprio AppImage, ou um genérico). Instala também o FUSE 2 se faltar. A Epic não publica hash, então o FAP confere tamanho e tipo do arquivo. Desfazer remove só esses arquivos (jogos e conta ficam). Está no plano Jogos como opcional.
- **EAC:** os apps de jogo saíram da tela do EAC (que agora só trata de EAC) e viraram um cartão que sugere a sessão Jogos. O FAP **detecta a entrada "Fedora-EAC" mesmo que você mesmo a tenha criado** e o **Desfazer tudo do EAC** a remove: só a entrada com esse título sai, nunca kernels nem outras entradas. Sem entrada nenhuma, o FAP cria uma (e não cria outra por cima de uma existente).
- **Série 1 descontinuada:** o FAP 2.0 detecta uma instalação do FAP 1.x, avisa na tela inicial e em **Sobre o FAP**, remove só o aplicativo antigo com um botão (sem senha; pacotes e ajustes de sistema ficam) e leva ao backup da série 1.
- **Prévias mais simples:** a prévia de qualquer item agora mostra só o que será feito, em linguagem simples, com os avisos resumidos (clique para ler o texto completo). Os comandos ficam recolhidos em "Detalhes técnicos".
- **EAC alinhado ao guia oficial do Fedora (easy.ac) e ao beta do Fortnite:** a entrada "Fedora-EAC" agora leva exatamente os parâmetros do guia (`lockdown=integrity`, `iommu.passthrough=0`, `intel_iommu=on` só na Intel e `sysctl.kernel.kexec_load_disabled=1`). O `lsm=` só entra se o BPF LSM não estiver ativo, e o `amd_iommu=on` (valor não documentado) saiu. O kexec deixou de ser um arquivo global: vale só na entrada; o ajuste antigo só aparece para quem já o aplicou, para ser desfeito. Detalhes sobre NVIDIA e chaves em `docs/EAC-E-CHAVES-SECURE-BOOT.md`.
- **Planos mais enxutos e guiados:** itens do hardware do seu computador que já estão aplicados saem dos planos prontos (no avançado continuam visíveis; no Montar, tudo é opcional). Cada plano traz uma faixa de orientação. Design, Produção, Virtualização e Desenvolvimento ganham ajustes (ZRAM, memória virtual, velocidade do DNF, BBR, limpeza), todos desmarcados.
- **Correção:** os atalhos de streaming mostravam o texto técnico `avisos_curto.webapp-drm`; todo aviso agora tem rótulo curto (há teste que garante isso).
- **KVM e VirtualBox sem bloqueio:** deixaram de ser conflito e viraram aviso (não rodar os dois ao mesmo tempo; QEMU/KVM é o recomendado). O plano Virtualização traz os dois, com o VirtualBox desmarcado.
- **Planos sem duplicatas e com opcionais:** apps de virtualização só no plano Virtualização; ferramentas de produção só em Produção multimídia. Nos planos Casa e escritório e Jogos, os itens recomendados vêm marcados e os demais (navegadores extras, mensageiros, emuladores…) vêm desmarcados.
- **Atalhos de streaming com o logo do serviço**, baixado do próprio site na hora da instalação (o FAP não distribui logos).
- **Terra com prioridade baixa:** o Terra e o Terra Extras (subrepositórios) usam prioridade 150, abaixo do Fedora e do RPM Fusion, e convivem com eles sem conflito: só vem do Terra o que não existe nos demais repositórios. O Terra Extras só é ativado com o Terra já ativado.
- **Streaming:** Spotify, Plex, Stremio e Kodi como apps; Netflix, Disney+, Prime Video, HBO Max, Globoplay, Apple TV, Paramount+, Crunchyroll, MUBI, Pluto TV, YouTube, Twitch, YouTube Music, Deezer e TIDAL como atalhos web no menu do desktop.
- **Tela inicial com mais estado à vista:** cartões de Secure Boot (abre a sessão Secure Boot) e Placa de vídeo, ao lado do EAC, e um alerta de Flathub duplicado que só aparece quando há o que corrigir. A consulta repetida de Secure Boot saiu de Diagnóstico.
- **Montar plano com tudo disponível:** todos os itens do FAP podem entrar no plano, inclusive os que o computador já tem (marcados "Já instalado") e hardware que ele não tem. Serve para exportar `.sh`/JSON como uma instalação automática personalizada, para usar em outro computador ou compartilhar.
- **Seleção no modo avançado:** marque itens em qualquer sessão e aplique tudo de uma vez pela barra inferior. Não é um plano (não salva nem exporta). Itens que pedem reinício rodam por último e a seleção fica guardada: depois de reiniciar, ela continua lá.
- **NVIDIA em ordem:** o FAP identifica a placa e instala o driver certo (RTX 50 → driver aberto; Maxwell/Pascal → 580xx; Kepler/Fermi não têm driver). Fluxo: Secure Boot → driver → reinício (agendado em 10 min, com desfazer automático se falhar) → só então VA-API e variáveis de ambiente.
- **Flatpak:** "Corrigir Flathub duplicado" (mantém só o do sistema e move os apps), Desfazer no Flathub, e remoção dos repositórios `fedora`/`fedora-testing` que só liga se eles existirem.
- **Recriar a entrada de recuperação do GRUB** a partir do kernel em uso (`kernel-install add`), restaurando a antiga se falhar. Lista de kernels mostra todos, com o em uso protegido.
- **Bloqueio de navegação** enquanto algo executa; botões de voltar aparecem destacados antes do log.
- Sessões reorganizadas: nova sessão **EAC**; **Aplicativos Recomendados** reúne criação, desenvolvimento e virtualização.
- **Hardware só do seu computador:** em Hardware e drivers aparece apenas o que o seu PC tem, com um botão para mostrar tudo o que o FAP faz. Guia da placa de vídeo (AMD, Intel, NVIDIA) no topo.
- **Requisitos checados sozinhos:** TPM, Secure Boot, chaves locais (MOK), módulos externos, kernel e virtualização aparecem como avisos na revisão do plano.
- **Aba Secure Boot:** assistente para criar a chave de assinatura, cadastrá-la no firmware e confirmar na tela azul, necessário para o driver NVIDIA com Secure Boot ligado. Aviso do conflito com o EAC.
- **Desinstalar pelo próprio FAP:** Modo avançado → Sobre o FAP → "Desinstalar o FAP…", com avisos do que sai e do que fica, e opção de apagar preferências e planos salvos.

- **Interface nova, feita em torno de planos.** Escolha um plano pronto, monte o seu ou use o modo avançado.
- **Planos prontos:** Vindo do Windows, Casa e escritório, Jogos (com atalho para o EAC v2), Entretenimento, Design e imagem, Produção multimídia, Desenvolvimento e Virtualização. O antigo "Só deixar pronto" virou o card **Seu Fedora hoje**, com botão de resumo. Todos os apps do FAP estão em algum plano; dentro do plano dá para desmarcar o que quiser.
- **Revisão em fases** (Fundação, Drivers e firmware, Aplicativos, Ajustes), com selos de risco e "Pede reinício", dependências explicadas e prévia completa dos comandos.
- **Uma senha por plano** (polkit). Flatpaks no sistema entram na mesma senha do plano.
- **Execução acompanhada:** passo X de N, política de falha (parar ou pular), "Parar após este passo", resumo do que mudou e retomada da execução em andamento.
- **Prévia de remoção** com o que mais sai junto.
- **Planos exportáveis e importáveis** em JSON e `.sh`, planos salvos e linha de comando (`fap aplicar plano.json`).
- **Modo avançado** com todos os itens, busca global e 12 sessões (Primeiros passos, Codecs e fontes, Secure Boot, EAC, Placas de vídeo, Dispositivos e firmwares, Desempenho e manutenção, Casa e escritório, Aplicativos Recomendados, Jogos, Diagnóstico e estado, Sobre o FAP). Hardware e drivers mostra só o que o PC tem, com botão "Mostrar tudo".
- **EAC Linux v2:** verificação dos 8 requisitos, correções reversíveis (entrada de boot separada "Fedora-EAC", com kexec desabilitado) com botão para desfazer tudo, e detecção de módulos externos. Não é garantia de funcionamento.
- **Tema escuro (padrão) e claro**, escolhidos por dois botões. **Português (Brasil) e inglês**, com suporte a novos idiomas só adicionando arquivos.
- **Fontes embutidas** (Inter e JetBrains Mono): funciona offline.

## Mudanças em relação ao FAP 1

- O navegador **nunca envia comandos**: só ids. O servidor monta tudo a partir de um catálogo fechado (`manifesto/itens.json`).
- **O que o sistema já tem não é refeito:** itens já instalados mostram "Já instalado" com o botão de aplicar desativado; Desfazer continua disponível onde faz sentido e fica desativado para o que não está instalado.
- **Atualização pelo próprio FAP:** verifica releases `v2.x.x` no GitHub, avisa na tela inicial e atualiza com um clique (uma senha). Nunca sozinho; pode ser desligada.
- **Um único Flathub:** o FAP olha se o remoto já existe (sistema ou usuário) e só cria, no sistema, se faltar, para o Discover não mostrar duas entradas. Os apps seguem o remoto existente.
- O progresso e o estado ficam no servidor, não no navegador. A detecção de "já instalado" olha o sistema real.
- Itens perigosos (Terra Extras, remover kernel, driver NVIDIA) exigem confirmação reforçada.
- A verificação de aceleração de vídeo, que aparecia três vezes, virou uma só.
- O **espanhol foi removido.**

## Limitações conhecidas

- Fedora Atomic (Silverblue, Kinoite…) não é suportado.
- O EAC Linux v2 ainda não tem nenhum jogo confirmado funcionando; o FAP verifica e prepara, não garante.
- Drivers NVIDIA legados (série 580, 470, 390) não estão incluídos nesta versão.

---

## English summary

FAP 2.0.0 is a **new application**, inspired by FAP 1. **FAP series 1 is discontinued** and there is no automatic migration: uninstall the previous version with its own `fap-cleanup.sh` and install the new one from scratch using the command in the README.

Highlights: hardware filtered to your computer, a Secure Boot guide (with an EAC warning), automatic requirement checks, uninstall from inside FAP, a plan-first interface, eight ready-made plans, one password per plan, step-by-step execution with undo, removal previews, exportable plans (JSON and `.sh`) and a CLI, an advanced mode, Easy Anti-Cheat Linux v2 readiness checks, light/dark themes, English and Brazilian Portuguese, and bundled fonts. The browser never sends commands, only item ids; Flatpaks install per user.

Also: a fixed Stop button (confirmed from the root helper, never starts the next programs), long technical texts behind buttons (EAC key list in a popup), a cleaner Epic Games Launcher log, an update-notification frequency setting for KDE, GNOME, XFCE and others with a restore-defaults button, and a Secure Boot lock for the NVIDIA driver with automatic key verification.

Thanks to **FGC** ([YouTube @FGC_0647](https://www.youtube.com/@FGC_0647) · [Telegram @FoxtrotGolfCharlie](https://t.me/FoxtrotGolfCharlie)), who did all the NVIDIA graphics card testing (RTX 5060) and tested the whole of FAP, and to everyone who contributed ideas, suggestions and feedback. They are also listed under Advanced mode → About FAP.
