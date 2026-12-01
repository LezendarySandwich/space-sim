import threeArt from './assets/preset-three.webp'
import binaryArt from './assets/preset-binary.webp'
import solarArt from './assets/preset-solar.webp'
import blankArt from './assets/preset-blank.webp'
import { PRESETS } from './presets'
import { SPEEDS, type PresetId } from './model'

const paths: Record<string, string> = {
  orbit: '<ellipse cx="12" cy="12" rx="10" ry="4.8" transform="rotate(-38 12 12)"/><circle cx="12" cy="12" r="3.4"/><circle cx="19" cy="5.3" r="1.6" fill="currentColor" stroke="none"/>',
  sound: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  muted: '<path d="M11 5 6 9H3v6h3l5 4zM16 9l6 6m0-6-6 6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1.2.7-1.5 1.1-1.5 2.3m0 3v.1"/>',
  down: '<path d="m7 10 5 5 5-5"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zm-9 9 9 5 9-5m-18 4 9 5 9-5"/>',
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10m-5-17 10 5"/>',
  check: '<path d="m5 12 4.5 4.5L19 7"/>',
  parameters: '<path d="M4 7h5m4 0h7M4 17h10m4 0h2"/><circle cx="11" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>',
  mouse: '<rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 3v6"/>',
  hand: '<path d="M8 13V6a1.5 1.5 0 1 1 3 0v6-8a1.5 1.5 0 1 1 3 0v8-6a1.5 1.5 0 1 1 3 0v7-4a1.5 1.5 0 1 1 3 0v5a8 8 0 0 1-8 8c-3 0-4.3-1.8-6-4l-3-4a1.4 1.4 0 0 1 2-1.9z"/>',
  fit: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/><circle cx="12" cy="12" r="2.3"/>',
  home: '<path d="m3 11 9-8 9 8M5.5 10v10h5v-6h3v6h5V10"/>',
  history: '<path d="M3 5v5h5m-5 0a9 9 0 1 1 .8 7M12 7v5l3 2"/>',
  lens: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5m-13-11h5m-2.5-2.5v5"/>',
  focus: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  trails: '<path d="M3 18c3-12 6 3 11-8 1.8-4 4-6 7-6M3 13c5-9 6 1 10-5"/>',
  tag: '<path d="M3 4h9l9 9-8 8-10-10z"/><circle cx="7.7" cy="8" r="1"/>',
  grid: '<path d="M3 7h18M3 16h18M7 3v18m9-18v18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  pause: '<path d="M7 5h3v14H7zm7 0h3v14h-3z" fill="currentColor" stroke="none"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
  rewind: '<path d="M4 5v14m7-13-7 6 7 6zm9 0-7 6 7 6z"/>',
  step: '<path d="m6 5 10 7-10 7zM19 5v14"/>',
  speed: '<path d="M3 18a9 9 0 1 1 18 0M12 14l5-5"/><circle cx="12" cy="14" r="1.3"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  cursor: '<path d="m4 3 6 17 3-7 7-3z"/>',
  edit: '<path d="m13.5 5.5 5 5M4 15l-1 6 6-1L20 9a2 2 0 0 0-5-5z"/>',
  vector: '<path d="m5 18 13-13m-6 0h6v6"/><circle cx="5" cy="18" r="2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  flight: '<path d="m12 3 7 17-7-4-7 4zM12 3v13"/>',
  telescope: '<path d="m3 12 11-7 3 5-11 7zm10-6 4-3 4 6-4 2M11 14l-4 7m6-8 3 8"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.2m4 0h.2m4 0h.2M18 9h.2M7 14h10"/>',
}
export function icon(name: string, size = 18) {
  return '<svg aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + paths[name] + '</svg>'
}

