# FAP 2.1.1

> [!NOTE]
> A série 1 do FAP (1.x) está descontinuada. Backup do FAP 1.6.2: [https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP](https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP)

**FAP 2.1.1 (resumo em inglês no fim / English summary below)**

Atualização do FAP 2.1.0 (já publicada). Quem já tem o FAP instalado recebe o aviso de atualização na tela inicial (uma senha, nunca sozinho). Notas anteriores: [2.1.0](docs/RELEASE-NOTES-2.1.0.md), [2.0.1](docs/RELEASE-NOTES-2.0.1.md) e [2.0.0](docs/RELEASE-NOTES-2.0.0.md).

## Novidades

- **Janela de detalhes (botão ⓘ) mais útil, em todo o FAP:** o título agora diz o que é o item (**Aplicativo: Bottles**, **Emulador: PCSX2**, **Repositório: …**), o tipo aparece em português ("Aplicativo · Flatpak"), "Como desfazer" diz **Use o botão Desfazer.**, e as linhas **Depende de**, **Sem isto, não funcionam** e **Conflita com** só aparecem quando existem. Quando há uma descrição, ela aparece em **Sobre**.
- **Emuladores informam o sistema que emulam:** a janela de detalhes de cada emulador mostra a linha **Sistema** (por exemplo, PCSX2: Sony PlayStation 2; DuckStation: Sony PlayStation 1; RPCS3: Sony PlayStation 3; Dolphin: Nintendo GameCube e Wii; Eden e Ryubing: Nintendo Switch 1; Lichii: Nintendo Switch 2; RetroArch: vários consoles clássicos).
- **Nomes mais curtos:** **Eden**, **Ryubing** e **Lichii** (antes com "(Nintendo Switch, AppImage)").

- **README mais simples:** instalação logo no início, em passos para quem nunca usou o Terminal, e imagens em miniatura (clique para ampliar). Só ficaram os screenshots necessários, atualizados.

## Correções

- **Verificar atualizações do FAP** (Avançado → Sobre): o botão mostrava "Can't find variable: verificar"; corrigido.

## O que ainda precisa de teste em máquina real 🔶

- Nada novo em relação à 2.1.0: os itens pendentes continuam no roteiro de testes (passos 107 e 108).

---

## English summary

FAP 2.1.1 improves the details window (ⓘ button) everywhere: the title names the kind of item (Application, Emulator, Repository…), the type is in plain words, empty "depends on / conflicts" rows are hidden, and "How to undo" says to use the Undo button. Emulators show the system they emulate (for example PCSX2: Sony PlayStation 2). Eden, Ryubing and Lichii now have short names. The README is shorter, with install steps for beginners and clickable thumbnails. Fixed: the "check for FAP updates" button showed "Can't find variable: verificar".
