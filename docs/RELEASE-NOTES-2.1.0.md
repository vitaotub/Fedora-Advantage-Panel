# FAP 2.1.0

> [!NOTE]
> A série 1 do FAP (1.x) está descontinuada. Backup do FAP 1.6.2: [https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP](https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP)

**FAP 2.1.0 (resumo em inglês no fim / English summary below)**

Atualização do FAP 2.0.1 (já publicada). Quem já tem o FAP instalado recebe o aviso de atualização na tela inicial (uma senha, nunca sozinho). Notas anteriores: [`2.0.1`](docs/RELEASE-NOTES-2.0.1.md) e [`2.0.0`](docs/RELEASE-NOTES-2.0.0.md).

## Novidades

- **Fontes Microsoft, clássicas e Aptos:** o botão de instalar fontes Microsoft agora instala dois grupos. As **clássicas** (Arial, Times New Roman, Verdana, Courier New, Tahoma…) vêm dos pacotes `ms-core*` do repositório **Terra** já com assinatura (confirmado no Fedora 45: `ms-core-fonts` e as 11 famílias, mais a Tahoma; o `cleartype` não existe lá). Para Calibri e Cambria, o FAP instala **Carlito** e **Caladea**, fontes livres do Fedora com as mesmas medidas, que mantêm o layout dos documentos mas não são as originais. A **Aptos**, a fonte atual do Microsoft 365, é baixada do zip oficial da Microsoft para `/usr/share/fonts/microsoft-aptos`. Um aviso explica a diferença entre as duas e lembra que são fontes proprietárias da Microsoft (a página de download da Aptos não informa a licença). Se o Terra não tiver os pacotes, o FAP usa o instalador mscorefonts2, confirmando de forma explícita o rpm sem assinatura. O item passa a exigir o repositório Terra 🔶.
- **Emuladores de Nintendo Switch em AppImage:** **Lichii** (Switch 2, muito experimental), **Ryubing Canary** e **Eden**. Cada um baixa sempre a versão mais nova para `~/Applications` e cria o atalho no menu. Onde há várias compilações, um **menu** deixa escolher: Lichii (padrão ou PGO) e Eden (amd64, legado, Steam Deck ou Zen 4, cada um em padrão ou PGO; a Eden não publica AppImage "amd64 v3" para Linux). O FAP instala **só o emulador**: firmware, chaves e jogos você precisa ter por conta própria, de cópias que você mesmo fez. Desfazer **remove tudo**: programa, atalho, ícone e as pastas de dados do emulador (configurações, saves, chaves e caches); jogos guardados em outras pastas não são tocados. O Ryubing Canary depende de site com proteção anti-robô; o Eden é baixado de `nightly.eden-emu.dev`. Se o FAP não conseguir descobrir ou baixar a versão mais recente, **não usa versão antiga**: mostra um **popup** avisando que é preciso baixar manualmente, com o link do repositório 🔶.

## O que ainda precisa de teste em máquina real 🔶

- Fontes Microsoft no Fedora 45: os nomes exatos dos pacotes do Terra (`ms-core*`, `cleartype`) e o zip da Aptos.
- Download do Ryubing Canary (o site tem proteção anti-robô e o nome do arquivo x64 foi inferido) e do Eden (busca da versão pela API do site).
- Instalação, atalho e Desfazer dos três emuladores no Fedora 45.

## Limitações conhecidas

As mesmas da 2.0.0: Fedora Atomic não é suportado; o EAC Linux v2 ainda não tem nenhum jogo confirmado; drivers NVIDIA legados (580, 470, 390) não estão incluídos.

---

## English summary

FAP 2.1.0 adds Nintendo Switch emulators.

- **Microsoft fonts, classic and Aptos:** the install button now installs classic fonts (Arial, Times New Roman, Verdana, Courier New, Tahoma…) from the Terra repository's `ms-core*` packages and Aptos, the current Microsoft 365 font, from Microsoft's official zip, plus Carlito and Caladea (metric-compatible substitutes for Calibri and Cambria), with a notice explaining the difference. Falls back to the mscorefonts2 installer (explicit confirmation of the unsigned rpm) if Terra lacks the packages. The item now requires the Terra repository 🔶.
- **Nintendo Switch emulators (AppImage):** **Lichii** (Switch 2, very experimental), **Ryubing Canary** and **Eden**, always the latest version, with a menu to pick the build where several exist (Lichii: standard or PGO; Eden: amd64, legacy, Steam Deck or Zen 4, each standard or PGO). Emulator only: no firmware, keys or games. Undo removes everything (program, shortcut, icon, settings, saves, keys and caches). If the latest version cannot be found or downloaded, a popup asks for a manual download via the repository link (no pinned fallback). Not tested on a real machine 🔶.
