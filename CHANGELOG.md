# Changelog

Versionamento do FAP 2: **2.0.0** é a primeira versão; correções viram **2.0.1**, **2.0.2**…; recursos novos ou
atualizações grandes viram **2.1.0**, **2.2.0**… e uma mudança de série vira **3.0.0**. Sem datas no número.

## 2.1.4

- **Secure Boot sem NVIDIA:** o card da tela inicial e a tela do Secure Boot deixam de falar de NVIDIA quando o hardware lido não tem placa NVIDIA (inclui máquina virtual, onde antes a detecção ficava "desconhecida" e mostrava o texto de NVIDIA). Sem NVIDIA e sem chave local, só o estado real do Secure Boot aparece; criar, cadastrar e reiniciar ficam recolhidos em "Avançado". Com NVIDIA, ou com chave já criada, nada muda.
- **Desinstalar agora remove também os atalhos pessoais do FAP** (cópia na Área de Trabalho, ~/.local/share/applications e links para o atalho do sistema). Antes só o atalho do sistema era removido, e quem clicava num atalho que sobrava via um erro ("você não está autorizado a executar este aplicativo"). Só apaga arquivo cujo Exec é o do FAP e cujo nome é o do FAP. A janela final também avisa para desafixar o FAP da barra de tarefas, painel ou dock, o que o FAP não consegue fazer. O mesmo vale para `install.sh --uninstall`.
- **Correção visual:** o subtítulo no topo das telas (por exemplo "Verificação de prontidão para o Easy Anti-Cheat Linux v2, com correções reversíveis.") quebrava a linha cedo demais, mesmo com espaço sobrando. Agora usa a largura disponível. Varri todas as telas em 1280, 1000 e 820 px em busca de outras quebras antecipadas e não encontrei mais nenhuma.
- **Textos que abrem opções avançadas agora têm destaque:** os títulos recolhíveis (por exemplo "Opções avançadas e desfazer" na tela do EAC, "Chaves MOK", "Módulos externos" e o "Avançado" do Secure Boot) ganharam borda, fundo e uma seta que gira ao abrir, e ficam realçados enquanto abertos. Assim fica claro onde termina o título e onde começam as opções, e onde clicar para recolher. O "O que é isso?" dos requisitos ganhou só a seta, de forma discreta.
- **EAC:** as opções avançadas não listam mais "entrada de boot separada" e "entrada Fedora-EAC como padrão" (o "Corrigir tudo" já aplica as duas); ficam "Desfazer tudo do EAC" e "Remover a entrada Fedora-EAC".

## 2.1.3

- **EAC: a entrada Fedora-EAC agora vira a entrada de boot padrão.** Em teste num notebook real (Fedora 45), o FAP mostrava 10/10 e a entrada Fedora-EAC existia, mas o launcher da Epic ainda mandou rodar `sudo grubby --update-kernel=ALL --args="lockdown=integrity iommu.passthrough=0 …"`. O launcher parece conferir a configuração do sistema (provavelmente a entrada padrão), não só o boot em execução; não confirmado. O "Corrigir tudo" agora cria a entrada Fedora-EAC com os parâmetros da Epic **e a define como padrão**, sem alterar as outras entradas. Desfazer devolve o padrão anterior. Novo item `eac-entrada-padrao`.
- **EAC: o requisito de IOMMU agora exige `iommu.passthrough=0` explícito no boot**, como o launcher da Epic pede. Antes ele passava só por haver grupos de IOMMU e nenhum passthrough, o que explica o 10/10 enganoso.
- **Tela do EAC reorganizada, mais simples:** um resumo no topo (X de 10, o que fazer e em que boot você está), requisitos em três grupos (Hardware e BIOS, Assinaturas e chaves, Parâmetros de boot) com os atendidos compactos e a explicação atrás de "O que é isso?", **um botão "Corrigir tudo"**, e o restante (ajustes individuais, remover a entrada, desfazer) em "Opções avançadas e desfazer". Chaves MOK e módulos externos ficam recolhidos quando não há problema. O banner vermelho de MOK foi removido por ser redundante.
- **O FAP agora separa o hardware de vídeo em AMD/Intel, NVIDIA e híbrido.** Com certeza de que só há AMD/Intel (e nenhum driver NVIDIA instalado), **nenhum texto de NVIDIA aparece** nas telas do EAC e do Secure Boot (há variantes de texto "sem NVIDIA"). Com NVIDIA ou vídeo híbrido, a tela do EAC avisa que o Fedora não distribui driver NVIDIA com módulos assinados e abre uma janela só informativa (opções, prós e contras, riscos). **O FAP não instala kernel nem driver de outra distribuição.**
- A detecção do item de entrada padrão usa o arquivo `/var/lib/fap/eac-padrao-anterior.json`, que guarda o padrão anterior para o desfazer.

