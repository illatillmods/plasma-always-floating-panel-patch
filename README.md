# plasma-always-floating-panel-patch

Keep KDE Plasma 6 panels floating **all the time**, including when a window is maximized.

By default a floating Plasma panel only floats while nothing is behind it. The moment a window
touches it, it animates flush against the screen edge — margins gone, corners square. This patch
stops that.

It also makes maximized windows end exactly at the panel's edge. Plasma reserves only the panel's
`thickness` but draws a floating panel offset inwards by the gap, so the panel overhangs the
reserved area and covers the last few pixels of any maximized window. This lines the two up.

Dragging benefits from KWin's border snap zone, which now ends at the panel's visible edge rather
than a line hidden underneath it. KWin's resize path can choose the wrong work area on a
multi-monitor layout, so `install` also enables a small KWin script that applies the same border
snap to the actively resized edges using the correct screen.

Upstream declined the feature: [bug 462838][bug] is *RESOLVED INTENTIONAL*, so there will not be
a setting for it.

## Install

```sh
git clone https://github.com/illatillmods/plasma-always-floating-panel-patch.git && ./plasma-always-floating-panel-patch/plasma-always-floating-panel-patch install
```

That patches, enables the resize-snap workaround and update hook, and restarts the shell. **No
root required.** The clone is disposable afterwards — the script installs itself to
`~/.local/bin`.

Your panels keep the size they had. Since the gap now comes out of the panel's own thickness,
`install` grows each floating panel's thickness by the gap to compensate — the visible bar is
unchanged and the extra reserved space is what pulls maximized windows back to the panel's edge.
The amount is recorded and handed back on `uninstall`.

If your theme's gap isn't 8px, set `PLASMA_FLOATING_GAP` before installing. If you add a panel
later, or plasmashell wasn't running at install time, run `plasma-always-floating-panel-patch
adjust`.

Your panel needs **Floating** already enabled (right-click panel → Show Panel Configuration).
This changes *when* it floats, not *whether* it can.

```sh
plasma-always-floating-panel-patch status      # what's installed
plasma-always-floating-panel-patch uninstall   # remove everything
```

## How it works

Plasma's panel is QML on disk, not compiled code. One line in `contents/views/Panel.qml` drives
the de-float:

```diff
-    property bool touchingWindowDirect: visibleWindowsModel.count > 0
+    property bool touchingWindowDirect: false
```

That property feeds `touchingWindow`, which the state machine below it uses to drive
`floatingnessTarget` to `0`. Pinned to `false`, the panel stays floating.

The alignment is the same file. The strut KWin reserves is `panel.thickness`, computed in C++ and
not reachable from QML, so the panel's background is anchored to the screen-edge side and the gap
is taken out of the drawn thickness instead of hanging over the reserved area:

```diff
-        y: root.bottomEdge ? root.fixedTopFloatingPadding + root.fixedBottomFloatingPadding * (1 - root.floatingness) : root.topFloatingPadding
+        y: root.bottomEdge ? root.fixedTopFloatingPadding + root.fixedBottomFloatingPadding : root.topFloatingPadding
-        height: root.verticalPanel ? ... : panel.thickness
+        height: root.verticalPanel ? ... : panel.thickness - root.outerFloatingPadding
```

`outerFloatingPadding` is added by the patch and collapses to `0` when the panel is not floating,
leaving the stock geometry untouched in that state. The applet area is adjusted to match.

For interactive resizing, the installer materializes an embedded KWin script that watches only
the edges being resized and snaps them to that screen's `MaximizeArea` using KWin's configured
border snap zone. It creates KWin's required package tree temporarily, feeds it to
`kpackagetool6`, then removes the staging tree; the repo's implementation remains one
self-contained executable. This works around [KWin bug 453560][resize-bug]; moving remains
entirely native.

The patch is applied to a **copy** of the shell package in
`~/.local/share/plasma/shells/org.kde.plasma.desktop/`. KPackage prefers `$XDG_DATA_HOME` over
the system prefix, so the copy wins and `/usr` is never touched — which is why no root is needed.

## Surviving Plasma updates

The copy shadows the whole shell package, so it would go stale on the next Plasma release.
`install` enables a systemd **user** unit, ordered before `plasma-plasmashell.service`, that
re-copies from the system package and re-applies the patch at every session start. Since a new
shell package only loads when `plasmashell` restarts, that is exactly the right moment.

No systemd? Run `plasma-always-floating-panel-patch refresh` after a Plasma upgrade.

If the patched line ever stops matching upstream, the script installs a clean **unpatched** copy
and warns loudly rather than leaving a stale one behind — you lose the gap, not your desktop.
`status` will show `patched: no`. Please [open an issue][issues] if that happens.

## Caveats

- It shadows the entire shell package (~60 files). The refresh unit keeps it in sync, but that
  is a real maintenance surface.
- `thickness` changes meaning to include the floating gap, so the visible bar is `thickness - gap`.
  `install` adjusts your panels for this and `uninstall` undoes it, but the number you see in the
  panel settings dialog is now the whole footprint rather than the bar.
- Growing the panels edits your panel configuration. It is recorded in
  `~/.local/state/plasma-always-floating-panel-patch/thickness` and subtracted back on uninstall,
  so a thickness you change yourself in the meantime survives.
- Plasma warns that on X11 with an NVIDIA GPU, floating panels plus adaptive opacity hurt window
  drag performance. That is upstream's warning about floating panels generally, not this patch.

## Alternatives

- **[Panel Colorizer][colorizer]** can *simulate* an always-floating panel by drawing a custom
  background on a still-docked panel. Needs a widget in the panel and a C++ plugin, but is far
  more configurable if you want broad panel theming.
- **[tile-gaps][tilegaps]** adds gaps around every window so nothing ever touches the panel. It
  works by side effect and imposes a tiling look on everything.

This patch flips the real state machine instead of painting over it.

## Tested on

Plasma 6.7.3, Wayland, CachyOS. One machine, one version — not a support matrix. The mechanism
is not distro-specific and should hold across Plasma 6.x; reports from other setups welcome.

## License

[GPL-2.0-or-later](LICENSE), matching `Panel.qml` upstream, from which the patched line derives.

[bug]: https://bugs.kde.org/show_bug.cgi?id=462838
[resize-bug]: https://bugs.kde.org/show_bug.cgi?id=453560
[colorizer]: https://github.com/luisbocanegra/plasma-panel-colorizer
[tilegaps]: https://github.com/nclarius/tile-gaps
[issues]: https://github.com/illatillmods/plasma-always-floating-panel-patch/issues
