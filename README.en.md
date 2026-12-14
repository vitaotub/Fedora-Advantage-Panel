<div align="center">

# FAP — Fedora Advantage Panel

**Get Fedora ready for what you do, without typing commands.**

Pick a plan, review what will happen and apply it with a single password.

English · [Português (Brasil)](README.md)

</div>

> [!WARNING]
> **FAP series 1 (1.x) is discontinued and no longer gets updates.** FAP 2.0 is a new application and does not migrate settings from series 1: use FAP 2.0.
> - **Install FAP 2.0** with the command below. If series 1 is installed, the installer warns you; install with `FAP_IGNORAR_SERIE1=1` in front of the command and, inside FAP 2.0, use the notice on the home screen (or **About FAP**) to **remove series 1** with one button, no password.
> - **Want to keep series 1?** A backup of FAP 1.6.2 is available: [https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP](https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP) (the page leads to the file on Google Drive).

## How it works

![Home](docs/screenshots/inicio-escuro-en.png)

1. **Pick a ready-made plan** (Games, Home and office, Development…) or build your own.
2. **Review.** FAP shows everything in phases, explains the dependencies that came in on their own and lets you untick any item.
3. **Apply with one password.** Follow it step by step, stop whenever you want and see what changed. Anything that can be undone can be undone.

FAP detects your Fedora version, desktop, GPU and Secure Boot, and proposes only what makes sense for your computer.

## Plans

> Each plan opens with a banner explaining that checked items are a starting point: tick the optional ones, create your own in **Build my plan**, or do everything in Advanced mode. In Design, Production, Virtualization and Development the **tweaks** (ZRAM, virtual memory, DNF speed…) come unchecked. Items for your computer's hardware that are already applied (e.g. the AMD video driver) are hidden in ready-made plans; Advanced mode still shows them and **Build my plan** lists everything as optional.

| Plan | What for |
|---|---|
| **Coming from Windows** | Fonts, dual-boot clock, OnlyOffice, Wine, Bottles and the Fedora basics |
| **Home and office** | Office, email, printing, passwords, notes, browsers, messengers and sharing |
| **Games** | Steam, **official Epic Games Launcher**, Nintendo Switch emulators as AppImages (**Lichii**, **Ryubing Canary** and **Eden**, always the latest version, with a menu to pick the build; emulator only, no firmware, keys or games), Heroic, Lutris, Proton, emulators, performance tools, your GPU driver and a shortcut to the **EAC Linux v2** screen |
| **Entertainment** | Audio/video players, Spotify, Plex, Kodi and web shortcuts for Netflix, Disney+, Prime Video, Crunchyroll, Pluto TV and more |
| **Design and imaging** | Krita, Inkscape, GIMP, Darktable, Blender, CAD and image viewers |
| **Multimedia production** | Video and audio editing, OBS Studio and virtual camera |
| **Development** | Compilers, Git, containers, Node, Python and VS Code |
| **Virtualization** | QEMU/KVM and VirtualBox (needs virtualization enabled in the BIOS) |
| **Laptops** | Manufacturer drivers and panels for your model (ASUS ROG/TUF, Surface, TUXEDO, Razer). The Laptops session in Advanced mode lists every model but only enables yours |

The **Your Fedora today** card tracks the basics and has a **View summary** button. Streaming services without an official Linux app become desktop-menu shortcuts.

![Plan](docs/screenshots/plano-escuro-en.png)

## Build your own plan

A catalog with search and categories showing each item's origin (RPM, Flatpak, COPR) and what is already installed. Dependencies are added automatically and explained.

![Build](docs/screenshots/montar-escuro-en.png)

## Guided execution

Step X of N, item list, collapsible log details, failure policy (stop or skip), "Stop after this step" and a final summary of what changed and what needs a restart.

![Running](docs/screenshots/executando-escuro-en.png)

## Advanced mode

Tick several items and use **Apply selected** in the bottom bar: the selection is kept across reboots (it is not a plan and cannot be saved). The **Select to undo** switch does the opposite: tick several items already applied and undo them all at once, with one password and each item's own undo. In **Build a plan**, every item is available, even ones this computer already has, so you can export a customised unattended `.sh`.


Every FAP item in one place, in 8 groups, with global search. Hardware and drivers shows only what your computer has; the **Show all** button reveals the rest. Each item shows what it installs and how to undo it, with **Preview**, **Undo** and **Apply**.

### Graphics card and Secure Boot

The top of Hardware and drivers has a guide for AMD, Intel and NVIDIA. For NVIDIA and other drivers built locally (r8168, broadcom-wl) with Secure Boot on, the **Secure Boot** tab creates the signing key, enrolls it in the firmware and guides you through the blue confirmation screen.

![Secure Boot](docs/screenshots/secureboot-escuro-en.png)

