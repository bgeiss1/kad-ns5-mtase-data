/* Interactive trajectory viewer (NGL). One call per system; the data is only
   fetched when the collapsible section is first opened. */
function kadViewer(opts) {
  var host = document.getElementById(opts.id);
  if (!host || host.dataset.loaded) return;
  host.dataset.loaded = "1";
  window.KAD = window.KAD || {};
  var stage = new NGL.Stage(opts.id, { backgroundColor: "white" });
  window.addEventListener("resize", function () { stage.handleResize(); });
  var status = document.getElementById(opts.id + "-status");
  status.textContent = "loading structure...";

  stage.loadFile(opts.pdb).then(function (o) {
    var keyExpr = opts.keyres.map(String).join(" or ");
    o.addRepresentation("cartoon", {
      sele: "polymer", color: "lightgrey", opacity: 0.5, side: "front"
    });
    o.addRepresentation("licorice", {
      sele: "(" + keyExpr + ") and sidechainAttached and not hydrogen",
      colorScheme: "element", colorValue: "cyan", radiusScale: 0.7
    });
    o.addRepresentation("licorice", {
      sele: "25 and sidechainAttached and not hydrogen",
      color: "red", radiusScale: 0.8
    });
    o.addRepresentation("licorice", {
      sele: "[" + opts.lig + "] and not hydrogen",
      colorScheme: "element", radiusScale: 1.1
    });
    o.addRepresentation("licorice", {
      sele: "[SAM] and not hydrogen", color: "orange", radiusScale: 0.7
    });
    if (opts.mg) {
      o.addRepresentation("spacefill", { sele: "[MGA]", color: "green", radiusScale: 0.4 });
    }
    o.addRepresentation("contact", {
      sele: "[" + opts.lig + "] or polymer",
      masterModelIndex: 0, weakHydrogenBond: false, hydrogenBond: true,
      hydrophobic: false, halogenBond: false, ionicInteraction: false,
      metalCoordination: false, cationPi: false, piStacking: false,
      maxHydrophobicDist: 0, radiusSize: 0.06,
      filterSele: ["[" + opts.lig + "]", "polymer"]
    });

    // Default view, and a way back to it: NGL's right-drag slabs the scene and
    // there is no built-in undo for that.
    var CLIP = { clipNear: 0, clipFar: 100, clipDist: 10, fogNear: 50, fogFar: 100 };
    function resetView() {
      stage.setParameters(CLIP);
      o.autoView(0);
      stage.viewerControls.zoom(0.4);
    }
    resetView();
    document.getElementById(opts.id + "-reset").addEventListener("click", resetView);

    status.textContent = "loading trajectory...";
    NGL.autoLoad(opts.xtc).then(function (frames) {
    // Running mean over the same window the rendered videos use, so the two
    // move at the same rate. NGL has no built-in trajectory smoothing.
    var W = opts.smooth || 1;
    if (W > 1) {
      var raw = frames.coordinates, n = raw.length, half = Math.floor(W / 2), sm = [];
      for (var i = 0; i < n; i++) {
        var lo = Math.max(0, i - half), hi = Math.min(n - 1, i + half);
        var acc = new Float32Array(raw[i].length), c = 0;
        for (var j = lo; j <= hi; j++) {
          var f = raw[j];
          for (var a = 0; a < acc.length; a++) acc[a] += f[a];
          c++;
        }
        for (var b = 0; b < acc.length; b++) acc[b] /= c;
        sm.push(acc);
      }
      frames.coordinates = sm;
    }
    var te = o.addTrajectory(frames, { initialFrame: 0 });
    var traj = te.trajectory;
    window.KAD[opts.id] = { stage: stage, comp: o, traj: traj };
    var slider = document.getElementById(opts.id + "-slider");
    var label = document.getElementById(opts.id + "-label");
    var btn = document.getElementById(opts.id + "-play");
    function ready(n) {
      if (!n) return;
      slider.max = n - 1;
      slider.disabled = false;
      btn.disabled = false;
      status.textContent = n + " frames, " + (opts.dt || 1) + " ns apart";
      label.textContent = "0.0 ns";
    }
    traj.signals.countChanged.add(ready);
    ready(traj.frameCount || frames.coordinates.length);
    traj.signals.frameChanged.add(function (i) {
      slider.value = i;
      label.textContent = (i * (opts.dt || 1)).toFixed(1) + " ns";
    });
    slider.addEventListener("input", function () {
      if (player.isRunning) player.pause();
      traj.setFrame(parseInt(slider.value, 10));
    });
    var player = new NGL.TrajectoryPlayer(traj, { step: 1, timeout: 60, mode: "loop" });
    btn.addEventListener("click", function () {
      player.toggle();
      btn.textContent = player.isRunning ? "Pause" : "Play";
    });
    }).catch(function (e) { status.textContent = "trajectory failed: " + e; });
  }).catch(function (e) {
    status.textContent = "could not load: " + e;
  });
}
