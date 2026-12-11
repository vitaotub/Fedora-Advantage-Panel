#!/usr/bin/env python3
"""Mescla os textos da interface (telas) em locales/pt-BR.json e locales/en.json."""
import json

def mescla(a, b):
    for k, v in b.items():
        if isinstance(v, dict): a[k] = mescla(a.get(k, {}), v)
        else: a[k] = v
    return a

PT = {
 "geral": {"voltar": "Voltar", "sim": "Sim", "nao": "Não", "apagar": "Apagar", "remover": "Remover"},
 "origem": {"repo": "Repositório do fabricante"},
 "risco": {"perigoso": "Perigoso"},
 "inicio": {
  "titulo": "O que você quer fazer com este Fedora?",
  "subtitulo": "Escolha um plano pronto, monte o seu ou use o modo avançado. Você revisa tudo antes de aplicar.",
  "desktop": "Ambiente", "gpu": "GPU", "nao_detectada": "não detectada", "desconhecido": "desconhecido", "ligado": "ligado", "desligado": "desligado",
  "atomic": "Este é um Fedora Atomic (imutável): itens instalados com DNF ficam indisponíveis. Flatpaks continuam funcionando.",
  "execucao_ativa": "Há uma execução em andamento.", "acompanhar": "Acompanhar",
  "montar": "Montar meu plano", "montar_desc": "Escolha item por item em um catálogo com busca e categorias.", "catalogo": "{n} no catálogo",
  "avancado": "Modo avançado", "avancado_desc": "Todos os itens do FAP, com detalhes, prévia e desfazer, para quem sabe o que quer.",
  "hoje": "Seu Fedora hoje", "hoje_faltam": "Faltam {n} itens essenciais (repositórios e codecs).", "hoje_ok": "O essencial está em dia.",
  "resolver": "Resolver o que falta", "resolver_nome": "O essencial",
  "salvos": "Planos salvos", "sem_salvos": "Nenhum plano salvo ainda.", "apagado": "Plano apagado.",
  "importar": "Importar plano", "importar_desc": "Escolha um arquivo .json de plano do FAP ou cole o conteúdo abaixo."},
 "perfis": {
  "jogos": {"nome": "Jogos", "desc": "Steam, Heroic, Lutris, Proton, ferramentas de desempenho e o driver da sua GPU."},
  "jogos-competitivos": {"nome": "Jogos competitivos (EAC v2)", "desc": "Prepara o Fedora para o Easy Anti-Cheat Linux v2. Verifica e ajusta, sem garantia."},
  "casa-escritorio": {"nome": "Casa e escritório", "desc": "Office, e-mail, impressão, senhas, fontes da Microsoft e idioma."},
  "desenvolvimento": {"nome": "Desenvolvimento", "desc": "Compiladores, Git, contêineres, Node, Python, VS Code e virtualização."},
  "audio-video": {"nome": "Áudio e vídeo", "desc": "OBS, edição de vídeo, estação de áudio e câmera virtual."},
  "design": {"nome": "Design e imagem", "desc": "Krita, Inkscape, GIMP, Darktable, Blender e utilitários de imagem."},
  "vindo-do-windows": {"nome": "Vindo do Windows", "desc": "Fontes, relógio em dual-boot, OnlyOffice, Wine e Bottles."},
  "so-deixar-pronto": {"nome": "Só deixar pronto", "desc": "O básico bem feito: repositórios, codecs, driver, navegador e idioma."}},
 "plano": {
  "subtitulo": "Revise o que será feito. Desmarque o que não quiser; o que já está instalado vem desmarcado.", "sem_nome": "Meu plano", "nome": "Nome do plano", "nome_placeholder": "Ex.: Meu setup de jogos",
  "fase_fundacao": "Fundação", "fase_drivers": "Drivers e firmware", "fase_apps": "Aplicativos", "fase_ajustes": "Ajustes",
  "adicionado_por": "Adicionado automaticamente porque {nome} precisa dele.", "nada_selecionado": "Nenhum item selecionado.",
  "vao_ser_aplicados": "{n} itens serão aplicados", "autorizacao": "Autorização", "senha_uma_vez": "Senha 1 vez", "sem_senha": "Sem senha",
  "dependencias": "Dependências adicionadas", "conexoes": "Downloads paralelos", "se_falhar": "Se um passo falhar", "se_falhar_parar": "Parar", "se_falhar_pular": "Pular e continuar",
  "aplicar_plano": "Aplicar plano", "ver_previa": "Ver prévia completa", "salvar": "Salvar plano", "plano_salvo": "Plano salvo.", "salvo_em": "Arquivo salvo em {caminho}"},
 "previa": {
  "titulo": "Prévia do que será feito", "entendo": "Entendo o que isto muda no sistema.", "problemas": "Este plano não pode ser aplicado",
  "dependencias": "Também será incluído: {lista}.", "tambem_sai": "Também será removido junto: {lista}.", "impacto_indisponivel": "Não foi possível calcular o que mais sairia junto. Confira os pacotes abaixo antes de continuar.",
  "conflito": "{a} e {b} não podem ser usados juntos."},
 "montar": {
  "titulo": "Montar meu plano", "subtitulo": "Escolha o que quiser. As dependências entram sozinhas e aparecem explicadas.", "buscar": "Buscar aplicativo ou ajuste…", "categorias": "Categorias", "todas": "Todos",
  "nada": "Nada encontrado.", "adicionar": "Adicionar", "adicionado": "Adicionado", "meu_plano": "Meu plano", "vazio": "Nada adicionado ainda.", "automatico": "automático",
  "explica_auto": "Itens “automático” são necessários para os que você escolheu.", "revisar": "Revisar plano", "nome_padrao": "Meu plano"},
 "exec": {
  "titulo": "Aplicando o plano", "passo": "Passo {n} de {total}", "concluido": "Concluído", "falhou": "Falhou", "parar_apos": "Parar após este passo", "parando": "Parando após este passo…",
  "nao_perturbe": "Não perturbe: o computador não suspende enquanto o plano roda.", "detalhes": "Detalhes (log)",
  "nao_concluiu": "Não foi possível concluir", "tudo_certo": "Tudo certo", "parcial": "Concluído com pendências", "resumo": "{ok} aplicados · {falhou} falharam · {pulados} não executados",
  "o_que_mudou": "O que mudou", "o_que_falhou": "O que falhou", "tentar_de_novo": "Tentar de novo o que faltou", "desfazer_tudo": "Desfazer o que mudou", "desfazer_titulo": "Desfazer o que foi aplicado", "voltar_inicio": "Voltar ao início"},
 "avancado": {
  "titulo": "Modo avançado", "subtitulo": "Todos os itens do FAP em um só lugar. Nada é executado sem prévia e confirmação.", "grupos": "Grupos", "buscar": "Buscar nos {n} itens…", "hw_ausente": "Mostrar hardware ausente",
  "resultados": "{n} resultados", "detalhes": "Detalhes", "previa": "Prévia", "instalar": "Aplicar", "consulta": "Consulta", "abrir": "Abrir",
  "o_que_instala": "O que instala", "tipo": "Tipo", "depende_de": "Depende de", "sem_isto": "Sem isto, não funcionam", "conflita_com": "Conflita com", "como_desfazer": "Como desfazer", "desfazer_ok": "Há receita de desfazer (com prévia).", "sem_desfazer": "Sem desfazer automático.", "id": "ID",
  "param_conexoes": "Quantos downloads simultâneos o DNF deve fazer? (1 a 20)", "param_kernel": "Qual kernel remover? (o em uso não aparece)", "sem_kernels": "Não há kernels antigos para remover.",
  "atualizar": "Atualizar", "sem_dados": "Sem dados.", "nucleos": "núcleos", "carga": "Carga", "memoria": "Memória", "ligado_ha": "Ligado há", "variante": "Variante", "ativo": "Ativo", "inativo": "Inativo"},
 "sobre": {
  "o_que_e": "O FAP é um painel local que instala, configura e mantém o Fedora sem você digitar comandos. Tudo roda no seu computador, só em 127.0.0.1.",
  "nao_faz": "O que o FAP não faz", "nao_faz_desc": "Não envia dados, não atualiza o Fedora por conta própria e não executa nada que você não tenha visto na prévia.",
  "serie1": "A série 1 do FAP foi descontinuada. Para usar o FAP novo, desinstale o anterior com o próprio fap-cleanup.sh e instale este do zero.",
  "manutencao": "Manutenção", "manutencao_desc": "Pelo terminal, na pasta do FAP:"},
 "avisos": {
  "eac-nao-garantia": "O EAC Linux v2 é novo: requisitos cumpridos não são certificado de compatibilidade e nenhum jogo está confirmado.",
  "eac-entrada-atualizar": "A entrada de boot separada não é recriada sozinha a cada kernel novo: aplique de novo depois de atualizar o kernel."},
 "avisos_curto": {"remover-arrasta-pacotes": "Arrasta pacotes", "download-externo": "Download externo", "secureboot-akmods": "Secure Boot", "compilacao-demorada": "Compila módulo", "modulo-externo": "Módulo externo", "abre-rede": "Abre rede", "remove-pacotes": "Remove pacotes", "nunca-o-kernel-em-uso": "Kernel em uso", "eac-nao-garantia": "Sem garantia", "eac-entrada-atualizar": "Reaplicar após kernel"},
 "bloqueios": {"dados-sistema": "Não foi possível ler os dados do sistema necessários (kernel, LSM ou CPU)."},
 "categorias": {"desenvolvimento": "Desenvolvimento"},
 "eac": {
  "titulo": "EAC Linux v2", "curto": "Verifique se este Fedora atende aos requisitos.", "subtitulo": "Verificação de prontidão para o Easy Anti-Cheat Linux v2, com correções reversíveis.",
  "nao_garantia": "Isto verifica e prepara; não garante que um jogo vai funcionar. Cinco resultados verdes não são certificado de compatibilidade, e o comportamento no Fedora ainda não foi validado na prática.",
  "requisitos": "Requisitos: {passou} de {total} atendidos", "fap_corrige": "O FAP corrige", "so_bios": "Só na BIOS",
  "estado": {"passou": "Atendido", "falhou": "Não atendido", "nao-verificavel": "Não dá para verificar"},
  "req": {
   "kernel-assinado": {"nome": "Kernel e módulos assinados", "desc": "O kernel e os módulos precisam estar assinados por uma chave conhecida. O kernel do Fedora usa a Fedora Secure Boot CA."},
   "tpm": {"nome": "TPM 2.0", "desc": "Chip de segurança presente e ativo."},
   "secure-boot": {"nome": "Secure Boot", "desc": "Ligado, com só chaves conhecidas na cadeia de boot."},
   "measured-boot": {"nome": "Measured boot", "desc": "As etapas do boot são registradas no TPM. Não há comando oficial de verificação; usamos um indício."},
   "iommu": {"nome": "IOMMU sem passthrough", "desc": "Ligado na BIOS e no kernel, com passthrough desligado."},
   "lockdown": {"nome": "Kernel lockdown (integrity)", "desc": "O modo integrity precisa estar explícito no boot."},
   "kexec": {"nome": "kexec desabilitado", "desc": "kernel.kexec_load_disabled deve valer 1."},
   "bpf-lsm": {"nome": "BPF LSM ativo", "desc": "O módulo de segurança BPF precisa estar carregado."}},
  "como": {
   "kernel-assinado": "O FAP não consegue confirmar isto. Use o kernel do Fedora, sem módulos assinados por chaves próprias.",
   "tpm": "Ative o TPM 2.0 (fTPM/PTT) na BIOS.", "secure-boot": "Ligue o Secure Boot na BIOS.",
   "measured-boot": "Costuma vir junto com TPM e Secure Boot em GRUB e systemd-boot. Nada a fazer pelo FAP.",
   "iommu": "Ligue o IOMMU (VT-d/AMD-Vi) na BIOS; o FAP cuida do parâmetro do kernel na entrada separada.",
   "lockdown": "O FAP adiciona lockdown=integrity na entrada de boot separada.", "kexec": "O FAP grava a configuração em /etc/sysctl.d.", "bpf-lsm": "O FAP adiciona bpf à lista de LSM na entrada de boot separada."},
  "corrigir": "Corrigir com segurança", "corrigir_desc": "Cria um ajuste de kexec e uma entrada de boot separada chamada Fedora-EAC. Seu boot normal não muda, e tudo pode ser desfeito.",
  "entrada_atualizar": "Para jogar com EAC, escolha a entrada Fedora-EAC no menu de boot.", "aplicar": "Adicionar correções ao plano",
  "modulos": "Módulos externos", "modulos_indisponivel": "Não foi possível listar os módulos.", "modulos_nenhum": "Nenhum módulo externo carregado.",
  "modulos_aviso": "Estes módulos não fazem parte do kernel. Os assinados por chave local (MOK) podem impedir o requisito de chaves conhecidas.", "modulo": "Módulo", "assinante": "Assinante", "sem_assinatura": "sem assinatura",
  "servico": "Serviço do anti-cheat", "servico_desc": "É instalado pelo próprio jogo protegido na primeira execução e só roda durante a partida. Se um requisito falhar, o jogo mostra uma mensagem de erro, sem banimento."}
}