> A locally enrolled key (NVIDIA's, for example) breaks EAC v2. FAP warns you before applying. Details in `docs/EAC-E-CHAVES-SECURE-BOOT.md`.

With Secure Boot on, the NVIDIA driver button is **locked** until the key is enrolled (no lock without Secure Boot); checking the key does not ask for a password.

### Update notification frequency

Under Performance and maintenance: one item with a menu to pick the interval (5, 15 or 30 days) on KDE, GNOME, XFCE and others; Undo restores the Fedora default. It only changes the notice; nothing installs by itself.

![Advanced](docs/screenshots/avancado-escuro-en.png)

The **Laptops** session lists every model but only enables the one for your computer:

![Laptops](docs/screenshots/notebooks-escuro-en.png)

## EAC Linux v2

Everything about Easy Anti-Cheat Linux v2 is on **a single screen**, reached from the home side card, the shortcut inside the Games plan or the EAC group in Advanced mode (all three lead to the same place):

- **Requirements:** the 8 requirements (met, not met or can't verify), with an explanation and what to do; what only the BIOS can fix is flagged.
- **FAP adjustments:** creates the **separate "Fedora-EAC" boot entry** with lockdown, IOMMU without passthrough and kexec disabled, the same parameters as the official easy.ac guide for Fedora but only in that entry (your normal boot is untouched), with its state, button and **Apply what is missing**.
- **Undo everything EAC-related:** FAP **detects** the "Fedora-EAC" boot entry even if you created it yourself (it does not have to come from FAP) and removes it, together with the old kexec file if present. Only the entry with that title goes; your kernels, the other GRUB entries and the rest of the system stay. The screen explains what is removed, what does not change and that a reboot is needed.
- **Next step:** below the requirements, a card suggests opening the **Games** section once Fedora is ready. Gaming apps do not live on this screen.
- **External modules** (with a local-key warning) and the anti-cheat service.

![EAC](docs/screenshots/eac-escuro-en.png)

> FAP checks and prepares. It **does not guarantee** that a game will work with EAC.

## Light and dark theme, English and Portuguese

The theme follows the system and can be changed from the top bar. The interface is available in English and Brazilian Portuguese.

![Light theme](docs/screenshots/inicio-claro-en.png)

## Installation

```bash
bash <(curl -s https://raw.githubusercontent.com/vitaotub/Fedora-Advantage-Panel/main/install.sh)
```

Requires Fedora Workstation or variants with `dnf` (Fedora Atomic is not supported). The installer asks for your password only when needed and installs missing dependencies.

```bash
/usr/lib/fap/install.sh --update       # update
/usr/lib/fap/install.sh --uninstall    # uninstall (packages applied by FAP stay)
```

Run it without `sudo`: the installer asks for the password only when needed. You can also uninstall from the UI: Advanced mode → About FAP → **Uninstall FAP…**, with warnings about what is removed and what stays.

## Command line

Plans can be saved, exported (JSON or a readable `.sh`) and imported.

```bash
fap perfis                       # list ready-made plans
fap previa jogos                 # show what would be done
fap aplicar my-plan.json         # apply an exported plan
fap exportar-sh jogos            # the same plan as a script
```

## Updates

On launch FAP checks GitHub for a newer **v2.x.x** release and shows a notice on the home screen. You read the release notes and click **Update now**: it downloads the tagged version, asks for the system password once and reinstalls itself. It never updates on its own. Checking can be turned off in Advanced mode → About FAP.

![Update](docs/screenshots/atualizar-escuro-en.png)

## Security

- The server listens on `127.0.0.1` only. The browser **never sends commands**: only item ids; commands come from a closed catalog.
- One authorization per plan, through polkit, for a helper that only accepts ids.
- Every removal shows a preview of what goes with it.
- Updating only accepts the version the check found (tag `v2.x.x`) and runs only after your click.
- The code is open: read the catalog in `manifesto/itens.json`.

## License

GPL-3.0. Inter and JetBrains Mono fonts under the SIL Open Font License (in `web/fonts/`).

## Acknowledgements

FAP 2.0 is developed by [vitaotub](https://github.com/vitaotub), with help from people who contribute ideas, suggestions, testing and feedback. Thank you!

| | Who | Helped with |
|---|---|---|
| <img src="web/img/colaboradores/fgc.jpg" width="56" alt="FGC"> | **FGC**: [YouTube @FGC_0647](https://www.youtube.com/@FGC_0647) · [Telegram @FoxtrotGolfCharlie](https://t.me/FoxtrotGolfCharlie) | All the NVIDIA graphics card testing (RTX 5060) and testing of the whole of FAP |
| <img src="web/img/colaboradores/paulinho.jpg" width="56" alt="Paulinho Soares"> | **Paulinho Soares**: [Telegram @Paulim_Tec](https://t.me/Paulim_Tec) | Testing and bug reports |

They also appear under **Advanced mode → About FAP → Acknowledgements**. The list lives in `web/colaboradores.json`.
