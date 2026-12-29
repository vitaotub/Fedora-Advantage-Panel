<div align="center">

# FAP — Fedora Advantage Panel

**Get Fedora ready for what you do, without typing commands.**

Pick a plan, review what will happen and apply it with a single password.

English · [Português (Brasil)](README.md)

</div>

> [!WARNING]
> FAP series 1 (1.x) is discontinued. FAP 2 is a new application and does not migrate series 1 settings. If series 1 is installed, FAP 2 shows a button to remove it. Backup of FAP 1.6.2: [download](https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP).

## Install

1. Open the **Terminal** on Fedora (search for "Terminal" or "Konsole" in the app menu).
2. Copy the line below, paste it into the Terminal and press **Enter**:

```bash
bash <(curl -s https://raw.githubusercontent.com/vitaotub/Fedora-Advantage-Panel/main/install.sh)
```

3. The installer asks for your password when needed and installs whatever is missing. When it finishes, open **FAP** from the app menu.

Works on Fedora Workstation and variants with `dnf` (Fedora Atomic is not supported). Do not put `sudo` in front of the command.

To **update** or **uninstall**, use FAP itself (**Advanced mode → About FAP**). If you prefer the Terminal, the commands are [further down](#for-terminal-users).

## What FAP is

A graphical panel that sets Fedora up for the way you use it. It detects your Fedora version, desktop, GPU and Secure Boot, and proposes only what makes sense for your computer.

1. **Pick a ready-made plan** (Games, Home and office, Development…) or build your own.
2. **Review.** Everything is shown in phases, with dependencies explained, and you can untick anything.
3. **Apply with one password.** Follow it step by step, stop whenever you want and undo later: anything that can be undone shows a preview of what goes away.

<table>
<tr><td align="center"><a href="docs/screenshots/inicio-escuro-en.png"><img src="docs/screenshots/inicio-escuro-en.png" width="190" alt="Home" title="Home"></a><br><sub>Home</sub></td><td align="center"><a href="docs/screenshots/plano-escuro-en.png"><img src="docs/screenshots/plano-escuro-en.png" width="190" alt="Games plan" title="Games plan"></a><br><sub>Games plan</sub></td><td align="center"><a href="docs/screenshots/montar-escuro-en.png"><img src="docs/screenshots/montar-escuro-en.png" width="190" alt="Build your plan" title="Build your plan"></a><br><sub>Build your plan</sub></td><td align="center"><a href="docs/screenshots/executando-escuro-en.png"><img src="docs/screenshots/executando-escuro-en.png" width="190" alt="Running" title="Running"></a><br><sub>Running</sub></td></tr>
<tr><td align="center"><a href="docs/screenshots/avancado-escuro-en.png"><img src="docs/screenshots/avancado-escuro-en.png" width="190" alt="Advanced mode" title="Advanced mode"></a><br><sub>Advanced mode</sub></td><td align="center"><a href="docs/screenshots/notebooks-escuro-en.png"><img src="docs/screenshots/notebooks-escuro-en.png" width="190" alt="Laptops" title="Laptops"></a><br><sub>Laptops</sub></td><td align="center"><a href="docs/screenshots/eac-escuro-en.png"><img src="docs/screenshots/eac-escuro-en.png" width="190" alt="EAC Linux v2" title="EAC Linux v2"></a><br><sub>EAC Linux v2</sub></td><td align="center"><a href="docs/screenshots/inicio-claro-en.png"><img src="docs/screenshots/inicio-claro-en.png" width="190" alt="Light theme" title="Light theme"></a><br><sub>Light theme</sub></td></tr>
</table>

<sub>Click a thumbnail to see the full-size image.</sub>

## Plans

| Plan | What for |
|---|---|
| **Coming from Windows** | Fonts, dual-boot clock, OnlyOffice, Wine, Bottles and the basics |
| **Home and office** | Office, email, printing, passwords, notes, browsers and messengers |
| **Games** | Steam, Epic Games Launcher, Heroic, Lutris, Proton, emulators (including Switch: Lichii, Ryubing and Eden, emulator only), performance tools and your GPU driver |
| **Entertainment** | Players, Spotify, Plex, Kodi and shortcuts for Netflix, Disney+, Prime Video and more |
| **Design and imaging** | Krita, Inkscape, GIMP, Darktable, Blender and CAD |
| **Multimedia production** | Video and audio editing, OBS Studio and virtual camera |
| **Development** | Compilers, Git, containers, Node, Python and VS Code |
| **Virtualization** | QEMU/KVM and VirtualBox |
| **Laptops** | Manufacturer drivers and panels (ASUS ROG/TUF, Surface, TUXEDO, Razer) |

Plans are a starting point: tick the optional items, create your own in **Build my plan**, or do everything item by item in **Advanced mode**.

## Also in FAP

- **Advanced mode:** every item in sessions, with search, **Preview**, **Apply** and **Undo**, and multi-select.
- **Graphics card and Secure Boot:** guide for AMD, Intel and NVIDIA, with creation and enrolment of the driver signing key.
- **Update notices:** pick the days of the month (5, 10, 15, 20, 25) when your desktop's update icon shows up; on other days it stays off, and the store and terminal stay free.
- **EAC Linux v2:** one screen with requirements, tweaks (a separate "Fedora-EAC" boot entry) and undo. It runs the same checks as Bazzite's `ujust check-anticheat` and, **new in 2.1.2**, lists the computer's MOK keys, explains each one, and can remove (with a backup) and restore the ones EAC does not recognise. FAP prepares the system but **does not guarantee** a game will work. Details in [docs/EAC-E-CHAVES-SECURE-BOOT.md](docs/EAC-E-CHAVES-SECURE-BOOT.md) (Portuguese).
- **Updates:** FAP tells you on the home screen when a new version exists and only updates after you click (the notice can be turned off).
- **Light or dark theme**, in **English** and **Portuguese (Brazil)**.

## For Terminal users

```bash
/usr/lib/fap/install.sh --update       # update FAP
/usr/lib/fap/install.sh --uninstall    # uninstall FAP (what it installed stays; if per-day update notices are set up, it asks whether to restore the default)
fap perfis                             # list the ready-made plans
fap previa jogos                       # show what would be done
fap aplicar meu-plano.json             # apply an exported plan
fap exportar-sh jogos                  # the same plan as a script
```

## Security

- The server listens only on `127.0.0.1`. The browser never sends commands: only item ids, which come from a closed catalogue.
- One authorization per plan, via polkit, for a helper that only accepts ids.
- Every removal shows a preview of what goes away with it.
- The code is open: read the catalogue in `manifesto/itens.json`.

## License

GPL-3.0. Inter and JetBrains Mono fonts under the SIL Open Font License (in `web/fonts/`).

## Acknowledgements

FAP is developed by [vitaotub](https://github.com/vitaotub), with help from people who give ideas, testing and feedback. Thank you!

| | Who | Helped with |
|---|---|---|
| <img src="web/img/colaboradores/fgc.jpg" width="56" alt="FGC"> | **FGC**: [YouTube @FGC_0647](https://www.youtube.com/@FGC_0647) · [Telegram @FoxtrotGolfCharlie](https://t.me/FoxtrotGolfCharlie) | All NVIDIA graphics card testing (RTX 5060) and testing of the whole FAP |
| <img src="web/img/colaboradores/paulinho.jpg" width="56" alt="Paulinho Soares"> | **Paulinho Soares**: [Telegram @Paulim_Tec](https://t.me/Paulim_Tec) | Testing and bug reports |

The list also appears in **Advanced mode → About FAP → Acknowledgements** (file `web/colaboradores.json`).