## 2.1.2

- **Verificação do EAC igual à do Bazzite (`ujust check-anticheat`):** kernel assinado (a assinatura de `/boot/vmlinuz-*` é lida de verdade), módulos assinados, TPM 2.0, Secure Boot, **só chaves MOK conhecidas** e boot medido, mais os parâmetros de boot que o FAP já checava (10 requisitos).
- **Cartão "Chaves MOK" na tela do EAC:** lista todas as MOKs cadastradas, diz o que é cada uma (chave conhecida, chave local de módulos akmods/DKMS, Ventoy, VMware, VirtualBox, terceiros), o risco de remover (alto, médio, baixo) e se está em uso agora por algum módulo.
- **Botão para remover as chaves que o EAC não reconhece**, com cópia de cada certificado em `/var/lib/fap/mok-backup/`, senha provisória e passos da tela azul (MokManager) na própria janela. **Botão para restaurar** as chaves removidas e **cancelar pedidos pendentes**.
- **Segurança para quem usa NVIDIA:** chaves em uso por módulos carregados, ou locais com `akmod-nvidia` instalado, são "risco alto": começam desmarcadas, exigem aceite explícito e a janela recomenda trocar antes para o driver livre. AMD/Intel normalmente não têm chave local. Aviso fixo sobre TPM/BitLocker/LUKS.
- O FAP **nunca remove chave conhecida** (Fedora, Microsoft, Canonical, Debian, openSUSE, SUSE, Rocky, AlmaLinux, Universal Blue) e nunca usa `mokutil --reset`. O helper privilegiado só recebe impressões digitais, nunca comandos.
- **Correção:** a CA do Fedora (`fedoraca`) nunca é tratada como chave local.
- **Correção visual:** na tela do EAC, o texto de botões longos (por exemplo "Verificar a entrada de boot (pede senha)") passa a quebrar a linha em vez de ultrapassar o botão.
- Documentação: `docs/EAC-E-CHAVES-SECURE-BOOT.md` atualizado; notas da 2.1.1 em `docs/RELEASE-NOTES-2.1.1.md`.

- **Avisos de atualização só nos dias que você escolher (5, 10, 15, 20, 25 do mês), com o ícone do próprio desktop.** O item "Avisar de atualizações…" foi refeito: o FAP desliga o início automático do notificador nativo (Discover Notifier no KDE, Programas no GNOME, dnfdragora-updater e pk-update-icon nos demais) com um arquivo marcado em `~/.config/autostart` (`Hidden=true`) e um timer de usuário (`fap-notificadores-atualizacao.timer`) liga o notificador de verdade só nos dias marcados. Cobre pacotes, Flatpaks e firmware, porque é o próprio notificador do desktop que consulta. Nos outros dias ele fica desligado.
- Sem proxy de D-Bus, sem `UseFlatpak=false` e sem mexer na loja: abrir o Discover/Programas ou rodar `dnf`/`flatpak` continua livre a qualquer hora.
- O notificador é iniciado como serviço transitório do systemd de usuário (sobrevive ao fim do timer), usando o `Exec` do arquivo oficial em `/etc/xdg/autostart` (acompanha atualizações do pacote).
- O FAP só mexe no que ele mesmo criou (arquivo com a marca `# FAP-gerenciado`); arquivos seus em `~/.config/autostart` são mantidos. No GNOME o serviço é o mesmo processo da janela, então não é encerrado no fim do dia (para no próximo logout).
- Interface: caixas de marcar (Dia 5, 10, 15, 20, 25) no modo avançado e no plano, com texto explicativo; é preciso marcar pelo menos um dia.
- Desfazer devolve o padrão do Fedora e também limpa o que a versão antiga deste item (intervalo de 5/15/30 dias) deixou.
- **Ao desinstalar o FAP, ele avisa sobre esses avisos e deixa você escolher:** restaurar o padrão do Fedora (remove o timer e os arquivos do FAP) ou manter as configurações. Na janela "Desinstalar o FAP" há um menu para isso; no terminal, `install.sh --uninstall` pergunta (`--restaurar-avisos` ou `--manter-avisos` para não perguntar; sem terminal interativo, mantém).

