# Plasma Always-Floating Panel Patch

This project keeps Plasma 6 panels floating through a user-local shell-package
override and a narrowly scoped KWin resize workaround.

## Hard invariants

- Never modify `/usr` or require root. Patch a fresh copy of the current system
  `org.kde.plasma.desktop` package under the user's data directory.
- Repository implementation is the single self-contained
  `plasma-always-floating-panel-patch` executable. Its embedded KWin payload is
  materialized as a temporary package only while `kpackagetool6` consumes it.
  Installed overrides, scripts, units, cached QML, and thickness state are
  generated/user state.
- Patch application is all-or-nothing. Every marker and expected count must
  match. If current `Panel.qml` drifts, install a clean unpatched copy and warn;
  never retain a stale or partially patched override.
- Preserve the staged swap and ownership stamp. Never overwrite an existing
  user shell package that was not created by this tool.
- Install/uninstall remain symmetric: record only the thickness delta added by
  the tool, subtract that delta on uninstall, and preserve later user changes.
- The refresh unit must recopy the current system package before plasmashell
  starts, so a Plasma update cannot leave a stale shadow copy.
- The KWin script affects interactive resize edges only, uses the correct
  screen's MaximizeArea, and leaves ordinary window movement native.
- Do not claim support beyond measured Plasma/version/session combinations.
  Keep GPL-2.0-or-later licensing and SPDX notices intact.

## Verification

```bash
bash -n plasma-always-floating-panel-patch
sed -n "/<<'KWIN_JAVASCRIPT'/,/^KWIN_JAVASCRIPT$/p" plasma-always-floating-panel-patch | sed '1d;$d' | node --check -
sed -n "/<<'KWIN_METADATA'/,/^KWIN_METADATA$/p" plasma-always-floating-panel-patch | sed '1d;$d' | jq empty
./plasma-always-floating-panel-patch help
```

Behavioral changes also require an authorized install → status → uninstall
round-trip in a disposable Plasma user session, including upstream-drift and
pre-existing-override failure cases.
