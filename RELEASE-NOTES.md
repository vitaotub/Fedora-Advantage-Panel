# FAP 2.1.2

> [!NOTE]
> A série 1 do FAP (1.x) está descontinuada. Backup do FAP 1.6.2: [https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP](https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP)

**FAP 2.1.2 (resumo em inglês no fim / English summary below)**

Atualização do FAP 2.1.1 (já publicada). Quem já tem o FAP instalado recebe o aviso de atualização na tela inicial (uma senha, nunca sozinho). Notas anteriores: [2.1.1](docs/RELEASE-NOTES-2.1.1.md), [2.1.0](docs/RELEASE-NOTES-2.1.0.md), [2.0.1](docs/RELEASE-NOTES-2.0.1.md) e [2.0.0](docs/RELEASE-NOTES-2.0.0.md).

## Novidades: EAC Linux v2 e chaves MOK

- **Verificação igual à do Bazzite (`ujust check-anticheat`):** a tela do EAC agora confere kernel assinado (lendo a assinatura de verdade), módulos assinados, TPM 2.0, Secure Boot, **só chaves MOK conhecidas** e boot medido, além dos parâmetros de boot que o FAP já checava.
- **Cartão "Chaves MOK":** lista todas as chaves cadastradas no computador e explica cada uma: chave conhecida (como a `fedoraca`, da CA do Fedora), chave local de módulos (akmods/DKMS), Ventoy, VMware, VirtualBox e outras. Mostra o **risco de remover** (alto, médio ou baixo) e se a chave está **em uso agora** por algum módulo.
- **Botão para remover as chaves que o EAC não reconhece**, com uma cópia de cada uma guardada em `/var/lib/fap/mok-backup/`. Você cria uma senha provisória, reinicia e confirma na tela azul do firmware; a janela mostra o passo a passo.
- **Botão para restaurar** as chaves removidas e **cancelar pedidos pendentes**.
- **Cuidado com NVIDIA:** chaves usadas por módulos carregados, ou locais com `akmod-nvidia` instalado, são "risco alto": começam desmarcadas, exigem um aceite e o FAP recomenda trocar antes para o driver livre. Quem usa AMD/Intel normalmente não tem chave local e não tem problema.
- **Segurança:** o FAP nunca remove chave conhecida (Fedora, Microsoft, Canonical, Debian, openSUSE, SUSE, Rocky, AlmaLinux, Universal Blue), nunca usa `mokutil --reset`, e o helper privilegiado recebe só impressões digitais, nunca comandos. As cópias das chaves não são apagadas ao desinstalar o FAP. Remover chaves pode mudar as medições do TPM (BitLocker, disco criptografado preso ao TPM): deixe a chave de recuperação à mão.

### Avisos de atualização só nos dias escolhidos

- **Escolha os dias:** Marque os dias do mês (5, 10, 15, 20, 25). Nesses dias o notificador nativo (Discover no KDE, Programas no GNOME, dnfdragora no XFCE, Cinnamon, MATE e LXQt) é ligado e mostra o ícone padrão, com pacotes, Flatpaks e firmware. Nos outros dias ele fica desligado.
- **Nada trava:** não há proxy, não mexemos na loja nem no Flatpak. Abrir o Discover ou o Programas, ou rodar `dnf` e `flatpak`, funciona a qualquer hora, e atualizar antes não muda o calendário.
- **Ao desinstalar o FAP você escolhe:** restaurar o padrão do Fedora nos avisos de atualização ou manter o que o FAP configurou (janela de desinstalar e `install.sh --uninstall`).
- **Seguro e reversível:** o FAP só mexe no que criou; arquivos seus em `~/.config/autostart` são mantidos. Desfazer devolve o padrão do Fedora e limpa também o que a versão antiga deste item deixou.

## Correções

- A CA do Fedora (`fedoraca`) nunca é tratada como chave local.
- Na tela do EAC, o texto de botões longos (como "Verificar a entrada de boot (pede senha)") não ultrapassa mais o botão: ele quebra a linha.

## O que ainda precisa de teste em máquina real 🔶

- Que o notificador do KDE, uma vez ligado, mostre o ícone logo (o FAP faz um `pkcon refresh` 20 s depois), que o `Hidden=true` seja respeitado no início da sessão no Fedora 45 KDE/GNOME/XFCE, e que o notificador iniciado como serviço transitório do systemd de usuário tenha acesso à tela. Passos 121 a 126 do roteiro.
- No KDE, o aviso de "reiniciar para aplicar atualizações" também só aparece nos dias marcados.

- Tudo do gerenciador de chaves foi testado com `mokutil` simulado e certificados reais do `openssl`. Falta confirmar em um Fedora real: o formato de `mokutil --list-enrolled` e `--export`, `--delete` com vários arquivos, `--revoke-*`, a leitura de `/boot/vmlinuz-*` sem root e as telas do MokManager. Passos 112 a 120 do roteiro de testes.

---

## English summary

FAP 2.1.2 makes the EAC screen run the same checks as Bazzite's `ujust check-anticheat` (signed kernel and modules, TPM 2.0, Secure Boot, only well-known MOKs, measured boot). A new "MOK keys" card lists every enrolled key, explains what it is and the risk of removing it, and lets you remove the keys Easy Anti-Cheat does not recognise (a backup of each is kept), restore them, or cancel pending requests. NVIDIA users get safeguards (high-risk keys are unchecked by default, need an explicit confirmation, and the free driver is suggested first); AMD/Intel users usually have no local key. FAP never removes well-known keys and never uses `mokutil --reset`. Not yet verified on real hardware: mokutil output formats and the MokManager screens.

It also lets you choose the days of the month (5, 10, 15, 20, 25) when your desktop's own update icon shows up (Discover on KDE, Software on GNOME, dnfdragora on XFCE and others), covering packages, Flatpaks and firmware. On other days the native notifier is kept off. No D-Bus proxy and no store settings are touched, so opening the store or running dnf/flatpak stays free. Undo restores the Fedora default, and uninstalling FAP asks whether to restore the default or keep the settings. Not yet verified on real hardware: icon behaviour on KDE/GNOME/XFCE.
