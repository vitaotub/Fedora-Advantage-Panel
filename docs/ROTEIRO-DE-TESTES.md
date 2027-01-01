# Roteiro de testes do FAP 2.1.4 (máquina virtual)

Siga na ordem. Em cada passo há **Faça**, **Esperado** e **Anote**. Se algo divergir, pare no passo, anote
(usando o modelo da seção "O que anotar") e junte os logs listados no fim. Itens marcados com 🔶 testam uma
**hipótese** que nunca rodou num Fedora real (lista completa em `ESTADO-DA-VERIFICACAO.md`).

---

## 0. Preparação da VM

| O que | Como |
|---|---|
| Fedora 43 Workstation limpo | 4 vCPUs, **8 GB de RAM**, disco de 60 GB, **UEFI**. Instale, rode `sudo dnf upgrade -y`, reinicie. |
| Secure Boot ligado | Firmware OVMF com chaves da Microsoft (virt-manager: "UEFI x86_64: secboot"). Confira: `mokutil --sb-state` |
| TPM 2.0 | virt-manager → Adicionar hardware → TPM → modelo CRB, versão 2.0 (emulado, usa `swtpm`). Confira: `cat /sys/class/tpm/tpm0/tpm_version_major` |
| Rede e internet | Necessárias (o FAP baixa pacotes). |
| **Snapshot "limpa"** | Tire agora. Volte a ele entre os blocos grandes (marcados 📸). |
| (Opcional) 2ª VM Fedora Silverblue | Só para o passo 14 (recusa do Atomic). |

Limites da VM: não testa driver NVIDIA/AMD real, Wi-Fi/Bluetooth, Razer, controles, nem jogos com EAC. Veja a seção "Para testar depois em máquina real".

---

## 1. Instalação 📸

1. **Faça:** copie e extraia o zip. Entre na pasta e rode `./install.sh`.
   **Esperado:** instala dependências que faltam (nodejs, gcc, gtk3-devel, webkit2gtk4.1-devel…), compila o container, termina com "FAP 2.1.0 instalado". Pede senha só nos passos com `sudo`.
   **Anote 🔶:** qualquer erro do `gcc` (o container nunca foi compilado), pacote que não existe, tempo total.
2. **Faça:** `ls /usr/lib/fap /usr/libexec/fap-helper /usr/bin/fap /usr/share/polkit-1/actions/org.fap.helper.policy`
   **Esperado:** tudo existe; `/usr/lib/fap/fap-container` também.
3. **Faça:** procure "FAP" no menu de aplicativos.
   **Esperado:** aparece como "Fedora Advantage Panel", com o logo do FAP (círculo azul).
4. **Faça (série 1):** `mkdir -p ~/.local/share/fedora-advantage-panel && touch ~/.local/share/fedora-advantage-panel/teste` (a pasta precisa ter algum arquivo; pasta vazia não conta) e rode `./install.sh` de novo.
   **Esperado:** recusa e mostra a mensagem sobre a série 1, o comando com `FAP_IGNORAR_SERIE1=1` e o link do backup. Depois `rm -r ~/.local/share/fedora-advantage-panel`.
5. **Faça:** rode como root: `sudo ./install.sh`. **Esperado:** recusa ("Rode como usuário comum").

## 2. Abrir o app

6. **Faça:** abra pelo menu (ou `fap` no terminal).
   **Esperado:** janela única "FAP" com a tela inicial em até ~3 s. Sem barra de endereço.
   **Anote 🔶:** janela em branco/erro? Veja `~/.local/state/fap/servidor.log`.
7. **Faça:** em outro terminal: `ss -ltnp | grep 3000` e `curl -s http://127.0.0.1:3000/api/sessao`.
   **Esperado:** escuta só em `127.0.0.1:3000` (nunca `0.0.0.0`); a resposta tem `versao":"2.1.4"`.
8. **Faça:** troque o tema (dois botões: sol = claro, lua = escuro; o padrão é escuro) e o idioma para English; feche e abra o FAP.
   **Esperado:** claro/escuro funcionam; o idioma e o tema continuam como deixou. Arquivo: `~/.local/state/fap/preferencias.json`.
9. **Faça:** olhe todos os textos em pt-BR e em English.
   **Anote:** texto cortado, sem tradução, termo estranho, espanhol em qualquer lugar (não deve haver).
10. **Faça:** redimensione a janela até o mínimo e maximize.
    **Anote:** itens sobrepostos, barras de rolagem horizontais, botões fora da tela.

## 3. Tela inicial

11. **Esperado:** chips com Fedora 43, GNOME · wayland, Secure Boot "ligado" (e GPU, se detectada na VM).
    **Anote:** chip errado ou vazio; o que aparece na GPU da VM.
12. **Esperado:** "Seu Fedora hoje" mostra o anel (ex.: 0/3) com "Resolver o que falta". 9 cartões de plano (o último é "Notebooks") + "Montar meu plano" e "Modo avançado" (este ocupando 2 espaços), todos fechando as linhas sem espaço vazio, mais o cartão lateral "EAC Linux v2". Passe o mouse nos cartões: cada um brilha. As descrições têm no máximo 2 linhas.

## 4. Plano só com Flatpak (não deve pedir senha) 📸

13. **Faça:** Início → **Montar meu plano** → busque **Pinta** → Adicionar → **Revisar plano**.
    **Esperado:** o plano mostra o Flathub entrando sozinho, com a explicação "Adicionado automaticamente porque…".
    **Atenção:** o Flathub exige `dnf install flatpak` (passo de root). Se o `flatpak` já vem instalado, esse passo não muda nada, mas **ainda pode pedir a senha** uma vez. Anote se pediu.
14. **Faça:** **Ver prévia completa**. **Esperado:** lista de comandos reais (`# root` em amarelo para os de root; `flatpak install --user …` sem root).
15. **Faça:** **Aplicar plano**.
    **Esperado:** tela "Aplicando o plano": passo X de N, barra, lista de itens com ✓. Termina em "Concluído".
    **Confira no terminal:** `flatpak list --app` (Pinta presente) e `flatpak remotes --show-details`: deve existir **um único** `flathub` (no sistema). Abra o Discover → Configurações e confirme que aparece só uma entrada do Flathub.
    **Anote 🔶:** apareceu pedido de senha? Quantos? (esperado: um só, no início, e só se houver passo de root). Flatpak por usuário funcionou dentro do helper (`runuser`)?
16. **Faça:** volte ao Início. **Esperado:** o anel e o chip "Já instalado" refletem o que foi feito.
17. **Faça:** **Modo avançado → Aplicativos →** Pinta → **Desfazer**. **Esperado:** pede confirmação; remove (`flatpak list --user` sem Pinta).

## 5. Plano com root e acompanhamento 📸

18. **Faça:** card **Seu Fedora hoje** → **Ver resumo** (abre mesmo com tudo pronto) → **Resolver o que falta** → revise → **Aplicar plano**.
    **Esperado:** **uma** janela de senha (polkit) no começo; depois nenhuma outra. Itens: RPM Fusion, Flathub, codecs, idioma pt-BR, Firefox, VLC.
    **Anote 🔶:** quantas senhas; mensagem do polkit; tempo; se `ffmpeg` foi trocado (`rpm -q ffmpeg`).
