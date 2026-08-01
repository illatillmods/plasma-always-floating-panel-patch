// SPDX-License-Identifier: GPL-2.0-or-later

const EDGE_HINT = 24;
const resizeOperations = new Map();

function copyGeometry(geometry) {
    return {
        x: geometry.x,
        y: geometry.y,
        width: geometry.width,
        height: geometry.height,
    };
}

function resizingEdges(geometry, cursor) {
    const right = geometry.x + geometry.width;
    const bottom = geometry.y + geometry.height;
    const leftDistance = Math.abs(cursor.x - geometry.x);
    const rightDistance = Math.abs(cursor.x - right);
    const topDistance = Math.abs(cursor.y - geometry.y);
    const bottomDistance = Math.abs(cursor.y - bottom);
    const edgeBand = Math.min(EDGE_HINT, geometry.width / 3, geometry.height / 3);
    const nearHorizontalEdge = Math.min(leftDistance, rightDistance) <= edgeBand;
    const nearVerticalEdge = Math.min(topDistance, bottomDistance) <= edgeBand;
    const edges = { left: false, top: false, right: false, bottom: false };

    if (nearHorizontalEdge || nearVerticalEdge) {
        if (nearHorizontalEdge) {
            edges[leftDistance <= rightDistance ? "left" : "right"] = true;
        }
        if (nearVerticalEdge) {
            edges[topDistance <= bottomDistance ? "top" : "bottom"] = true;
        }
        return edges;
    }

    // Alt+right-drag can begin anywhere inside a window. Match KWin's thirds-based gravity.
    const x = cursor.x - geometry.x;
    const y = cursor.y - geometry.y;
    const left = x < geometry.width / 3;
    const rightThird = x >= 2 * geometry.width / 3;
    const top = y < geometry.height / 3;
    const bottomThird = y >= 2 * geometry.height / 3;

    if (top) {
        edges.top = true;
        if (left) {
            edges.left = true;
        } else if (rightThird) {
            edges.right = true;
        }
    } else if (bottomThird) {
        edges.bottom = true;
        if (left) {
            edges.left = true;
        } else if (rightThird) {
            edges.right = true;
        }
    } else {
        edges[x < geometry.width / 2 ? "left" : "right"] = true;
    }
    return edges;
}

function shouldSnap(value, target, positiveDirection) {
    const distance = Math.abs(value - target);
    if (distance === 0 || distance >= options.borderSnapZone) {
        return false;
    }
    return !options.snapOnlyWhenOverlapping
        || (positiveDirection ? value > target : value < target);
}

function snapResize(window, geometry) {
    const operation = resizeOperations.get(window);
    if (!operation || operation.applying || !window.resize || options.borderSnapZone <= 0) {
        return;
    }

    const output = workspace.screenAt({
        x: geometry.x + geometry.width / 2,
        y: geometry.y + geometry.height / 2,
    });
    const nativeOutput = workspace.screenAt({
        x: window.width / 2,
        y: window.height / 2,
    });
    if (!output || output === nativeOutput) {
        return;
    }

    const desktop = workspace.currentDesktopForScreen(output) || workspace.currentDesktop;
    const area = workspace.clientArea(KWin.MaximizeArea, output, desktop);
    const areaRight = area.x + area.width;
    const areaBottom = area.y + area.height;
    const snapped = copyGeometry(geometry);
    let changed = false;

    if (operation.edges.left && shouldSnap(snapped.x, area.x, false)) {
        const fixedRight = snapped.x + snapped.width;
        snapped.x = area.x;
        snapped.width = fixedRight - snapped.x;
        changed = true;
    }
    if (operation.edges.right
        && shouldSnap(snapped.x + snapped.width, areaRight, true)) {
        snapped.width = areaRight - snapped.x;
        changed = true;
    }
    if (operation.edges.top && shouldSnap(snapped.y, area.y, false)) {
        const fixedBottom = snapped.y + snapped.height;
        snapped.y = area.y;
        snapped.height = fixedBottom - snapped.y;
        changed = true;
    }
    if (operation.edges.bottom
        && shouldSnap(snapped.y + snapped.height, areaBottom, true)) {
        snapped.height = areaBottom - snapped.y;
        changed = true;
    }

    if (changed && snapped.width > 0 && snapped.height > 0) {
        operation.applying = true;
        try {
            window.frameGeometry = snapped;
        } finally {
            operation.applying = false;
        }
    }
}

function watchWindow(window) {
    if (window.specialWindow) {
        return;
    }

    window.interactiveMoveResizeStarted.connect(() => {
        resizeOperations.delete(window);
        if (!window.resize || !window.resizeable || workspace.screens.length < 2) {
            return;
        }
        resizeOperations.set(window, {
            applying: false,
            edges: resizingEdges(copyGeometry(window.frameGeometry), workspace.cursorPos),
        });
    });
    window.interactiveMoveResizeStepped.connect(geometry => snapResize(window, geometry));
    window.interactiveMoveResizeFinished.connect(() => resizeOperations.delete(window));
    window.closed.connect(() => resizeOperations.delete(window));
}

workspace.windowList().forEach(watchWindow);
workspace.windowAdded.connect(watchWindow);
