# FAP 2.1.3

> [!NOTE]
> A série 1 do FAP (1.x) está descontinuada. Backup do FAP 1.6.2: [https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP](https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP)

**FAP 2.1.3 (resumo em inglês no fim / English summary below)**

Atualização do FAP 2.1.2 (já publicada). Quem já tem o FAP instalado recebe o aviso de atualização na tela inicial (uma senha, nunca sozinho). Notas anteriores: [2.1.2](docs/RELEASE-NOTES-2.1.2.md), [2.1.1](docs/RELEASE-NOTES-2.1.1.md), [2.1.0](docs/RELEASE-NOTES-2.1.0.md), [2.0.1](docs/RELEASE-NOTES-2.0.1.md) e [2.0.0](docs/RELEASE-NOTES-2.0.0.md).

## Correções e novidades (EAC Linux v2)

- **EAC: a entrada Fedora-EAC agora vira a entrada de boot padrão.** Em teste num notebook real (Fedora 45), o FAP mostrava 10/10 e a entrada Fedora-EAC existia, mas o launcher da Epic ainda mandou rodar `sudo grubby --update-kernel=ALL --args="lockdown=integrity iommu.passthrough=0 …"`. O launcher parece conferir a configuração do sistema (provavelmente a entrada padrão), não só o boot em execução; não confirmado. O "Corrigir tudo" agora cria a entrada Fedora-EAC com os parâmetros da Epic **e a define como padrão**, sem alterar as outras entradas. Desfazer devolve o padrão anterior. Novo item `eac-entrada-padrao`.
- **O requisito de IOMMU ficou mais fiel à Epic:** agora exige `iommu.passthrough=0` explícito no boot. Antes ele podia aparecer como atendido sem esse parâmetro.

- **Tela do EAC reorganizada:** resumo no topo, requisitos agrupados, um botão "Corrigir tudo" e o resto em "Opções avançadas e desfazer".
- **Sem NVIDIA quando não há NVIDIA:** em computadores só com AMD/Intel, nada de NVIDIA aparece nas telas do EAC e do Secure Boot. Com NVIDIA ou vídeo híbrido, o FAP explica a limitação (sem módulos assinados no Fedora) numa janela informativa.

## O que ainda precisa de teste em máquina real 🔶

- Detecção da placa de vídeo (AMD/Intel, NVIDIA, híbrido) em máquinas reais: só testada com a saída simulada do `lspci`. Passos 129 a 131.
- Que o launcher da Epic aceite o boot depois do ajuste (foi o que você viu ao rodar o comando à mão) e que os kernels instalados depois herdem os parâmetros no Fedora 45. Passos 127 e 128 do roteiro.
- Não sei dizer por que o launcher ignorou a entrada Fedora-EAC: pode ter sido o boot pela entrada normal (o menu do GRUB fica escondido no Fedora) ou o launcher ler a configuração do boot em vez do boot atual. O ajuste novo resolve nos dois casos.

---

## English summary

FAP 2.1.3 makes the Fedora-EAC boot entry the default one (the Epic launcher seems to check the system configuration, not only the running boot; unconfirmed), with undo. It also simplifies the EAC screen and hides NVIDIA text on AMD/Intel-only computers.