19. **Durante a execução:** clique **Parar após este passo**. **Esperado:** para ao fim do passo atual e mostra "o que mudou até agora". Reaplique o plano para concluir.
20. **Faça:** inicie outro plano e **feche a janela** no meio; abra o FAP de novo.
    **Esperado:** faixa "execução em andamento" → **Acompanhar** reata ao progresso.
    **Anote:** o que acontece com o processo ao fechar a janela (ele continua? veja `ps aux | grep -E "dnf|fap"`).
21. **Faça (cancelar senha):** inicie um plano com root e **cancele** a janela de senha.
    **Esperado:** mensagem "Autorização cancelada ou negada." e nada alterado.
22. **Faça (falha):** desligue a rede da VM (`nmcli networking off`), aplique um plano com um app RPM, com **Se um passo falhar = Parar**; depois repita com **Pular**.
    **Esperado:** "Parar" interrompe no primeiro erro; "Pular" segue e lista no resumo o que falhou. Ligue a rede de volta (`nmcli networking on`).
23. **Faça:** com tudo aplicado, volte ao Início → **Resolver o que falta** deve sumir (anel 3/3).

## 6. Prévia de remoção 🔶

24. **Faça:** Avançado → Base → **RPM Fusion → Desfazer**.
    **Esperado:** modal de confirmação com a prévia e a caixa "Entendo…" antes de liberar o botão. Mostra "Também sai: …" **ou** a nota "não foi possível calcular o que mais sai".
    **Anote (importante):** qual dos dois apareceu. Se foi o segundo, rode `dnf remove --assumeno rpmfusion-free-release` e **cole a saída completa** (preciso do formato real do dnf5 para ajustar o leitor).
25. **Cancele** (não remova) — ou remova e reaplique se quiser testar o desfazer inteiro.

## 7. Ajustes de sistema (um por um)

26. **Memória virtual para jogos:** aplicar → `sysctl vm.max_map_count` = 2147483642 → desfazer → arquivo `/etc/sysctl.d/99-fap-vm-max-map-count.conf` some.
27. **TCP BBR:** aplicar → `sysctl net.ipv4.tcp_congestion_control` = bbr → desfazer.
28. **Downloads mais rápidos no DNF:** aplicar (pede um número) → `grep -E "max_parallel|fastestmirror" /etc/dnf/dnf.conf`. Teste valores inválidos (0, 21, `abc`): **devem ser recusados**. Este item não tem desfazer (por desenho): anote se isso incomoda.
29. **Relógio dual-boot:** aplicar → `timedatectl | grep "RTC in local"` → desfazer.
30. **Idioma pt-BR:** aplicar numa conta em inglês → reiniciar → conferir. Sem desfazer.
31. **Limpeza (cache e órfãos):** aplicar → confira se removeu algo útil (`dnf history`).
32. **Remover kernel antigo:** só com 2+ kernels (`sudo dnf upgrade kernel` antes). Tente remover o **em uso** (`uname -r`): **deve recusar**. Remova um antigo: deve funcionar.

### ZRAM com zstd 🔶📸 (item novo)

33. **Antes de aplicar, anote o estado de fábrica:**
    `zramctl; cat /sys/block/zram0/comp_algorithm; sysctl vm.swappiness vm.page-cluster; swapon --show; ls /etc/systemd/zram-generator.conf* /usr/lib/systemd/zram-generator.conf*; cat /usr/lib/systemd/zram-generator.conf`
    **Anote:** o algoritmo padrão (o guia diz `lz4-rle`; as fontes indicam outro) e o `zram-size` padrão.
34. **Faça:** Avançado → Ajustes → **ZRAM com zstd** → **Prévia**.
    **Esperado (VM de 8 GB):** `zram-size = ram`, `compression-algorithm = zstd`, `vm.swappiness = 160`, `vm.page-cluster = 0`, `watermark_boost_factor = 0`, `watermark_scale_factor = 125`. (Perfil muda com a RAM: ≤6 GiB→180, ≤12→160, ≤24→150, ≤48→130, acima→100.)
35. **Faça:** aplicar → **reiniciar** → repita os comandos do passo 33.
    **Esperado:** `zramctl` mostra `zstd` e `[SWAP]`; swappiness 160; page-cluster 0. `cat /etc/systemd/zram-generator.conf.d/99-fap-zram.conf` existe e o arquivo do sistema (se havia) ficou intacto.
    **Anote 🔶:** o drop-in foi lido? swappiness > 100 foi aceito?
36. **Faça:** mude a RAM da VM para 16 GB (e depois 4 GB), reinicie, abra a Prévia de novo. **Esperado:** perfil muda (16 GB → `ram / 2` e 150).
37. **Faça:** aplicar → desfazer → reiniciar. **Esperado:** volta ao estado anotado no passo 33.
38. **Faça:** Avançado → Diagnóstico → **Estado do ZRAM** → Atualizar. **Esperado:** mostra o `zramctl`, algoritmo e valores.

## 8. Plano Jogos 📸

39. **Faça:** cartão **Jogos**. **Esperado:** ~19 itens em 4 fases, **inclui "ZRAM com zstd"** em Ajustes. Na VM o driver de GPU pode não aparecer (sem GPU real); anote o que aparece.
40. **Aplique tudo.** **Confira:** `rpm -q steam wine gamemode mangohud gamescope`; `flatpak list --user` (Heroic, Lutris, Bottles, ProtonUp-Qt); `id` (precisa de novo login para o grupo `input`); `lsmod | grep ntsync` (o NTSYNC exige kernel ≥ 6.14; Fedora 43 tem).
    **Anote 🔶:** erros no NTSYNC (o nome do pacote `ntsync-autoload` veio do FAP 1 e não foi conferido); tempo total; downloads travados.
41. **Desfaça** alguns itens (Steam, Wine) e confira que o que não tem desfazer está desabilitado e explicado.

## 9. Exportar, importar, salvar e linha de comando

42. **Faça:** num plano, **Salvar plano** → nome. Início → "Planos salvos" mostra o plano; abra-o; apague-o.
43. **Faça:** **JSON** e **.sh**. **Esperado:** mensagem com o caminho em `~/Downloads`; clicar de novo não sobrescreve (cria `-1`). `bash -n ~/Downloads/fap-plano-*.sh` sem erro; leia o `.sh`: `sudo` só nos comandos de root.
44. **Faça (importar) 🔶:** Início → **Importar plano** → escolha o JSON pelo seletor de arquivo e também pelo colar-texto, se existir.
    **Anote:** o seletor de arquivo abre dentro do container WebKit? (era risco conhecido). Importe um JSON adulterado (id inexistente, `"itens":[]`): deve recusar com mensagem.
