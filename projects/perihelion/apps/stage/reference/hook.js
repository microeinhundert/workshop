// The hook of the reference commands (`stage reference capture` and `bench`), appended to the end of the module
// script of a temporary copy of Perihelion.html; the vendored page itself stays as its author published it. Inside the
// module it reads and sets the module's own state (view, time, paused, zoom, yaw, pitch, the dust's airTime) and calls
// the page's own show(), so every frame is one the page itself draws at that time. It exposes window.__peri:
//   freeze()                                stops the page's own loop from drawing and hides the nav bar
//   renderer()                              the WebGL renderer string, such as the M2 Max's ANGLE Metal renderer
//   frame(view, seconds)                    draws the view at that time of the score, returning once the GPU is done
//   bench({ view, from, warmup, seconds })  runs the score as the page's loop does, uncapped, from `from` seconds, and
//                                           resolves with the animation frames' timestamps (ms) after `warmup` seconds
{
  const START = 2.8;
  // The page sums the dust's drift from load, while time starts at 2.8 and wraps at 90: on the first pass through the
  // score it is this at time t, so a frame depends on (view, t) alone.
  const airTimeAt = (t) => (((t - START) % 90) + 90) % 90;
  // Selects a view as the page's nav buttons do.
  const select = (next) => {
    if (next === view) return;
    btn[view].className = '';
    view = next;
    C.zoom = zoom = 1;
    C.updateProjectionMatrix();
    btn[next].className = 'on';
    yaw = pitch = 0;
  };
  // Chrome's gl.finish() is only a flush; reading one pixel back returns once the GPU has run everything queued.
  const pixel = new Uint8Array(4);
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  window.__peri = {
    freeze() {
      paused = true;
      nav.style.display = 'none';
      clearTimeout(hide);
    },
    renderer() {
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    },
    frame(next, seconds) {
      select(next);
      time = seconds;
      dustMat.uniforms.airTime.value = airTimeAt(seconds);
      show(seconds);
      sync();
    },
    bench({ view: next, from, warmup, seconds }) {
      select(next);
      time = from;
      let air = airTimeAt(from);
      dustMat.uniforms.airTime.value = air;
      return new Promise((resolve) => {
        const stamps = [];
        let first = null;
        let last = 0;
        // What the page's own loop does each frame: dt = min(0.5, Δ), airTime += dt, time = (time + dt) % 90, show().
        const tick = (now) => {
          if (first === null) {
            first = last = now;
            requestAnimationFrame(tick);
            return;
          }
          const dt = Math.min(0.5, (now - last) * 0.001);
          last = now;
          air += dt;
          time = (time + dt) % 90;
          dustMat.uniforms.airTime.value = air;
          show(time);
          const elapsed = (now - first) * 0.001;
          if (elapsed >= warmup) stamps.push(now);
          if (elapsed < warmup + seconds) requestAnimationFrame(tick);
          else resolve(stamps);
        };
        requestAnimationFrame(tick);
      });
    },
  };
}
