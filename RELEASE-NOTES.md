# FAP 2.1.4

> [!NOTE]
> A série 1 do FAP (1.x) está descontinuada. Backup do FAP 1.6.2: [https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP](https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP)

****FAP 2.1.4 (resumo em inglês no fim / English summary below)**

Atualização do FAP 2.1.3 (já publicada). Quem já tem o FAP instalado recebe o aviso de atualização na tela inicial (uma senha, nunca sozinho). Notas anteriores: [2.1.3](docs/RELEASE-NOTES-2.1.3.md), [2.1.2](docs/RELEASE-NOTES-2.1.2.md).

## Correções

- **Secure Boot sem NVIDIA:** o card da tela inicial e a tela do Secure Boot não falam mais de NVIDIA em computadores sem placa NVIDIA (inclui máquinas virtuais, como VMware). Sem NVIDIA e sem chave local, o FAP mostra só o estado real do Secure Boot ("ligado, nada a fazer"), e os passos de chave (criar, cadastrar, reiniciar) ficam recolhidos em "Avançado". Com NVIDIA, ou se já existir uma chave, tudo continua como antes.
- **EAC:** "Opções avançadas e desfazer" não repete mais as duas correções que o "Corrigir tudo" já aplica (entrada de boot separada e entrada padrão). Continuam lá "Desfazer tudo do EAC" e "Remover a entrada Fedora-EAC".

## O que ainda precisa de teste em máquina real 🔶

- O card e a tela do Secure Boot numa VM sem NVIDIA (VMware) e num computador com NVIDIA. Passos 129 a 131 do roteiro e o novo 132.
- O que veio da 2.1.3 e segue sem teste real: entrada Fedora-EAC como padrão (passos 127 e 128).

---

## English summary

FAP 2.1.4: the home Secure Boot card and the Secure Boot screen no longer mention NVIDIA on computers without an NVIDIA card (including VMs); with no NVIDIA and no local key only the real Secure Boot status is shown and the key steps are collapsed under "Advanced". The EAC advanced options no longer repeat the two fixes that "Fix everything" already applies.