45. **CLI:** `fap perfis` · `fap previa jogos` · `fap exportar-sh jogos | head` · `fap aplicar ~/Downloads/fap-plano-*.json` (deve dizer "Nada foi executado…") · com `--sim` executa · `fap desfazer <plano.json> --sim` · `--pular-falhas`.

## 10. Modo avançado

46. Busca global (`steam`, `zram`, `kernel`), as 12 sessões (ordem: Primeiros passos, Codecs, Secure Boot, EAC, Placas de vídeo, Dispositivos, Desempenho, Casa e escritório, Aplicativos Recomendados, Jogos, Diagnóstico, Sobre), o ⓘ de cada item (o que instala / como desfazer), itens de hardware ausente (aparecem com o aviso "Hardware não detectado"), e a ordem/clareza dos nomes.
47. **Diagnóstico:** abra Painel do sistema, Processos, Armazenamento, Erros recentes, Verificar aceleração (`vainfo` pode não existir), SELinux, Versão, Secure Boot, Estado dos ajustes. **Anote** consultas vazias ou erradas.
48. **Sobre o FAP:** cartão "FAP série 1 (descontinuada)" com os botões **Abrir** e **Baixar o backup da série 1**, e comandos de manutenção corretos.

49. **Montar plano com tudo** 🔶: adicione itens já instalados e hardware ausente; exporte `.sh` e confira que estão lá. Inclua "Remover um kernel" e escolha o kernel no painel.
50. **Seleção no avançado** 🔶: marque 3 itens (um que pede reinício), aplique; reinicie; volte ao avançado e confirme que a seleção continua. Tente trocar de tela durante a execução: deve avisar e não sair.
51. **Flathub duplicado** 🔶 (PC com "flathub (usuário)" e "flathub"): rode "Corrigir Flathub duplicado"; `flatpak remotes --show-details` deve listar só o de sistema e os apps continuam abrindo.
52. **Remover repositório Flatpak do Fedora** 🔶: com os remotos presentes remove os dois; sem eles, o botão fica desabilitado.
53. **NVIDIA** 🔶 (máquina real): o FAP mostra o modelo e o pacote escolhido; após aplicar, o PC reinicia em até 10 min; depois o passo a passo mostra módulo carregado e libera VA-API/variáveis.
54. **Recriar entrada de recuperação** 🔶: rode, reinicie e escolha a entrada "rescue" no GRUB; ela deve iniciar com o kernel que estava em uso.
55. **Kernels:** a lista mostra todos; o em uso aparece desabilitado.

56. **Cartões da tela inicial** 🔶: Secure Boot (desligado / ligado sem chave / chave não cadastrada / ok), Placa de vídeo (NVIDIA: passo atual; AMD/Intel: driver aberto) e o alerta de Flathub duplicado (só com dois remotos). Cada toque leva à sessão certa.

57. **Terra + RPM Fusion** 🔶: monte um plano com RPM Fusion, Terra e Terra Extras: não pode haver aviso de conflito. Depois de aplicar, `dnf repolist --all` e `dnf config-manager` devem mostrar `priority=150` em terra, terra-extras, terra-mesa, terra-nvidia e terra-multimedia; `dnf install` de um pacote que exista também no Fedora/RPM Fusion deve vir de lá.
58. **Atalhos de streaming** 🔶: aplique "Netflix" e "YouTube" em GNOME, KDE e XFCE: o atalho aparece no menu e abre em janela própria (Chrome/Brave/Edge/Vivaldi/Opera; Firefox como alternativa). Confirme se o logo do serviço aparece no menu (é baixado do site do serviço; sem rede usa um ícone genérico), se o vídeo protegido toca, e desfaça.
59. **Plano Virtualização:** aparece o aviso da BIOS; VirtualBox vem desmarcado (recomendado: QEMU/KVM); marcando os dois não há bloqueio, só aviso. Nenhum outro plano traz QEMU/KVM ou VirtualBox.
60. **Itens opcionais:** em Casa e escritório e em Jogos, só os itens recomendados vêm marcados; navegadores extras, mensageiros, emuladores etc. vêm desmarcados e dá para marcá-los.

## 11. EAC Linux v2 🔶📸 (VM com UEFI + Secure Boot + TPM)

49. **Faça:** Início → **EAC Linux v2** (o cartão lateral, o card "Jogos competitivos (EAC v2)" e Avançado → EAC devem abrir a **mesma** tela). Anote o resultado de cada um dos 8 requisitos. Compare com a checagem manual:

| Requisito | Comando manual | Passa quando |
|---|---|---|
| Secure Boot | `mokutil --sb-state` | enabled |
| TPM 2.0 | `cat /sys/class/tpm/tpm0/tpm_version_major` | 2 |
| Lockdown | `cat /sys/kernel/security/lockdown` | `[integrity]` |
| BPF LSM | `cat /sys/kernel/security/lsm` | contém `bpf` |
| kexec | `cat /proc/sys/kernel/kexec_load_disabled` | 1 |
| IOMMU | `ls /sys/kernel/iommu_groups; cat /proc/cmdline` | grupos existem e sem `iommu=pt` |

    **Anote:** qualquer divergência entre a tela e o comando; o que o Fedora já traz por padrão (lockdown? BPF?).
50. **Módulos externos:** a lista deve mostrar só módulos fora da árvore (`lsmod`). Instale algo externo (ex.: `OBS câmera virtual` = v4l2loopback) e veja se aparece com o assinante.
51. **kexec (agora dentro da entrada) 🔶:** o cartão "Ajustes do FAP para o EAC" tem um só ajuste, a entrada de boot separada. Ele inclui `sysctl.kernel.kexec_load_disabled=1`. Depois de iniciar **pela entrada Fedora-EAC**, `cat /proc/sys/kernel/kexec_load_disabled` = 1, e iniciando pelo boot normal continua 0. **Se uma versão anterior do FAP tinha aplicado o arquivo antigo** (`/etc/sysctl.d/99-fap-eac.conf`), a tela mostra o ajuste "antigo" para desfazer.
52. **Corrigir — entrada de boot separada 🔶📸:** aplique `EAC: entrada de boot separada`.
    **Confira:** `sudo grubby --info=ALL | grep -B2 -A8 EAC` (os argumentos devem ser `lockdown=integrity`, `iommu.passthrough=0`, `sysctl.kernel.kexec_load_disabled=1` e, na Intel, `intel_iommu=on`; **sem** `lsm=` se o BPF já estiver ativo; sem parâmetro de IOMMU extra na AMD; compare com o guia do easy.ac); `sudo grubby --default-title` (o boot **padrão não deve mudar**); reinicie e veja "Fedora-EAC" no menu (se o menu estiver oculto, segure Shift/Esc).
    Inicie **pela entrada Fedora-EAC** e rode: `cat /proc/cmdline`, `cat /sys/kernel/security/lockdown`, `cat /sys/kernel/security/lsm`. **Esperado:** `lockdown=integrity`, `bpf` no lsm, `iommu.passthrough=0` (e `intel_iommu=on` na Intel) e `kexec_load_disabled` = 1.
    **Anote 🔶:** a entrada foi criada? o boot normal ficou intacto? a VM bootou?
