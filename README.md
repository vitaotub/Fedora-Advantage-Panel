<div align="center">

# FAP — Fedora Advantage Panel

**Deixe o Fedora pronto para o que você faz, sem digitar comandos.**

Escolha um plano, revise o que será feito e aplique com uma única senha.

[English](README.en.md) · Português (Brasil)

</div>

> [!WARNING]
> **A série 1 do FAP (1.x) foi descontinuada e não recebe mais atualizações.** O FAP 2.0 é um aplicativo novo e não migra configurações da série 1: use o FAP 2.0.
> - **Instale o FAP 2.0** pelo comando abaixo. Se a série 1 estiver instalada, o instalador avisa; instale com `FAP_IGNORAR_SERIE1=1` na frente do comando e, dentro do FAP 2.0, use o aviso na tela inicial (ou **Sobre o FAP**) para **remover a série 1** com um botão, sem senha.
> - **Quer guardar a série 1?** Há um backup do FAP 1.6.2 para baixar: [https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP](https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP) (a página leva ao arquivo no Google Drive).

## Como funciona

![Tela inicial](docs/screenshots/inicio-escuro-pt-BR.png)

1. **Escolha um plano** pronto (Jogos, Casa e escritório, Desenvolvimento…) ou monte o seu.
2. **Revise.** O FAP mostra tudo em fases, explica as dependências que entraram sozinhas e deixa você desmarcar qualquer item.
3. **Aplique com uma senha só.** Acompanhe o passo a passo, pare quando quiser e veja o que mudou. Tudo que tem desfazer pode ser desfeito.

O FAP detecta a versão do Fedora, o desktop, a GPU e o Secure Boot, e propõe só o que faz sentido para o seu computador.

## Planos

| Plano | Para quê |
|---|---|
| **Vindo do Windows** | Fontes, relógio em dual-boot, OnlyOffice, Wine, Bottles e o básico do Fedora |
| **Casa e escritório** | Office, e-mail, impressão, senhas, notas, navegadores, mensageiros e compartilhamento |
| **Jogos** | Steam, **Epic Games Launcher oficial**, emuladores de Nintendo Switch em AppImage (**Lichii**, **Ryubing Canary** e **Eden**, sempre a versão mais nova, com menu para escolher a compilação; só o emulador, sem firmware, chaves nem jogos), Heroic, Lutris, Proton, emuladores, ferramentas de desempenho, o driver da sua GPU e um atalho para a tela do **EAC Linux v2** |
| **Entretenimento** | Players de áudio e vídeo, Spotify, Plex, Kodi e atalhos web de Netflix, Disney+, Prime Video, Crunchyroll, Pluto TV e outros |
| **Design e imagem** | Krita, Inkscape, GIMP, Darktable, Blender, CAD e visualizadores de imagem |
| **Produção multimídia** | Edição de vídeo e áudio, OBS Studio e câmera virtual |
| **Desenvolvimento** | Compiladores, Git, contêineres, Node, Python e VS Code |
| **Virtualização** | QEMU/KVM e VirtualBox (exige virtualização ligada na BIOS) |
| **Notebooks** | Drivers e painéis do fabricante para o seu modelo (ASUS ROG/TUF, Surface, TUXEDO, Razer). A sessão Notebooks do modo avançado mostra todos os modelos, mas só habilita o seu |

O card **Seu Fedora hoje** acompanha o básico (repositórios, codecs, idioma, navegador, player e o driver aberto da GPU) e tem o botão **Ver resumo**. Os serviços de streaming sem app oficial para Linux viram atalhos no menu do desktop (KDE, GNOME, XFCE etc.).

![Plano](docs/screenshots/plano-escuro-pt-BR.png)

> Cada plano começa com uma faixa explicando que os itens marcados são um ponto de partida: dá para marcar os opcionais, criar um plano seu em **Montar meu plano** ou fazer tudo pelo modo avançado. Nos planos de Design, Produção, Virtualização e Desenvolvimento, os **ajustes** (ZRAM, memória virtual, velocidade do DNF…) aparecem desmarcados. Itens do hardware do seu computador que já estão aplicados (ex.: driver de vídeo AMD) não aparecem nos planos prontos; no modo avançado continuam visíveis e em **Montar** tudo aparece como opcional.

