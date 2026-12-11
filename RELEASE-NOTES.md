# FAP 2.0.1

> [!NOTE]
> A série 1 do FAP (1.x) está descontinuada. Backup do FAP 1.6.2: [https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP](https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP)

**FAP 2.0.1 (resumo em inglês no fim / English summary below)**

Versão de correções do FAP 2.0.0. Quem já tem o FAP 2.0.0 instalado recebe o aviso de atualização na tela inicial (uma senha, nunca sozinho). As notas completas da 2.0.0 estão em [`docs/RELEASE-NOTES-2.0.0.md`](docs/RELEASE-NOTES-2.0.0.md).

## Agradecimentos

Obrigado ao **Paulinho Soares** ([Telegram @Paulim_Tec](https://t.me/Paulim_Tec)), que ajudou com testes e relatando bugs, e que agora aparece em **Sobre o FAP**. Os agradecimentos anteriores (FGC e todos que ajudaram) continuam nas [notas da 2.0.0](docs/RELEASE-NOTES-2.0.0.md).

## Correções

- **Fontes Microsoft no Fedora 45:** o instalador oficial das fontes (projeto mscorefonts2) é um `.rpm` sem assinatura, e o Fedora 45 não instala pacotes sem assinatura a menos que o usuário confirme de forma explícita. O FAP agora faz essa confirmação, só para esse arquivo, com `dnf install --no-gpgchecks --setopt=localpkg_gpgcheck=0`. Se o dnf ainda recusar, tenta `rpm -Uvh --nosignature`. O log avisa que o instalador não é assinado e que a confirmação foi feita porque você pediu a instalação. Os demais pacotes continuam com a checagem de assinatura normal 🔶.
- **Tela de execução mais limpa:** sob a barra de progresso aparece apenas o nome do item que está sendo instalado ou configurado. Os comandos (linhas iniciadas por `$`), as saídas e os avisos ficam somente na área de log, no fim da tela.

## O que ainda precisa de teste em máquina real 🔶

- Fontes Microsoft no Fedora 45: qual das duas tentativas (dnf ou rpm) funciona. Se falhar, envie o trecho do log.

## Limitações conhecidas

As mesmas da 2.0.0: Fedora Atomic não é suportado; o EAC Linux v2 ainda não tem nenhum jogo confirmado; drivers NVIDIA legados (580, 470, 390) não estão incluídos.

---

## English summary

FAP 2.0.1 is a bug-fix release for 2.0.0.

Thanks to **Paulinho Soares** ([Telegram @Paulim_Tec](https://t.me/Paulim_Tec)), who helped with testing and bug reports and now appears in **About FAP**.

- **Microsoft fonts on Fedora 45:** the official mscorefonts2 installer is an unsigned `.rpm`, which Fedora 45 refuses unless the user explicitly confirms. FAP now makes that explicit confirmation, for that file only (`dnf install --no-gpgchecks --setopt=localpkg_gpgcheck=0`, falling back to `rpm -Uvh --nosignature`) and says so in the log. All other packages keep normal signature checking. Not yet tested on a real Fedora 45 machine 🔶.
- **Cleaner run screen:** under the progress bar only the name of the item being installed or configured is shown; commands, output and warnings appear only in the log area.

Full 2.0.0 notes: [`docs/RELEASE-NOTES-2.0.0.md`](docs/RELEASE-NOTES-2.0.0.md).