53. **Atualização de kernel 🔶:** com a entrada criada, rode `sudo dnf upgrade kernel-core` (ou instale um kernel mais novo) e veja `grubby --info=ALL`. **Anote:** a entrada "Fedora-EAC" é recriada/atualizada para o kernel novo? (hipótese: **não**, e a tela deve avisar que é preciso reaplicar).
54. **Desfazer 🔶:** com a entrada e o kexec aplicados, clique **Desfazer tudo do EAC** e leia a explicação ("o que será removido / o que não muda"). **Confira:** `grubby --info=ALL` sem "Fedora-EAC"; `/etc/sysctl.d/99-fap-eac.conf` ausente; `kexec_load_disabled` continua 1 **até reiniciar** (esperado). Sem nada aplicado, o botão fica desabilitado. **Anote 🔶:** o FAP reconhece a entrada pelo arquivo em `/boot/loader/entries` mesmo sem ter iniciado por ela? Confira também que existia `/var/lib/fap/eac-entrada-boot` depois de aplicar e que sumiu depois de desfazer.
55. Leia os textos de aviso: devem deixar claro que **não é garantia**.

## 12. Segurança (rápido)

56. Sem token: `curl -s -X POST http://127.0.0.1:3000/api/executar -H 'content-type: application/json' -d '{"ids":["steam"],"acao":"aplicar"}'` → **403**.
57. Host falso: `curl -s -H 'Host: evil.example' http://127.0.0.1:3000/api/itens` → **403**.
58. Texto de comando: com o token (veja o corpo de `/api/sessao`): `curl … -H "x-fap-token: <token>" -d '{"ids":["rm -rf /"],"acao":"aplicar"}'` → **400** "Item desconhecido".
59. `ls -l /usr/lib/fap` e `/usr/libexec/fap-helper`: dono **root**, sem escrita para outros.

## 13. Atualizar e desinstalar

60. `/usr/lib/fap/install.sh --update` (com o instalador local no lugar) → continua funcionando; preferências mantidas.
61. `/usr/lib/fap/install.sh --uninstall` → app some do menu; `ls /usr/lib/fap` não existe; **pacotes/ajustes aplicados ficam** (confira `rpm -q steam`).
60a. **Atualizar pelo FAP 🔶:** só testável depois que existir uma release `v2.x.x` maior que a instalada (ex.: publique `v2.0.1` de teste). Abra o FAP → aviso azul "Nova versão do FAP: 2.0.1" na tela inicial → **Ver novidades e atualizar** → leia as notas → **Atualizar agora**. **Esperado:** uma senha (polkit); mensagem "FAP atualizado… abra de novo"; ao abrir, o cabeçalho mostra a versão nova e seus planos salvos continuam. Em Sobre o FAP: **Verificar agora** mostra "versão mais recente" quando está em dia; desligue "Verificar ao abrir" e reabra: o aviso não aparece sozinho.
61a. **Hardware e Secure Boot 🔶📸:** Avançado → **Hardware e drivers**: só aparecem itens do seu hardware (ex.: sem "Broadcom wl"); ligue **Mostrar tudo** e confira que aparecem todos. Na aba **Secure Boot**: veja o estado (ligado/chave criada/cadastrada). Se o Secure Boot estiver ligado: **Criar a chave** (confira `ls /etc/pki/akmods/certs/public_key.der`) → **Cadastrar a chave** com senha provisória → `mokutil --list-new` deve mostrar a chave → reinicie, na tela azul: Enroll MOK → Continue → Yes → senha → Reboot → volte e **Atualizar** (passo 3 feito; `mokutil --test-key /etc/pki/akmods/certs/public_key.der` = "already enrolled"). **Anote 🔶:** o `mokutil --import --hash-file` aceitou o hash do openssl? A tela azul pediu a senha inteira? Em seguida instale o driver NVIDIA (se tiver NVIDIA) e confira `modinfo -F version nvidia` e `nvidia-smi`.
61b. **Pelo botão do FAP 🔶:** Avançado → Sobre o FAP → **Desinstalar o FAP…** → leia os avisos, marque "Entendo" (e, se quiser testar, "Apagar também minhas preferências") → **Desinstalar agora**. **Esperado:** uma senha (polkit); mensagem "FAP desinstalado"; `ls /usr/lib/fap /usr/bin/fap /usr/share/applications/fap.desktop` não existem; o atalho some do menu; `~/.local/state/fap` some só se marcou apagar. Teste também cancelar a senha: deve mostrar "Autorização cancelada ou negada." e nada ser removido.
62. **Em vez do passo 61**, numa segunda rodada: `/usr/lib/fap/scripts/fap-cleanup.sh --tudo` → remove o app **e** apaga `~/.local/state/fap` (preferências, planos salvos, histórico).
63. Reinstale do zero → tudo volta a funcionar.

## 14. Fedora Atomic (2ª VM)

64. Rode `./install.sh` → **recusa** com a mensagem sobre Atomic.

---

## 15. Rodada de ajustes de planos e EAC (passos 65–70)

65. **Rótulo dos webapps 📸:** Entretenimento → os atalhos (Netflix etc.) mostram "Atalho web" ou "Use Chrome ou similar (DRM)", nunca `avisos_curto...`.
66. **Hardware já aplicado fora dos planos:** num computador AMD/Intel com driver de vídeo já instalado, abra Jogos ou Entretenimento. **Esperado:** o item de driver não aparece e há um aviso "N itens do hardware deste computador já estão aplicados". Em Avançado → Placas de vídeo ele continua visível; em Montar meu plano aparece como opcional.
67. **Faixa de orientação:** todo plano pronto abre com "Este plano é um ponto de partida", e os botões levam a Montar meu plano e ao Modo avançado.
68. **Ajustes opcionais 📸:** em Design, Produção, Virtualização e Desenvolvimento, os ajustes (ZRAM, memória virtual, DNF, BBR, limpeza) aparecem na fase Ajustes **desmarcados**; marque um e confira a prévia.
69. **EAC unificado 📸:** a tela do EAC mostra requisitos, "Ajustes do FAP" e módulos, e **abaixo dos requisitos** um cartão "Fedora pronto? Veja a sessão de Jogos" cujo botão abre Avançado → Jogos. Não há apps de jogo nesta tela.
70. **Avançado → EAC:** só um cartão com o botão "Abrir o EAC Linux v2"; os ajustes do EAC não aparecem na lista nem na busca.

## 16. FAP série 1 (descontinuada)