## Montar o seu plano

Um catálogo com busca e categorias, mostrando a origem de cada item (RPM, Flatpak, COPR) e o que já está instalado. Dependências são adicionadas automaticamente e aparecem explicadas.

![Montar](docs/screenshots/montar-escuro-pt-BR.png)

## Execução acompanhada

Passo X de N, lista de itens, detalhes do log recolhíveis, política de falha (parar ou pular), "Parar após este passo" e um resumo final com o que mudou e o que pede reinício.

![Executando](docs/screenshots/executando-escuro-pt-BR.png)

## Modo avançado

Todos os itens do FAP em um só lugar, em 12 sessões (incluindo **EAC** e **Aplicativos Recomendados**), com busca global. Em Placas de vídeo aparece só o que o seu computador tem; o botão **Mostrar tudo** exibe o resto, com o que não se aplica desabilitado. Marque vários itens e use **Aplicar selecionados** na barra inferior: a seleção sobrevive ao reinício. O interruptor **Selecionar para desfazer** faz o inverso: marque vários itens já aplicados e desfaça todos de uma vez, com uma senha só e o desfazer próprio de cada item. Cada item mostra o que instala e como desfazer, com **Prévia**, **Desfazer** e **Aplicar**.

### Placa de vídeo e Secure Boot

O topo de Hardware e drivers traz um guia para AMD, Intel e NVIDIA. Para NVIDIA e outros drivers que o sistema compila (r8168, broadcom-wl), com Secure Boot ligado, a aba **Secure Boot** cria a chave de assinatura, cadastra no firmware e orienta a tela azul de confirmação.

![Secure Boot](docs/screenshots/secureboot-escuro-pt-BR.png)

> Uma chave local cadastrada (a do NVIDIA, por exemplo) impede o EAC v2. O FAP avisa antes de aplicar. Detalhes em `docs/EAC-E-CHAVES-SECURE-BOOT.md`.

Com Secure Boot ligado, o botão do driver NVIDIA fica **travado** até a chave estar cadastrada (sem Secure Boot, não há trava); a verificação da chave não pede senha.

### Frequência dos avisos de atualização

Em Desempenho e manutenção: um único item com menu para escolher o intervalo (5, 15 ou 30 dias), em KDE, GNOME, XFCE e outros. Desfazer volta ao padrão do Fedora. Só muda o aviso; nada é instalado sozinho.

![Avançado](docs/screenshots/avancado-escuro-pt-BR.png)

A sessão **Notebooks** lista todos os modelos, mas só habilita o do seu computador:

![Notebooks](docs/screenshots/notebooks-escuro-pt-BR.png)

## EAC Linux v2

Tudo sobre o Easy Anti-Cheat Linux v2 fica **em uma tela só**, que se abre pelo cartão lateral da tela inicial, pelo atalho dentro do plano Jogos ou pela sessão EAC do modo avançado (os três levam ao mesmo lugar):

- **Requisitos:** os 8 requisitos (atendido, não atendido ou não dá para verificar), com explicação e o que fazer; o que só a BIOS resolve é indicado.
- **Ajustes do FAP:** cria a **entrada de boot separada "Fedora-EAC"** com lockdown, IOMMU sem passthrough e kexec desabilitado, os mesmos parâmetros do guia oficial do easy.ac para o Fedora, mas só nessa entrada (não altera o seu boot normal), com estado, botão e **Aplicar o que falta**.
- **Desfazer tudo do EAC:** o FAP **detecta** a entrada de boot "Fedora-EAC" mesmo que você mesmo a tenha criado (não precisa ter sido pelo FAP) e a remove junto com o arquivo antigo do kexec, se existir. Só a entrada com esse título sai; seus kernels, as outras entradas do GRUB e o resto do sistema ficam. A tela explica o que sai, o que não muda e que é preciso reiniciar.
- **Próximo passo:** abaixo dos requisitos, um cartão sugere abrir a sessão de **Jogos** quando o Fedora estiver pronto. Os apps de jogo não ficam nesta tela.
- **Módulos externos** (incluindo aviso de chave local) e o serviço do anti-cheat.

