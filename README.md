<div align="center">

# FAP — Fedora Advantage Panel

**Deixe o Fedora pronto para o que você faz, sem digitar comandos.**

Escolha um plano, revise o que será feito e aplique com uma única senha.

[English](README.en.md) · Português (Brasil)

</div>

> [!WARNING]
> A série 1 do FAP (1.x) foi descontinuada. O FAP 2 é um aplicativo novo e não migra as configurações dela. Se a série 1 estiver instalada, o FAP 2 mostra um botão para removê-la. Backup do FAP 1.6.2: [baixar](https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP).

## Instalar

1. Abra o **Terminal** do Fedora (no menu de aplicativos, procure por "Terminal" ou "Konsole").
2. Copie a linha abaixo, cole no Terminal e aperte **Enter**:

```bash
bash <(curl -s https://raw.githubusercontent.com/vitaotub/Fedora-Advantage-Panel/main/install.sh)
```

3. O instalador pede a sua senha quando precisar e instala o que faltar. No fim, abra o **FAP** pelo menu de aplicativos.

Funciona no Fedora Workstation e variantes com `dnf` (Fedora Atomic não é suportado). Não use `sudo` na frente do comando.

Para **atualizar** ou **desinstalar**, use o próprio FAP (**Modo avançado → Sobre o FAP**). Quem preferir o Terminal encontra os comandos [mais abaixo](#para-quem-usa-o-terminal).

## O que é o FAP

Um painel gráfico que configura o Fedora para o seu uso. Ele detecta a versão do Fedora, o desktop, a placa de vídeo e o Secure Boot, e propõe só o que faz sentido para o seu computador.

1. **Escolha um plano** pronto (Jogos, Casa e escritório, Desenvolvimento…) ou monte o seu.
2. **Revise.** Tudo aparece em fases, com as dependências explicadas, e você desmarca o que não quiser.
3. **Aplique com uma senha só.** Acompanhe passo a passo, pare quando quiser e desfaça depois: tudo o que tem desfazer mostra uma prévia do que sai.

<table>
<tr><td align="center"><a href="docs/screenshots/inicio-escuro-pt-BR.png"><img src="docs/screenshots/inicio-escuro-pt-BR.png" width="190" alt="Tela inicial" title="Tela inicial"></a><br><sub>Tela inicial</sub></td><td align="center"><a href="docs/screenshots/plano-escuro-pt-BR.png"><img src="docs/screenshots/plano-escuro-pt-BR.png" width="190" alt="Plano Jogos" title="Plano Jogos"></a><br><sub>Plano Jogos</sub></td><td align="center"><a href="docs/screenshots/montar-escuro-pt-BR.png"><img src="docs/screenshots/montar-escuro-pt-BR.png" width="190" alt="Montar o seu plano" title="Montar o seu plano"></a><br><sub>Montar o seu plano</sub></td><td align="center"><a href="docs/screenshots/executando-escuro-pt-BR.png"><img src="docs/screenshots/executando-escuro-pt-BR.png" width="190" alt="Execução" title="Execução"></a><br><sub>Execução</sub></td></tr>
<tr><td align="center"><a href="docs/screenshots/avancado-escuro-pt-BR.png"><img src="docs/screenshots/avancado-escuro-pt-BR.png" width="190" alt="Modo avançado" title="Modo avançado"></a><br><sub>Modo avançado</sub></td><td align="center"><a href="docs/screenshots/notebooks-escuro-pt-BR.png"><img src="docs/screenshots/notebooks-escuro-pt-BR.png" width="190" alt="Notebooks" title="Notebooks"></a><br><sub>Notebooks</sub></td><td align="center"><a href="docs/screenshots/eac-escuro-pt-BR.png"><img src="docs/screenshots/eac-escuro-pt-BR.png" width="190" alt="EAC Linux v2" title="EAC Linux v2"></a><br><sub>EAC Linux v2</sub></td><td align="center"><a href="docs/screenshots/inicio-claro-pt-BR.png"><img src="docs/screenshots/inicio-claro-pt-BR.png" width="190" alt="Tema claro" title="Tema claro"></a><br><sub>Tema claro</sub></td></tr>
</table>

<sub>Clique em uma miniatura para ver a imagem em tamanho grande.</sub>

## Planos

| Plano | Para quê |
|---|---|
| **Vindo do Windows** | Fontes, relógio em dual-boot, OnlyOffice, Wine, Bottles e o básico |
| **Casa e escritório** | Office, e-mail, impressão, senhas, notas, navegadores e mensageiros |
| **Jogos** | Steam, Epic Games Launcher, Heroic, Lutris, Proton, emuladores (inclui Switch: Lichii, Ryubing e Eden, só o emulador), ferramentas de desempenho e o driver da sua GPU |
| **Entretenimento** | Players, Spotify, Plex, Kodi e atalhos de Netflix, Disney+, Prime Video e outros |
| **Design e imagem** | Krita, Inkscape, GIMP, Darktable, Blender e CAD |
| **Produção multimídia** | Edição de vídeo e áudio, OBS Studio e câmera virtual |
| **Desenvolvimento** | Compiladores, Git, contêineres, Node, Python e VS Code |
| **Virtualização** | QEMU/KVM e VirtualBox |
| **Notebooks** | Drivers e painéis do fabricante (ASUS ROG/TUF, Surface, TUXEDO, Razer) |

Os planos são um ponto de partida: dá para marcar os opcionais, criar o seu em **Montar meu plano** ou fazer tudo item por item no **modo avançado**.

## Também no FAP

- **Modo avançado:** todos os itens em sessões, com busca, **Prévia**, **Aplicar** e **Desfazer**, e seleção de vários itens de uma vez.
- **Placa de vídeo e Secure Boot:** guia para AMD, Intel e NVIDIA, com criação e cadastro da chave de assinatura dos drivers.
- **Avisos de atualização:** escolha os dias do mês (5, 10, 15, 20, 25) em que o ícone de atualizações do seu desktop aparece; nos outros dias ele fica desligado, e a loja e o terminal continuam livres.
- **EAC Linux v2:** uma tela só com requisitos, ajustes (entrada de boot separada "Fedora-EAC") e desfazer. Faz a mesma verificação do `ujust check-anticheat` do Bazzite e, **novidade da 2.1.2**, mostra as chaves MOK do computador, explica cada uma e permite remover (com cópia) e restaurar as que o EAC não reconhece. O FAP prepara o sistema, mas **não garante** que um jogo funcione. Detalhes em [docs/EAC-E-CHAVES-SECURE-BOOT.md](docs/EAC-E-CHAVES-SECURE-BOOT.md).
- **Atualizações:** o FAP avisa na tela inicial quando existe uma versão nova e só atualiza depois do seu clique (dá para desligar o aviso).
- **Tema** claro ou escuro, em **português (Brasil)** e **inglês**.

## Para quem usa o Terminal

```bash
/usr/lib/fap/install.sh --update       # atualizar o FAP
/usr/lib/fap/install.sh --uninstall    # desinstalar o FAP (o que ele instalou fica; se houver avisos de atualização por dia, ele pergunta se restaura o padrão)
fap perfis                             # lista os planos prontos
fap previa jogos                       # mostra o que seria feito
fap aplicar meu-plano.json             # aplica um plano exportado
fap exportar-sh jogos                  # o mesmo plano como script
```

## Segurança

- O servidor escuta só em `127.0.0.1`. O navegador nunca envia comandos: só ids de itens, que vêm de um catálogo fechado.
- Uma autorização por plano, via polkit, para um helper que só aceita ids.
- Toda remoção mostra uma prévia do que sai junto.
- O código é aberto: leia o catálogo em `manifesto/itens.json`.

## Licença

GPL-3.0. Fontes Inter e JetBrains Mono sob a SIL Open Font License (em `web/fonts/`).

## Agradecimentos

O FAP é desenvolvido por [vitaotub](https://github.com/vitaotub), com a ajuda de quem dá ideias, testes e feedback. Obrigado!

| | Quem | Ajudou com |
|---|---|---|
| <img src="web/img/colaboradores/fgc.jpg" width="56" alt="FGC"> | **FGC**: [YouTube @FGC_0647](https://www.youtube.com/@FGC_0647) · [Telegram @FoxtrotGolfCharlie](https://t.me/FoxtrotGolfCharlie) | Todos os testes com placa de vídeo NVIDIA (RTX 5060) e testes do FAP inteiro |
| <img src="web/img/colaboradores/paulinho.jpg" width="56" alt="Paulinho Soares"> | **Paulinho Soares**: [Telegram @Paulim_Tec](https://t.me/Paulim_Tec) | Testes e relatos de bugs |

A lista também aparece em **Modo avançado → Sobre o FAP → Agradecimentos** (arquivo `web/colaboradores.json`).