EN = {
 "geral": {"voltar": "Back", "sim": "Yes", "nao": "No", "apagar": "Delete", "remover": "Remove"},
 "origem": {"repo": "Vendor repository"},
 "risco": {"perigoso": "Dangerous"},
 "inicio": {
  "titulo": "What do you want to do with this Fedora?",
  "subtitulo": "Pick a ready-made plan, build your own or use advanced mode. You review everything before applying.",
  "desktop": "Desktop", "gpu": "GPU", "nao_detectada": "not detected", "desconhecido": "unknown", "ligado": "on", "desligado": "off",
  "atomic": "This is Fedora Atomic (immutable): items installed with DNF are unavailable. Flatpaks still work.",
  "execucao_ativa": "A run is in progress.", "acompanhar": "Follow",
  "montar": "Build my plan", "montar_desc": "Pick item by item from a catalog with search and categories.", "catalogo": "{n} in the catalog",
  "avancado": "Advanced mode", "avancado_desc": "Every FAP item with details, preview and undo, for people who know what they want.",
  "hoje": "Your Fedora today", "hoje_faltam": "{n} essential items missing (repositories and codecs).", "hoje_ok": "The essentials are up to date.",
  "resolver": "Fix what is missing", "resolver_nome": "The essentials",
  "salvos": "Saved plans", "sem_salvos": "No saved plans yet.", "apagado": "Plan deleted.",
  "importar": "Import plan", "importar_desc": "Choose a FAP plan .json file or paste its contents below."},
 "perfis": {
  "jogos": {"nome": "Games", "desc": "Steam, Heroic, Lutris, Proton, performance tools and your GPU driver."},
  "jogos-competitivos": {"nome": "Competitive games (EAC v2)", "desc": "Gets Fedora ready for Easy Anti-Cheat Linux v2. Checks and adjusts, no guarantee."},
  "casa-escritorio": {"nome": "Home and office", "desc": "Office suite, email, printing, passwords, Microsoft fonts and language."},
  "desenvolvimento": {"nome": "Development", "desc": "Compilers, Git, containers, Node, Python, VS Code and virtualization."},
  "audio-video": {"nome": "Audio and video", "desc": "OBS, video editing, audio workstation and virtual camera."},
  "design": {"nome": "Design and imaging", "desc": "Krita, Inkscape, GIMP, Darktable, Blender and image utilities."},
  "vindo-do-windows": {"nome": "Coming from Windows", "desc": "Fonts, dual-boot clock, OnlyOffice, Wine and Bottles."},
  "so-deixar-pronto": {"nome": "Just get it ready", "desc": "The basics done right: repositories, codecs, driver, browser and language."}},
 "plano": {
  "subtitulo": "Review what will be done. Uncheck what you do not want; what is already installed starts unchecked.", "sem_nome": "My plan", "nome": "Plan name", "nome_placeholder": "E.g. My gaming setup",
  "fase_fundacao": "Foundation", "fase_drivers": "Drivers and firmware", "fase_apps": "Apps", "fase_ajustes": "Tweaks",
  "adicionado_por": "Added automatically because {nome} needs it.", "nada_selecionado": "Nothing selected.",
  "vao_ser_aplicados": "{n} items will be applied", "autorizacao": "Authorization", "senha_uma_vez": "Password once", "sem_senha": "No password",
  "dependencias": "Dependencies added", "conexoes": "Parallel downloads", "se_falhar": "If a step fails", "se_falhar_parar": "Stop", "se_falhar_pular": "Skip and continue",
  "aplicar_plano": "Apply plan", "ver_previa": "See full preview", "salvar": "Save plan", "plano_salvo": "Plan saved.", "salvo_em": "File saved to {caminho}"},
 "previa": {
  "titulo": "Preview of what will be done", "entendo": "I understand what this changes on the system.", "problemas": "This plan cannot be applied",
  "dependencias": "Also included: {lista}.", "tambem_sai": "Also removed along with it: {lista}.", "impacto_indisponivel": "Could not work out what else would be removed. Check the packages below before continuing.",
  "conflito": "{a} and {b} cannot be used together."},
 "montar": {
  "titulo": "Build my plan", "subtitulo": "Pick anything. Dependencies come in on their own and are explained.", "buscar": "Search apps or tweaks…", "categorias": "Categories", "todas": "All",
  "nada": "Nothing found.", "adicionar": "Add", "adicionado": "Added", "meu_plano": "My plan", "vazio": "Nothing added yet.", "automatico": "automatic",
  "explica_auto": "“Automatic” items are required by the ones you chose.", "revisar": "Review plan", "nome_padrao": "My plan"},
 "exec": {
  "titulo": "Applying the plan", "passo": "Step {n} of {total}", "concluido": "Done", "falhou": "Failed", "parar_apos": "Stop after this step", "parando": "Stopping after this step…",
  "nao_perturbe": "Do not disturb: the computer will not suspend while the plan runs.", "detalhes": "Details (log)",
  "nao_concluiu": "Could not finish", "tudo_certo": "All good", "parcial": "Finished with leftovers", "resumo": "{ok} applied · {falhou} failed · {pulados} not run",
  "o_que_mudou": "What changed", "o_que_falhou": "What failed", "tentar_de_novo": "Retry what is left", "desfazer_tudo": "Undo what changed", "desfazer_titulo": "Undo what was applied", "voltar_inicio": "Back to start"},
 "avancado": {
  "titulo": "Advanced mode", "subtitulo": "Every FAP item in one place. Nothing runs without a preview and confirmation.", "grupos": "Groups", "buscar": "Search {n} items…", "hw_ausente": "Show missing hardware",
  "resultados": "{n} results", "detalhes": "Details", "previa": "Preview", "instalar": "Apply", "consulta": "Query", "abrir": "Open",
  "o_que_instala": "What it installs", "tipo": "Type", "depende_de": "Depends on", "sem_isto": "Without this, these stop working", "conflita_com": "Conflicts with", "como_desfazer": "How to undo", "desfazer_ok": "An undo recipe exists (with preview).", "sem_desfazer": "No automatic undo.", "id": "ID",
  "param_conexoes": "How many simultaneous downloads should DNF make? (1 to 20)", "param_kernel": "Which kernel to remove? (the running one is not listed)", "sem_kernels": "There are no old kernels to remove.",
  "atualizar": "Refresh", "sem_dados": "No data.", "nucleos": "cores", "carga": "Load", "memoria": "Memory", "ligado_ha": "Uptime", "variante": "Variant", "ativo": "Active", "inativo": "Inactive"},
 "sobre": {
  "o_que_e": "FAP is a local panel that installs, configures and maintains Fedora without you typing commands. Everything runs on your computer, on 127.0.0.1 only.",
  "nao_faz": "What FAP does not do", "nao_faz_desc": "It does not send data, does not update Fedora by itself and does not run anything you have not seen in the preview.",
  "serie1": "FAP series 1 has been discontinued. To use the new FAP, uninstall the old one with its own fap-cleanup.sh and install this one from scratch.",
  "manutencao": "Maintenance", "manutencao_desc": "From the terminal, in the FAP folder:"},
 "avisos": {
  "eac-nao-garantia": "EAC Linux v2 is new: meeting the requirements is not a compatibility certificate and no game is confirmed yet.",
  "eac-entrada-atualizar": "The separate boot entry is not recreated on each new kernel: apply again after updating the kernel."},
 "avisos_curto": {"remover-arrasta-pacotes": "Pulls packages", "download-externo": "External download", "secureboot-akmods": "Secure Boot", "compilacao-demorada": "Builds module", "modulo-externo": "External module", "abre-rede": "Opens network", "remove-pacotes": "Removes packages", "nunca-o-kernel-em-uso": "Running kernel", "eac-nao-garantia": "No guarantee", "eac-entrada-atualizar": "Reapply after kernel"},
 "bloqueios": {"dados-sistema": "Could not read the required system data (kernel, LSM or CPU)."},
 "categorias": {"desenvolvimento": "Development"},
 "eac": {
  "titulo": "EAC Linux v2", "curto": "Check whether this Fedora meets the requirements.", "subtitulo": "Readiness check for Easy Anti-Cheat Linux v2, with reversible fixes.",
  "nao_garantia": "This checks and prepares; it does not guarantee a game will work. Five green results are not a compatibility certificate, and behavior on Fedora has not been validated in practice yet.",
  "requisitos": "Requirements: {passou} of {total} met", "fap_corrige": "FAP fixes this", "so_bios": "BIOS only",
  "estado": {"passou": "Met", "falhou": "Not met", "nao-verificavel": "Cannot verify"},
  "req": {
   "kernel-assinado": {"nome": "Signed kernel and modules", "desc": "The kernel and modules must be signed by a known key. Fedora's kernel uses the Fedora Secure Boot CA."},
   "tpm": {"nome": "TPM 2.0", "desc": "Security chip present and enabled."},
   "secure-boot": {"nome": "Secure Boot", "desc": "On, with only known keys in the boot chain."},
   "measured-boot": {"nome": "Measured boot", "desc": "Boot stages are recorded in the TPM. There is no official check command; we use an indication."},
   "iommu": {"nome": "IOMMU without passthrough", "desc": "On in the BIOS and kernel, with passthrough off."},
   "lockdown": {"nome": "Kernel lockdown (integrity)", "desc": "Integrity mode must be explicit at boot."},
   "kexec": {"nome": "kexec disabled", "desc": "kernel.kexec_load_disabled must be 1."},
   "bpf-lsm": {"nome": "BPF LSM active", "desc": "The BPF security module must be loaded."}},
  "como": {
   "kernel-assinado": "FAP cannot confirm this. Use Fedora's kernel, without modules signed by your own keys.",
   "tpm": "Enable TPM 2.0 (fTPM/PTT) in the BIOS.", "secure-boot": "Turn Secure Boot on in the BIOS.",
   "measured-boot": "Usually comes with TPM and Secure Boot on GRUB and systemd-boot. Nothing for FAP to do.",
   "iommu": "Turn IOMMU (VT-d/AMD-Vi) on in the BIOS; FAP handles the kernel parameter in the separate entry.",
   "lockdown": "FAP adds lockdown=integrity to the separate boot entry.", "kexec": "FAP writes the setting to /etc/sysctl.d.", "bpf-lsm": "FAP adds bpf to the LSM list in the separate boot entry."},
  "corrigir": "Fix safely", "corrigir_desc": "Creates a kexec setting and a separate boot entry called Fedora-EAC. Your normal boot does not change, and everything can be undone.",
  "entrada_atualizar": "To play with EAC, pick the Fedora-EAC entry in the boot menu.", "aplicar": "Add fixes to the plan",
  "modulos": "External modules", "modulos_indisponivel": "Could not list modules.", "modulos_nenhum": "No external modules loaded.",
  "modulos_aviso": "These modules are not part of the kernel. Ones signed by a local key (MOK) can break the known-keys requirement.", "modulo": "Module", "assinante": "Signer", "sem_assinatura": "unsigned",
  "servico": "Anti-cheat service", "servico_desc": "It is installed by the protected game itself on first run and only runs during the match. If a requirement fails, the game shows an error message, with no ban."}
}
for lang, novo in (("pt-BR", PT), ("en", EN)):
    arq = f"locales/{lang}.json"
    d = json.load(open(arq)); mescla(d, novo)
    json.dump(d, open(arq, "w"), ensure_ascii=False, indent=2); open(arq, "a").write("\n")
print("ok")