72. **Sem série 1 📸:** com o FAP 2.0 e nenhuma pasta da série 1, abra **Sobre o FAP → Abrir** (cartão da série 1). **Esperado:** "Não encontramos o FAP série 1…", botão do backup, e **nenhum** aviso na tela inicial.
73. **Com série 1 🔶:** com a série 1 de verdade instalada (de preferência 1.6.2, pelo instalador antigo) instale o FAP 2.0 com `FAP_IGNORAR_SERIE1=1 ./install.sh` e abra. **Esperado:** na tela inicial aparece o aviso "O FAP série 1 (1.6.2) ainda está instalado…". **Anote** se a versão apareceu certa.
74. **Remover 🔶:** **Ver o que fazer** → confira a lista ("Ver o que foi encontrado") → **Remover o FAP série 1** → marque "Entendi" → **Remover agora**. **Esperado:** sem pedir senha; some `~/.local/share/fedora-advantage-panel`, os atalhos "fap-container*.desktop", o link `~/.local/bin/fap`, o ícone e `~/.cache/fap-container`. **Continuam:** o FAP 2.0 funcionando, `/etc/sysctl.d/99-fap-*`, `~/.config/environment.d/99-fap-*`, `~/Downloads/fap` e os pacotes. Abra um terminal novo: `fap` abre o FAP 2.0.
75. **Série 1 rodando 🔶:** com a janela da série 1 aberta, remova. **Esperado:** a janela antiga fecha e a porta 3000 fica livre (`ss -ltn | grep 3000`).
76. **Backup:** clique em **Baixar o backup da série 1**. **Esperado:** abre no navegador padrão a página `github.com/vitaotub/gitdovitao/blob/main/FAP 1.6.2-BACKUP` com o link do Google Drive.

77. **Secure Boot, passo 2 🔶:** em Avançado → Secure Boot, clique em **Criar a chave** (passo 1) e aguarde terminar. **Esperado:** ao voltar, o passo 1 fica "Feito" e o botão **Cadastrar a chave** do passo 2 fica habilitado. **Se continuar desabilitado:** aparece o texto amarelo explicando o motivo; clique em **Atualizar** e anote a saída de `ls -l /etc/pki/akmods/certs/` e de `mokutil --sb-state`.

78. **Secure Boot, depois do reinício 🔶:** cadastre a chave (passo 2), reinicie, conclua a tela azul (Enroll MOK) e volte ao FAP. **Esperado:** o passo 2 fica "Feito" e a tela inicial mostra "chave cadastrada". **Se aparecer "verificar chave":** clique em **Verificar agora** (pede a senha) e abra "O que o FAP leu (para diagnóstico)"; **anote** as 4 linhas. Confirme também com `mokutil --test-key /etc/pki/akmods/certs/public_key.der` e `ls -l /etc/pki/akmods/certs/`.

## Para testar depois, em máquina real
- **Drivers de GPU:** AMD (Mesa/VA-API/CoreCtrl/LACT/overclock), Intel (driver moderno × legado), **NVIDIA** (akmods + Secure Boot + MOK; o item mais arriscado), e o chip "GPU" da tela inicial.
- **Periféricos:** firmwares Wi-Fi/Bluetooth, Realtek r8168, Broadcom wl, Razer (OpenRazer), Xbox sem fio (xpadneo), grupo `input` e regras de controles.
- **EAC de verdade:** boot pela entrada Fedora-EAC, Epic Games Launcher for Linux, Fortnite (piloto). Nenhum jogo está confirmado.
- **Virtualização:** QEMU/KVM × VirtualBox (o conflito deve ser avisado).

---

## O que anotar

**Modelo para cada problema** (copie e preencha):
```
Passo: nº e título
Esperado:
Obtido:
Print ou texto da tela:
Log (arquivo/trecho):
Gravidade: bloqueia / atrapalha / detalhe
```

**Categorias de anotação** (separe, porque tratam coisas diferentes):
1. **Bugs** — algo que quebra, trava, erra o resultado ou deixa o sistema diferente do prometido.
2. **Hipóteses** — para cada 🔶, marque ✅ funcionou / ❌ falhou / ⚠️ funcionou com ressalva, e **cole a saída real** (principalmente `dnf5`, `grubby`, `zramctl`).
3. **Clareza** — textos confusos, termos técnicos demais, avisos que assustam sem necessidade ou que faltam, botões que não ficaram óbvios.
4. **Fluxo** — passos a mais, confirmação demais ou de menos, o que você esperava achar e não achou.
5. **Conteúdo** — apps ou ajustes que faltam, que sobram, que deveriam estar em outro plano ou fora de todos; nomes de planos.
6. **Visual** — tema claro/escuro, alinhamento, tamanho de letra, janela pequena, ícones.
7. **Desempenho** — janela lenta para abrir, detecção demorada, execução que parece travada sem feedback.
8. **Segurança/confiança** — algo que pediu permissão sem você entender o porquê, ou fez algo que você não viu na prévia.

**Decisões que dependem de você** (anote sua opinião depois de usar):
- O ZRAM deve ficar também em outros planos (Áudio e vídeo? Desenvolvimento?) ou só em Jogos?
- Itens sem desfazer (codecs, firmwares, velocidade do DNF, idioma): aceitar assim ou precisam de reverter?
- O card "Jogos competitivos (EAC v2)" deve continuar na grade (é só um atalho para a tela do EAC) enquanto nenhum jogo é confirmado?
- Quais itens devem ficar **só** no Modo avançado?
- Os nomes dos 8 planos e das fases (Fundação, Drivers e firmware, Aplicativos, Ajustes).

## 17. Rodada de correções e recursos (passos 79–88)
79. **Parar 🔶:** selecione 3 programas pequenos (Flatpak e RPM), aplique e clique **Parar após este passo** durante o primeiro. **Esperado:** aparece "Pedido recebido…", o item em andamento termina e **nenhum outro começa**; o resumo mostra os restantes como não executados. **Se continuar instalando:** anote `~/.local/state/fap/execucoes/*.json` e se `ls /run/user/$UID/fap-parar-*` aparece durante a execução.
80. **Chaves em popup 📸🔶:** com várias chaves MOK (VMware, Ventoy…), abra o EAC. **Esperado:** a mensagem mostra só o número de chaves e **Ver as chaves**; o popup lista nomes sem repetição, com `×N` nos repetidos; fechar e navegar para outra tela fecha o popup.
81. **Epic sem ruído 🔶:** reaplique o Epic Games Launcher. **Esperado:** sem barra de progresso do curl e sem `head: cannot open … .DirIcon`; ícone da Epic (ou genérico).
82. **Atualizações a cada 15 dias, GNOME 🔶:** aplique "Avisar de atualizações só de tempos em tempos" escolhendo 15 dias no menu. **Confira:** `systemctl --user list-timers | grep fap`, `cat ~/.config/fap/intervalo-atualizacoes` (1296000) e `gsettings get org.gnome.software download-updates-notify` (false). Rode `~/.local/bin/fap-avisar-atualizacoes` com atualizações pendentes e veja a notificação (e que a segunda execução não notifica de novo).
83. **Atualizações, KDE 🔶:** aplique 5 dias (menu). **Confira:** `kreadconfig6 --file PlasmaDiscoverUpdates --group Global --key RequiredNotificationInterval` (432000) e que **não** existe o timer do FAP. Anote se o Discover respeitou o intervalo sem reiniciar o PC (ou se foi preciso sair da sessão).
84. **Atualizações, XFCE/Cinnamon/MATE 🔶:** com `dnfdragora-updater` instalado, aplique 5 dias. **Confira:** `grep update_interval ~/.config/dnfdragora.yaml` (7200), que **não** existe o timer do FAP e que, depois de sair e entrar na sessão, o aviso respeita o intervalo. Desfazer deve devolver o arquivo como estava. Sem o `dnfdragora-updater`, vale o aviso próprio (como no 82).
85. **Desfazer o aviso 🔶:** use **Desfazer** no mesmo item (não existe mais item separado "voltar ao padrão"). **Esperado:** timer, arquivos do FAP e a chave do KDE/GNOME removidos/resetados; o item volta a "Não aplicado".