![EAC](docs/screenshots/eac-escuro-pt-BR.png)

> O FAP verifica e prepara. **Não garante** que um jogo vai funcionar com o EAC.

## Tema claro e escuro, português e inglês

O tema padrão é o escuro, independente do tema do sistema, e pode ser trocado para o claro na barra superior. A interface está em português (Brasil) e inglês.

![Tema claro](docs/screenshots/inicio-claro-pt-BR.png)

## Instalação

```bash
bash <(curl -s https://raw.githubusercontent.com/vitaotub/Fedora-Advantage-Panel/main/install.sh)
```

Requer Fedora Workstation ou variantes com `dnf` (Fedora Atomic não é suportado). O instalador pede a senha apenas quando precisa e instala as dependências que faltarem.

```bash
/usr/lib/fap/install.sh --update       # atualizar
/usr/lib/fap/install.sh --uninstall    # desinstalar (pacotes aplicados pelo FAP ficam)
```

Rode sem `sudo`: o instalador pede a senha só quando precisa. Também dá para desinstalar pela interface, em Modo avançado → Sobre o FAP → **Desinstalar o FAP…**, com avisos do que sai e do que fica.

## Linha de comando

Planos podem ser salvos, exportados (JSON ou `.sh` legível) e importados.

```bash
fap perfis                       # lista os planos prontos
fap previa jogos                 # mostra o que seria feito
fap aplicar meu-plano.json       # aplica um plano exportado
fap exportar-sh jogos            # o mesmo plano como script
```

## Atualizações

O FAP verifica no GitHub, ao abrir, se existe uma versão **v2.x.x** mais nova e mostra um aviso na tela inicial. Você lê as novidades e clica em **Atualizar agora**: ele baixa a versão (a tag publicada), pede a senha do sistema uma vez e se reinstala. Nunca atualiza sozinho. A verificação pode ser desligada em Modo avançado → Sobre o FAP.

![Atualização](docs/screenshots/atualizar-escuro-pt-BR.png)

## Segurança

- O servidor escuta só em `127.0.0.1`. O navegador **nunca envia comandos**: só ids de itens; os comandos vêm de um catálogo fechado.
- Uma autorização por plano, via polkit, para um helper que só aceita ids.
- Toda remoção mostra uma prévia do que sai junto.
- A atualização só aceita a versão que a verificação achou (tag `v2.x.x`) e só roda depois do seu clique.
- O código é aberto: leia o catálogo em `manifesto/itens.json`.

## Licença

GPL-3.0. Fontes Inter e JetBrains Mono sob a SIL Open Font License (em `web/fonts/`).

## Agradecimentos

O FAP 2.0 é desenvolvido por [vitaotub](https://github.com/vitaotub), com a ajuda de pessoas que dão ideias, sugestões, testes e feedback. Obrigado!

| | Quem | Ajudou com |
|---|---|---|
| <img src="web/img/colaboradores/fgc.jpg" width="56" alt="FGC"> | **FGC**: [YouTube @FGC_0647](https://www.youtube.com/@FGC_0647) · [Telegram @FoxtrotGolfCharlie](https://t.me/FoxtrotGolfCharlie) | Todos os testes com placa de vídeo NVIDIA (RTX 5060) e testes do FAP inteiro |
| <img src="web/img/colaboradores/paulinho.jpg" width="56" alt="Paulinho Soares"> | **Paulinho Soares**: [Telegram @Paulim_Tec](https://t.me/Paulim_Tec) | Testes e relatos de bugs |

Também aparecem em **Modo avançado → Sobre o FAP → Agradecimentos**. A lista fica em `web/colaboradores.json`.