## 2.1.1

- **Janela de detalhes (ⓘ) refeita:** título com o tipo do item (Aplicativo, Emulador, Repositório…), tipo em português, linhas vazias (depende de / sem isto / conflita com) escondidas, "Como desfazer: Use o botão Desfazer." e ID. Vale para todos os itens do modo avançado.
- **Emuladores mostram o sistema que emulam** (PCSX2: Sony PlayStation 2, DuckStation: PlayStation 1, RPCS3: PlayStation 3, Dolphin: GameCube e Wii, Eden e Ryubing: Switch 1, Lichii: Switch 2, RetroArch: vários).
- **Nomes curtos:** Eden, Ryubing e Lichii.
- **Correção:** seis itens apareciam em português na interface em inglês (grupo input, impressão, câmera virtual do OBS, ferramentas do SELinux, GSmartControl, preferências de joysticks); agora têm nome em inglês e um teste impede que isso volte.
- **Correção:** o botão de verificar atualizações do FAP mostrava "Can't find variable: verificar" (faltava um import).

- **README refeito:** mais curto, com o comando de instalação logo no início e passo a passo para iniciantes (os comandos de Terminal ficaram numa seção à parte). As imagens viram miniaturas que abrem em tamanho grande ao clicar. Os screenshots foram reduzidos a 8 telas (mais a tela inicial no tema claro), todos regenerados com a versão 2.1.1 e Fedora 45.

## 2.1.0

- **Fontes Microsoft (clássicas e Aptos):** o botão agora instala as fontes clássicas (Arial, Times New Roman, Verdana, Courier New, Tahoma…) pelos pacotes `ms-core*` do repositório **Terra** (e o `cleartype`, se existir) a **Aptos**, a fonte atual do Microsoft 365, pelo zip oficial da Microsoft, e **Carlito** e **Caladea** (substitutas compatíveis de Calibri e Cambria, do Fedora; o `cleartype` não existe no Terra do Fedora 45). Se o Terra não tiver os pacotes, usa o instalador mscorefonts2, com a confirmação explícita do rpm sem assinatura. Há um aviso explicando a diferença entre as fontes clássicas e a Aptos. O item passa a exigir o repositório Terra.
- **Emuladores de Nintendo Switch (AppImage, sempre a versão mais nova):** **Lichii** (Switch 2, muito experimental), **Ryubing Canary** (Switch 1) e **Eden** (Switch 1, nightly). Os que têm várias compilações abrem um menu para você escolher qual baixar (Lichii: padrão ou PGO; Eden: amd64, legado, Steam Deck ou Zen 4, cada um padrão ou PGO). Só o emulador: o FAP não baixa firmware, chaves, BIOS nem jogos. Desfazer remove tudo: programa, atalho, ícone, configurações, saves, chaves e caches do emulador. Se a versão mais recente não puder ser descoberta ou baixada (Eden/Ryubing), um popup avisa para baixar manualmente pelo link do repositório; não há versão fixa de reserva.