86. **Chave sem senha 🔶:** com a chave MOK já cadastrada, abra o FAP (tela inicial, Secure Boot e Placas de vídeo). **Esperado:** **nenhum** pedido de senha; o Secure Boot aparece como cadastrado. A chave só conta se o nome dela tiver o nome do computador (`hostname`) ou for "akmods local signing CA". Se aparecer "não verificado", anote `mokutil --list-enrolled | grep -i Subject` e o texto de "O que o FAP leu".
87. **Driver NVIDIA até o reinício 🔶:** aplique o driver. **Esperado:** a tela segue em execução durante a compilação (2 a 10 min), termina com sucesso, mostra o aviso de reinício em 10 minutos com contagem e **não** mostra "falhou". Sem "Trocando o driver NVIDIA" no log da primeira instalação.
88. **VA-API depois do driver 🔶:** com o driver instalado e o PC reiniciado, aplique "Tradutor VA-API". **Esperado:** só o VA-API (e as variáveis, se marcadas) entra; **o driver NVIDIA não é reinstalado** (o plano não lista o driver, e o log não mostra remoção de pacotes NVIDIA).
89. **Entrada Fedora-EAC reconhecida 🔶:** aplique "EAC: entrada de boot separada", reinicie e entre por **Fedora-EAC**. Abra o FAP → EAC. **Esperado:** o ajuste aparece como aplicado e **Desfazer tudo** está disponível. Depois inicie pela entrada normal: deve continuar aplicado. Anote se `ls /boot/loader/entries` funciona sem sudo no seu PC.
90. **Fontes Microsoft já instaladas 🔶:** com as fontes instaladas (pelo FAP ou à mão), abra Codecs e fontes. **Esperado:** instalar bloqueado, desfazer liberado. Remova uma família e confira que volta a "Não aplicado".
91. **"Este boot" 🔶:** na tela do EAC, iniciando pela entrada Fedora-EAC deve aparecer o selo "Iniciado pela entrada Fedora-EAC"; iniciando pela normal, "Entrada normal do Fedora". Abra **Ver parâmetros deste boot** nos dois casos e confira com `cat /proc/cmdline`, `cat /sys/kernel/security/lockdown` e `cat /proc/sys/kernel/kexec_load_disabled`.
92. **Fontes Microsoft, instalação 🔶:** com as fontes ausentes, instale pelo FAP; depois `fc-list | grep -ci arial` e `ls /usr/share/fonts/msttcore`. Feche e reabra o FAP: o botão de instalar deve ficar bloqueado. Desfazer deve remover e liberar de novo. **Se ficar habilitado, envie `fc-list : family | grep -iE 'arial|times|verdana'`.**
93. **Relógio dual-boot 🔶:** aplique; `timedatectl | grep RTC` deve mostrar "local time" e o item aparece como aplicado. Desfazer volta a UTC.
94. **Entrada Fedora-EAC criada à mão 🔶:** com a entrada já existente e o boot normal, abra o EAC: deve aparecer "Não deu para verificar" e o botão **Verificar a entrada de boot**. Clique, digite a senha: passa a "Já instalado". Reabra o FAP (sem senha): continua. Depois use **Remover a entrada Fedora-EAC**, reinicie e confira que ela sumiu do menu do GRUB (`sudo grubby --info=ALL | grep title`).
95. **Tela de execução 🔶:** aplique qualquer item e confira que nenhum texto solto "false" aparece abaixo de "Parar após este passo".
96. **Desfazer em lote 🔶:** com 3 ou 4 itens aplicados (ex.: aviso de atualizações, fontes Microsoft, entrada Fedora-EAC, ZRAM), ligue **Selecionar para desfazer**, marque-os e clique em **Desfazer N itens**. **Esperado:** prévia com os comandos de cada um, uma única senha, e cada item volta a "Não aplicado" sem resíduos (arquivos em `/etc/...`, entrada do GRUB, pastas de fontes). Teste também desfazer o driver NVIDIA junto com o tradutor VA-API: o tradutor deve sair primeiro.
97. **OpenShot AppImage 🔶:** instale **OpenShot**. **Esperado:** o log mostra a versão descoberta (ex.: v4.3.0), existe `~/Applications/OpenShot.AppImage` executável, o atalho aparece no menu e o programa abre. Feche o FAP, reabra: botão de instalar bloqueado. **Desfazer:** conferir que sumiram o AppImage, o atalho, o ícone e `~/.openshot_qt`, e que um projeto salvo em Documentos continua lá. Teste também com o OpenShot aberto: ele deve fechar antes de remover.
98. **Notebook ASUS ROG/TUF 🔶 (só com o hardware):** agora na sessão **Notebooks** (área "ASUS ROG / TUF"; veja o passo 99), não mais em Placas de vídeo. Nela, devem aparecer **asusctl** e **ROG Control Center** habilitados (em outro computador, ficam desabilitados com "hardware não detectado"). Instale o ROG Control Center: o plano deve incluir o Terra e o asusctl antes. Reinicie e confira `systemctl status asusd` e `asusctl -v`; abra o ROG Control Center. Confirme que `tuned`/`power-profiles-daemon` não foram alterados. Desfazer em lote dos dois: a interface sai antes do asusctl. Em computador que não é ASUS, `cat /sys/class/dmi/id/sys_vendor` não deve mostrar ASUS e os itens não aparecem.
99. **Sessão Notebooks 📸:** Avançado → **Notebooks**. **Esperado:** todas as áreas aparecem (ASUS, Surface, TUXEDO, Razer, Legion, ThinkPad, System76, Acer, MSI, MacBook, Slimbook, Qualquer notebook). Só a do seu notebook tem o selo "É o seu notebook" e botões habilitados; as outras ficam apagadas, com o selo "Não é o seu notebook" e os itens desabilitados. Áreas sem item (Legion, ThinkPad etc.) explicam por que o FAP não instala. Em desktop: nenhuma área habilitada e o aviso "não foi identificado". Em Placas de vídeo não deve mais haver seção ASUS.
100. **Plano Notebooks na tela inicial 🔶:** o 9º cartão da grade é "Notebooks". Em um notebook ASUS/Surface/TUXEDO/Razer ele abre o plano só com os itens do seu modelo; em outro computador mostra um aviso e leva à sessão Notebooks. **Surface 🔶 (só com o hardware):** instalar o kernel-surface troca o kernel padrão; confira no GRUB que o kernel normal continua na lista. Com Secure Boot ligado, o FAP instala antes o pacote **surface-secureboot** (ou use o item "Secure Boot do Surface" sozinho): ao reiniciar deve aparecer a tela azul do MOK; escolha Enroll MOK, Continue e a senha "surface"; depois `uname -r` deve conter "surface". Com Secure Boot desligado esse pacote não deve ser instalado. **TUXEDO 🔶:** confira se `rpm.tuxedocomputers.com` tem pacotes para o seu Fedora; se não, o DNF deve só ignorar o repositório (`skip_if_unavailable=1`).
101. **Jogos competitivos fora da grade:** a grade da tela inicial não tem mais "Jogos competitivos (EAC v2)". Abra o plano **Jogos**: no topo há um cartão com o botão "Abrir a tela do EAC v2", que leva à tela do EAC. O cartão lateral "EAC Linux v2" continua.
102. **Visual 📸:** OpenShot e Epic Games Launcher (Aplicativos/Jogos) aparecem sem descrição na linha, como os outros apps; o Epic se chama só "Epic Games Launcher". "Seu Fedora hoje" não lista mais o VLC (6 itens em vez de 7). **Tema claro:** fundo cinza-azulado, cards com borda e sombra, e a área de log escura (estilo terminal), bem distinta do resto.
103. **RPM Fusion e Flathub já prontos 🔶:** com os dois repositórios completos (RPM Fusion livre **e** não-livre, Flathub no sistema), abra um plano pronto: eles não aparecem na lista (o aviso azul diz quantos itens já estão aplicados) e o log da execução não roda os comandos deles. Com só o RPM Fusion livre instalado, o FAP deve continuar oferecendo o RPM Fusion para completar. Planos montados, salvos e importados continuam mostrando tudo.