const presetArt: Record<PresetId, string> = { three: threeArt, binary: binaryArt, solar: solarArt, blank: blankArt }
function presetCard(id: PresetId) {
  return '<button class="preset-card" data-preset="' + id + '" aria-pressed="' + (id === 'three') + '">' +
    '<img class="preset-art" src="' + presetArt[id] + '" alt="" width="480" height="180">' +
    '<span class="preset-check">' + icon('check',9) + '</span><span class="preset-name">' + PRESETS[id].name + '</span></button>'
}
function switchRow(id: string, glyph: string, name: string, checked = true) {
  return '<button type="button" class="switch-row" id="' + id + '" role="switch" aria-checked="' + checked + '">' + icon(glyph,16) + '<span>' + name + '</span><i class="switch"></i></button>'
}
export function iconButton(id: string, glyph: string, label: string, extra = '') {
  return '<button type="button" id="' + id + '" class="icon-button ' + extra + '" aria-label="' + label + '" title="' + label + '">' + icon(glyph) + '</button>'
}

export function buildUI() {
  document.querySelector('#app')!.innerHTML = `
    <header class="topbar"><div class="brand"><span class="brand-icon">${icon('orbit',32)}</span><span>Orbital</span></div><span class="brand-divider"></span><span class="product-name">Gravity sandbox</span>
      <div class="header-actions"><div class="popover-host"><button class="header-button" id="audio-toggle" aria-expanded="false" aria-controls="audio-panel">${icon('sound')}<span>Sound</span>${icon('down',13)}</button>
        <div class="popover audio-panel" id="audio-panel" hidden><h2>Sound settings</h2><button id="mute-button" class="switch-row" role="switch" aria-checked="false"><span>Mute effects</span><i class="switch"></i></button><label class="volume-caption" for="volume">Volume <output id="volume-value"></output></label><input type="range" min="0" max="100" id="volume" aria-label="Sound volume"></div></div>
      <span class="action-divider"></span><button class="header-button" id="guide-open">${icon('help')}<span>Guide</span></button></div>
    </header>
    <main class="workspace rail-hidden"><button class="drawer-shade" aria-label="Close system panel" hidden></button>
      <aside class="sidebar" id="system-panel" aria-label="System panel">
        <section class="library"><div class="section-heading"><h2>System presets</h2><button id="hide-system" class="rail-toggle" title="Hide system panel" aria-label="Hide system panel">${icon('panel',15)}</button></div><div class="preset-grid">${(['three','binary','solar','blank'] as PresetId[]).map(presetCard).join('')}</div></section>
        <section class="body-section"><div class="section-heading"><h2>System bodies</h2><span class="count" id="body-count">3</span></div><div class="body-list" id="body-list"></div><button id="add-body" class="add-body">${icon('plus',17)}Add body <kbd>N</kbd></button></section>
        <section class="display-section"><div class="section-heading"><h2>Display</h2>${icon('parameters',16)}</div>${switchRow('trails-switch','trails','Orbit trails')}${switchRow('labels-switch','tag','Body labels')}${switchRow('grid-switch','grid','Reference grid',false)}</section>
      </aside>
      <section id="stage" class="stage" aria-label="Simulation viewport">
        <div class="stage-heading"><div id="run-state" class="state-chip"><i></i><span>RUNNING</span></div><h1 id="system-title">Three-body system</h1>
          <div class="solar-framing" id="solar-framing" role="group" aria-label="Solar System framing" hidden>
            <button id="frame-all" aria-pressed="true" title="Frame all bodies in the Solar System">Whole system</button>
            <button id="frame-inner" aria-pressed="false" title="Frame Mercury, Venus, Earth and Mars">Inner planets</button>
          </div></div>
        <div class="view-tools">
          <button class="small dark-button mobile-system" id="open-system" aria-expanded="false" aria-controls="system-panel">${icon('panel',15)}System</button>
          <div class="popover-host reference-host"><button id="reference-toggle" class="small dark-button" aria-expanded="false" aria-controls="reference-panel" aria-label="Camera reference, System center">${icon('focus',16)}<span id="reference-name">System center</span>${icon('down',12)}</button>
            <div class="popover reference-options" id="reference-panel" hidden><h2 id="reference-heading">Camera reference</h2><div id="reference-list" role="group" aria-label="Reference points"></div>${switchRow('relative-trails','trails','Body-relative trails')}<button id="face-reference" class="reference-closeup" hidden>${icon('focus',15)}<span>Face reference</span></button><button id="reference-closeup" class="reference-closeup" hidden>${icon('lens',15)}View close-up</button></div></div>
          <div class="popover-host"><button id="view-toggle" class="small dark-button" aria-expanded="false" aria-controls="view-panel">${icon('cube',15)}<span id="view-name">3D view</span>${icon('down',12)}</button><div class="popover view-options" id="view-panel" hidden><button data-view="perspective">3D perspective</button><button data-view="top">Top-down</button><button id="cape-visit" hidden>Fly past Lantern Cape</button><button id="rift-visit" hidden>Approach Cinder Rift</button></div></div></div>
        <div class="camera-dock" role="group" aria-label="Camera controls">
          <div class="camera-mode" role="group" aria-label="Camera mode"><button id="camera-fly" aria-label="Fly spacecraft" aria-pressed="false" title="Free flight">${icon('flight',17)}<span>Fly</span></button><button id="camera-orbit" aria-label="Orbit camera" aria-pressed="true" title="Drag to orbit">${icon('orbit',17)}<span>Orbit</span></button><button id="camera-pan" aria-label="Pan camera" aria-pressed="false" title="Drag to pan">${icon('hand',16)}<span>Pan</span></button></div>
          <i class="dock-divider"></i>
          ${iconButton('zoom-out','minus','Zoom out')}<output id="zoom-level" aria-label="Camera zoom">1.0×</output>${iconButton('zoom-in','plus','Zoom in')}
          <i class="dock-divider"></i><button id="fit" class="home-button" aria-label="Fit system to view" title="Home view (H)">${icon('home',16)}<span>Home</span></button>
        </div>
        <button id="flight-bearing" class="flight-bearing" hidden><i>${icon('flight',17)}</i><span></span><small></small></button>
        <div class="flight-stick" id="flight-stick" role="group" aria-label="Flight thrust pad" hidden><i></i><span>Thrust</span></div>
        <div class="guide-hint" id="scene-hint"><i class="desktop-glyph">${icon('mouse',15)}</i><i class="touch-glyph">${icon('hand',15)}</i><span class="desktop-hint"><span id="drag-hint">Drag to orbit</span> <b>·</b> Scroll to zoom <b>·</b> Select a body to edit</span><span class="touch-hint"><span id="touch-flight-hint"></span>Tap a body to edit <b>·</b> Pinch to zoom</span></div>
        <div class="compass" aria-hidden="true"><svg viewBox="0 0 66 60"><g id="axis-x"><path/><text>X</text></g><g id="axis-y"><path/><text>Y</text></g><g id="axis-z"><path/><text>Z</text></g><circle cx="32" cy="32" r="2.1" fill="#c3d0d9"/></svg></div>
        <button class="mobile-add" id="mobile-add" aria-label="Add body" title="Add body">${icon('plus',18)}<span>Add body</span></button>
        <div class="mode-banner" id="mode-banner" hidden><span id="mode-help"></span><button id="cancel-mode" aria-label="Cancel placement" title="Cancel">${icon('close',15)}</button></div>
        <div class="empty-scene" id="empty-scene" hidden>${icon('orbit',38)}<h2>Create a system</h2><p>Place a star, then give it planets.</p><button class="primary" id="first-body">${icon('plus',16)}Add body</button></div>
        <div class="popover inspector" id="inspector" aria-label="Body inspector" hidden></div>
        <div class="toast" role="status" id="toast"></div>
      </section>
    </main>
    <section class="timeline" aria-label="Simulation timeline">
      <div id="history-panel" class="history-panel" hidden><div class="history-caption"><h2>Recorded history</h2><span id="history-hint">Drag to revisit a moment</span><button id="history-placement" type="button" hidden>${icon('history',14)}<span></span></button></div>
        <div class="scrub-row"><span id="range-start">0 d</span><div class="scrub-track"><div id="ruler-days" aria-hidden="true"></div><i id="placement-tick" aria-hidden="true" hidden></i><input id="scrubber" type="range" min="0" max="1" value="0" step="1" aria-label="Rewind history"></div><span id="range-end">0 d</span></div></div>
      <div class="transport-row"><div class="time-tools"><div class="day-readout">${icon('clock',15)}<span>Day</span><output id="day-output">0</output></div>
        <button id="history-toggle" class="history-button" aria-expanded="false" aria-controls="history-panel" title="Pause and review history">${icon('history',15)}History${icon('down',12)}</button></div>
      <div class="transport"><button id="rewind" class="transport-button" title="Rewind to earliest retained state" aria-label="Rewind to start">${icon('rewind',16)}<span>Rewind</span></button><button id="play" class="primary play-button" aria-label="Pause simulation">${icon('pause',16)}<span>Pause</span></button><button id="step" class="transport-button" title="Pause and advance one step" aria-label="Single step">${icon('step',15)}<span>Step</span></button></div>
      <div class="speed"><span class="speed-label">${icon('speed',15)}<span>Speed</span></span><div class="speed-options" role="group" aria-label="Playback speed">${SPEEDS.map(s => '<button data-speed="'+s+'" aria-pressed="'+(s===1)+'" aria-label="'+s+' times speed">'+s+'×</button>').join('')}</div></div></div>
    </section>
    <dialog id="guide"><div class="dialog-heading"><div class="guide-symbol">${icon('orbit',25)}</div>${iconButton('guide-close','close','Close guide')}</div><h2>Sandbox guide</h2>
      <div class="guide-item">${icon('cursor')}<div><h3>Change an orbit</h3><p>Select a body in space or in the list. Drag its velocity handle, or enter exact values in the inspector.</p></div></div>
      <div class="guide-item">${icon('plus')}<div><h3>Place a planet</h3><p>Choose Add body. Press in the scene to place it, drag to aim, then release to launch. A tap gives it an orbital velocity around the strongest nearby body. Near the horizon, the height guide shows how far above or below the orbital plane you are placing it.</p></div></div>
      <div class="guide-item">${icon('rewind')}<div><h3>Try a different path</h3><p>Open History to pause. Drag the playhead, or use the named launch or placement to jump to its exact day. Press the same button to compare before and after. Edit a body or place another to start a different future.</p></div></div>
      <div class="guide-item">${icon('mouse')}<div><h3>Move the camera</h3><p>In Fly, drag to look. Use WASD to fly, Q and E to descend and rise, and Shift to boost. On touch, steer with one finger while moving the thrust pad with another. In Fly, choose a reference to match its motion. Thrust and look still work. Tap its edge bearing to face it again. Orbit and Pan move around the reference. Scroll, pinch, or use the zoom buttons to move closer. Tap the amber-lit headland on Pelagos, or choose Fly past Lantern Cape in 3D view. Steer or thrust to take over. On Ember, Approach Cinder Rift brings you over the glowing fault and leaves you in matched flight. Double-click a planet for a close-up. In the Solar System, Inner planets frames Mercury through Mars. Home fits the whole system.</p></div></div>
      <div class="guide-item">${icon('trails')}<div><h3>Read a moving reference</h3><p>Inspect or aim a body to see its fading orbit. When you follow a body, the inspected path and launch preview are relative to it. Toggle Body-relative trails in the reference menu to see paths through the whole system. Aiming the reference body itself shows its path through the system.</p></div></div>
      <div class="shortcuts"><span><kbd>Space</kbd> Play / pause</span><span><kbd>N</kbd> Add body</span><span><kbd>F</kbd> Close-up</span><span><kbd>H</kbd> Home</span></div>
      <p class="guide-credit">Earth and cloud imagery by NASA Goddard Space Flight Center / Reto Stöckli and Robert Simmon. Lunar terrain by NASA’s Scientific Visualization Studio. <a href="./docs/licenses/planetary.md" target="_blank" rel="noreferrer">Image credits</a></p><button id="guide-done" class="primary">Back to sandbox</button></dialog>`
}