## 2.0.1

Novo colaborador: **Paulinho Soares** ([Telegram @Paulim_Tec](https://t.me/Paulim_Tec)), que ajudou com testes e relatos de bugs. Ele aparece em Sobre o FAP e nos READMEs.

Correções:

- **Fontes Microsoft no Fedora 45:** o instalador oficial (mscorefonts2) é um `.rpm` sem assinatura, que o Fedora 45 recusa sem confirmação explícita. O FAP agora confirma esse arquivo (e só ele) com `dnf install --no-gpgchecks --setopt=localpkg_gpgcheck=0`, com plano B `rpm -Uvh --nosignature`, e avisa no log.
- **Tela de execução:** sob a barra de progresso aparece só o nome do item em andamento; comandos, saídas e avisos ficam apenas na área de log.

## 2.0.0

Agradecimentos: FGC ([YouTube @FGC_0647](https://www.youtube.com/@FGC_0647) · [Telegram @FoxtrotGolfCharlie](https://t.me/FoxtrotGolfCharlie)), pelos testes com placa de vídeo NVIDIA e do FAP inteiro, e a todos que ajudaram com ideias, sugestões e feedback.

Primeira versão do FAP 2.0, um aplicativo novo. A série 1 foi descontinuada (backup: https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP); o FAP 2.0 detecta a série 1 instalada e remove só o aplicativo antigo com um botão. Veja `RELEASE-NOTES.md`.

Inclui: Epic Games Launcher oficial (AppImage) na sessão Jogos, EAC Linux v2 em uma tela só (requisitos, ajustes, desfazer tudo e ferramentas; reconhece a entrada Fedora-EAC já existente), prévias em linguagem simples com comandos recolhidos, planos com faixa de orientação e sem itens de hardware já aplicados, planos (com todos os itens disponíveis no Montar) e modo avançado (12 sessões, seleção persistente, hardware filtrado com "Mostrar tudo"), EAC Linux v2 com aviso de chaves locais, aba Secure Boot com guia para NVIDIA, requisitos verificados automaticamente, Flatpaks por usuário, tema escuro/claro, pt-BR e inglês, e desinstalação pela interface.

Também inclui: sessão **Notebooks** (áreas por modelo, só a do seu notebook habilitada; ASUS ROG/TUF, Surface (com a chave de Secure Boot do linux-surface), TUXEDO e Razer; os demais só explicam por que o FAP não instala) e plano Notebooks na tela inicial; EAC v2 como atalho dentro do plano Jogos; tema claro com mais contraste e log escuro; planos prontos escondem RPM Fusion e Flathub já completos; botão Parar confirmado e que não inicia os próximos programas; listas de chaves e textos técnicos atrás de botões e popups; log do Epic Games Launcher sem ruído e com o ícone resolvido; frequência dos avisos de atualização em um único item com menu (5, 15 ou 30 dias; KDE, GNOME, dnfdragora e aviso próprio), com Desfazer que volta ao padrão; entrada Fedora-EAC reconhecida mesmo sem ler `/boot/loader/entries`; fontes Microsoft detectadas de qualquer origem (instalação pelo método oficial do mscorefonts2); cartão "Este boot" no EAC com os parâmetros em vigor; relógio em dual-boot detectado; verificação e remoção da entrada Fedora-EAC feita fora do FAP; correção do texto "false" na tela de execução; desfazer em lote no Modo avançado; OpenShot pelo AppImage oficial (substitui o Flatpak); suporte a notebooks ASUS ROG/TUF (asusctl e ROG Control Center, via Terra); trava do driver NVIDIA com Secure Boot, verificação da chave sem pedir senha (lista de chaves cadastradas da própria máquina e módulo carregado), aviso de reinício automático, correção do `pkill` que encerrava o script do driver NVIDIA, log com "Arquivo gravado/removido" nos itens que só mexem em arquivos, e dependências já instaladas (como o driver ao instalar o VA-API) que não rodam de novo.