## Logs para juntar se algo falhar
```
~/.local/state/fap/servidor.log          # servidor do FAP
~/.local/state/fap/execucoes/*.json      # histórico detalhado de cada execução
~/.local/state/fap/preferencias.json
journalctl -b -p warning --no-pager | tail -200
journalctl -b -u polkit --no-pager | tail -50
dnf history | head -20
cat /etc/os-release; uname -r; rpm -q nodejs webkit2gtk4.1
```
70b. **Entrada feita por você 🔶:** crie à mão uma entrada de teste com o mesmo título (`sudo grubby --add-kernel=/boot/vmlinuz-$(uname -r) --copy-default --title=Fedora-EAC --initrd=/boot/initramfs-$(uname -r).img`) **sem** aplicar pelo FAP e abra a tela do EAC. **Esperado:** a linha "EAC: entrada de boot separada" aparece como **Já instalado**, **Aplicar** não é oferecido e **Desfazer tudo do EAC** fica habilitado. Ao confirmar, `sudo grubby --info=ALL` deixa de listar "Fedora-EAC" e **as demais entradas e kernels continuam**. **Se não detectar:** anote o conteúdo de `ls /boot/loader/entries` e de `grep -H ^title /boot/loader/entries/*.conf`.
71. **Epic Games Launcher 📸🔶:** Avançado → Jogos → **Epic Games Launcher** (instala o FUSE 2 antes, se faltar). **Confira:** `~/Applications/EpicGamesLauncher-x86_64.AppImage` existe e é executável; o atalho "Epic Games Launcher" aparece no menu do GNOME/KDE e abre; o ícone é o da Epic (ou genérico). **Anote:** o login abriu o navegador? Se não, qual o ambiente (GNOME/KDE, Wayland/X11)? Depois **Desfazer** e confira que o AppImage, o atalho e o ícone sumiram, e que sua pasta de jogos não foi tocada.
104. **Fontes Microsoft, clássicas e Aptos 🔶:** em Codecs e fontes, instale **Fontes Microsoft (clássicas e Aptos)** no Fedora 45. **Esperado:** o aviso explica clássicas e Aptos; o Terra é adicionado como dependência; o log diz "Fontes clássicas pelo repositório Terra: ms-core… cleartype…" (confira `rpm -qa 'ms-core*' cleartype`) e "Aptos instalada em /usr/share/fonts/microsoft-aptos"; `fc-list | grep -iE 'arial|aptos|carlito|caladea'` mostra tudo (Calibri e Cambria originais não existem; Carlito e Caladea as substituem). Desfazer mantém Carlito e Caladea. Se o Terra não tiver os pacotes, o log diz que usa o mscorefonts2 (plano B). Desfazer remove pacotes e pastas.
105. **Tela de execução, só o nome sob a barra 📸:** aplique 2 ou mais itens (modo avançado). **Esperado:** sob a barra de progresso aparece só o nome do item em andamento; comandos (linhas que começam com `$`), saídas e avisos aparecem apenas na área de log, no fim da tela.
106. **Colaboradores 📸:** Avançado → Sobre o FAP. **Esperado:** FGC e **Paulinho Soares** (foto, "Testes e relatos de bugs", link do Telegram @Paulim_Tec que abre no navegador).
107. **Emuladores Switch 🔶:** em Jogos (plano ou Avançado), instale **Eden**, **Lichii** e **Ryubing**. **Esperado:** Eden e Lichii mostram um menu de compilação (8 opções no Eden, 2 no Lichii; no plano o menu aparece no painel lateral, no Avançado num popup); Ryubing não tem menu. O log mostra a versão e a URL baixada, o AppImage fica em `~/Applications` e o atalho aparece em Jogos no menu. **Só o emulador:** nada de firmware, chaves ou jogos. O Eden baixa sempre a versão mais recente (`nightly.eden-emu.dev/<tag>/Eden-Linux-<hash>-…AppImage`). Teste também bloqueando `git.ryujinx.app`/`git.eden-emu.dev`: não existe mais versão fixa; deve aparecer um **popup** dizendo que é preciso baixar manualmente, com o link do repositório.
108. **Desfazer emuladores:** remove tudo: AppImage, atalho, ícone e as pastas de dados (`~/.config/Ryujinx`, `~/.local/share/eden`, `~/.config/eden`, caches). Antes de desfazer, abra o emulador uma vez para criar as pastas e confira depois que sumiram. Os nomes das pastas do Lichii são suposição 🔶: se ele usar outra pasta, ela sobra.
109. **Janela de detalhes (ⓘ):** em Avançado, clique no ⓘ do **Bottles**. **Esperado:** título "Aplicativo: Bottles"; linhas O que instala, Tipo (Aplicativo · Flatpak), Depende de (Flatpak e Flathub), Como desfazer ("Use o botão Desfazer.") e ID; **sem** linhas "Sem isto" e "Conflita com" quando vazias. Teste também um repositório, um ajuste e uma consulta.
110. **Emuladores informam o sistema:** em Jogos, ⓘ de PCSX2, DuckStation, RPCS3, Dolphin, RetroArch, Eden, Ryubing e Lichii. **Esperado:** título "Emulador: …" e a linha **Sistema** correta. Os nomes na lista são só **Eden**, **Ryubing** e **Lichii**.
111. **Verificar atualizações:** Avançado → Sobre → botão de verificar atualizações. **Esperado:** aparece "em dia" (ou a atualização disponível), sem a mensagem "Can't find variable: verificar".

### FAP 2.1.2: chaves MOK e verificação do EAC

112. **Requisitos como no Bazzite 🔶:** Fedora 45 com Secure Boot ligado e TPM. Abra EAC Linux v2. **Esperado:** 10 requisitos; "Kernel assinado" mostra "Fedora Secure Boot Signing"; "Módulos assinados" mostra a contagem; compare com `ujust check-anticheat` de um Bazzite, se tiver. Se `/boot/vmlinuz-*` não for legível sem root, o item aparece como "não verificável" (anote).
113. **Formato do mokutil 🔶:** rode `mokutil --list-enrolled | head -40` e `mokutil --export` numa pasta vazia. **Esperado:** blocos `[key N]` com `SHA1 Fingerprint:`, arquivos `MOK-000N.der`. Compare com a lista do cartão "Chaves MOK" (mesmas chaves, nomes certos, `fedoraca` como "Chave conhecida").
114. **Informações das chaves 📸:** clique em Detalhes de cada chave. **Esperado:** o que é, risco ao remover, validade e impressão digital. Com NVIDIA (akmod) a chave local aparece como risco alto e "em uso agora".
115. **Remover uma chave de risco baixo 🔶:** cadastre antes uma chave de teste (por exemplo a do Ventoy, ou `mokutil --import` de um certificado qualquer e reinicie). Em "Remover chaves…", marque só essa, crie a senha provisória e peça. **Esperado:** nada muda até reiniciar; no reinício a tela azul pede "Perform MOK management → Delete MOK → Continue → Yes → senha"; depois `mokutil --list-enrolled` não lista mais a chave, e `/var/lib/fap/mok-backup/<sha1>.der` existe. A janela de passos descreve as telas corretamente?
116. **Restaurar 🔶:** em "Restaurar", escolha a chave removida e peça. **Esperado:** a tela azul pede "Enroll MOK" no próximo boot; depois a chave volta na lista.
117. **Cancelar pedidos 🔶:** peça uma remoção, não reinicie e clique em "Cancelar pedidos pendentes". **Esperado:** `mokutil --list-delete` vazio; no reinício a tela azul não aparece.
118. **NVIDIA 🔶:** com akmod-nvidia, tente remover a chave local. **Esperado:** vem desmarcada; só entra após marcar o aceite; a janela oferece ir à sessão Vídeo (driver livre). Não confirme a remoção numa máquina em uso sem ter o driver livre à mão: sem a chave o proprietário não carrega.
119. **Chave conhecida nunca sai:** tente (via API, só em teste) remover o `fedoraca`. **Esperado:** o helper recusa ("chave conhecida"). Confirme também que o FAP nunca roda `mokutil --reset` (`grep -rn reset lib/mok-ops.js`).
120. **Desinstalar o FAP:** **Esperado:** `/var/lib/fap/mok-backup` continua existindo.

### FAP 2.1.2: avisos de atualização por dias do mês

121. **Aplicar 🔶:** Avançado → "Avisar de atualizações só em dias escolhidos do mês" → marque o dia de hoje e mais um → Continuar. **Esperado:** o ícone de atualizações do desktop aparece (KDE: bandeja do Discover) em até ~1 minuto; `systemctl --user list-timers | grep fap` mostra o timer; `ls ~/.config/autostart` mostra os arquivos com `# FAP-gerenciado` e `Hidden=true`.
122. **Dia não escolhido 🔶:** aplique com dias que não incluam hoje. **Esperado:** o notificador some (KDE: `pgrep DiscoverNotifier` vazio); abra o Discover pelo menu: a loja funciona, com Flatpaks. Reinicie a sessão: o ícone não volta.
123. **Dia escolhido após login 🔶:** marque hoje, saia e entre de novo. **Esperado:** em até 1 minuto o notificador sobe e o ícone aparece; `systemctl --user status fap-notificador-org.kde.discover.notifier` (ou o do seu desktop) mostra "active".
124. **Terminal livre:** `sudo dnf upgrade` / `flatpak update` num dia não escolhido. **Esperado:** funciona; `cat ~/.config/fap/dias-atualizacoes` continua igual.
125. **Desfazer e arquivo seu 🔶:** crie antes `~/.config/autostart/pk-update-icon.desktop` seu, aplique e desfaça. **Esperado:** o seu é mantido; os do FAP somem; o timer some; no próximo login o notificador padrão volta. Teste também sem nenhum dia marcado (deve avisar "Marque pelo menos um dia").
126. **Desinstalar com avisos configurados 🔶:** com o item aplicado, abra Avançado → Sobre → Desinstalar o FAP. **Esperado:** aparece um aviso e um menu "Restaurar o padrão do Fedora / Manter as configurações". Teste os dois: restaurar remove o timer, `~/.config/fap/dias-atualizacoes` e os arquivos `# FAP-gerenciado` de `~/.config/autostart` (arquivos seus ficam); manter deixa tudo. Pelo terminal: `/usr/lib/fap/install.sh --uninstall` pergunta [r/M]; com `--restaurar-avisos` ou `--manter-avisos` não pergunta.

### FAP 2.1.3: entrada Fedora-EAC como padrão

127. **Corrigir tudo 🔶:** EAC Linux v2 → "Corrigir tudo" → reiniciar sem escolher nada no GRUB: o boot deve vir pela Fedora-EAC (requisitos 10/10 e o launcher da Epic não pede mais o comando).
128. **Desfazer 🔶:** "Desfazer tudo do EAC" → reiniciar: o boot volta ao kernel padrão de antes e a entrada Fedora-EAC some. `sudo grubby --default-title` confere.
129. **Tela do EAC nova 🔶:** EAC Linux v2 → resumo no topo, três grupos de requisitos, "Corrigir tudo" e "Opções avançadas e desfazer" recolhido; sem texto cortado ou botão estourado em 1000 px e 820 px.
130. **Notebook só AMD/Intel 🔶:** nas telas do EAC e do Secure Boot não aparece a palavra NVIDIA (nem no cartão de chaves MOK).
131. **NVIDIA ou híbrido 🔶:** o aviso aparece, o botão abre a janela informativa e nenhum botão instala kernel ou driver.

### FAP 2.1.4: Secure Boot sem NVIDIA

132. **VM sem NVIDIA 🔶:** numa VM (VMware), com Secure Boot ligado e sem chave: o card da tela inicial diz que está tudo certo (sem falar de NVIDIA); a tela do Secure Boot mostra só o estado, com os passos recolhidos em "Avançado". Com NVIDIA, os três passos continuam visíveis.
133. **Desinstalar e atalhos 🔶:** copie o atalho do FAP para a Área de Trabalho, fixe-o no painel, desinstale pelo FAP: o atalho da Área de Trabalho e o do menu somem; a janela final avisa para desafixar do painel. Repita com `install.sh --uninstall`.
