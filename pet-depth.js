(() => {
  'use strict';

  // Positions use image coordinates with (0, 0) at the top left of fox-3d.webp.
  const vertex = `
    attribute vec2 uv;
    uniform vec2 look, fit;
    uniform float pose;
    varying vec2 tex;
    float mound(vec2 center, vec2 radius) {
      vec2 d = (uv - center) / radius;
      return exp(-dot(d, d));
    }
    void main() {
      tex = uv;
      float head = (1.0 - smoothstep(.51, .66, uv.y))
                 * mound(vec2(.37, .32), vec2(.50, .48));
      float muzzle = mound(vec2(.348, .422), vec2(.145, .098));
      float eyes = mound(vec2(.234,.359),vec2(.084,.071))
                 + mound(vec2(.467,.397),vec2(.084,.071));
      float ears = mound(vec2(.095,.12),vec2(.08,.14))
                 + mound(vec2(.70,.18),vec2(.11,.10));
      float chest = mound(vec2(.34,.71),vec2(.23,.15));
      float tail = mound(vec2(.82,.57),vec2(.22,.31)) * (1.0 - smoothstep(.64,.96,uv.y));
      vec2 p = uv;
      p += look * vec2(1.0,.66) * (.036*head + .033*muzzle + .009*eyes + .007*chest);
      // Slightly shorten the far cheek as the rounded snout turns.
      p.x -= look.x * look.x * head * (uv.x - .35) * .072;
      p.y += look.x * head * (uv.x - .35) * .048;
      // The head tilts from the neck. Ear tips and the tail move separately.
      p += pose * head * vec2(-.095*(uv.y-.57), .078*(uv.x-.35) - .017);
      p.y += ears * (.013*look.y - .019*pose);
      p.x += tail * (.036*pose - .017*look.x);
      p.y -= tail * (.012*look.y + .009*pose);
      gl_Position = vec4((p-.5) * vec2(2.0,-2.0) * fit, 0.0, 1.0);
    }`;
  const fragment = `
    precision mediump float;
    uniform sampler2D fur;
    varying vec2 tex;
    void main() { gl_FragColor = texture2D(fur, tex); }`;

  function grid(gl) {
    const cols = 30, rows = 32, uv = [], triangles = [];
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x <= cols; x++) {
        uv.push(x / cols, y / rows);
        if (x === cols || y === rows) continue;
        const a = y * (cols+1) + x, b = a + cols+1;
        triangles.push(a, b, a+1, a+1, b, b+1);
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uv), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(triangles), gl.STATIC_DRAW);
    return triangles.length;
  }

  window.makePetPortrait = (canvas, img) => {
    if (!canvas || !img) return null;
    canvas.style.visibility = 'hidden';
    const gl = canvas.getContext('webgl', { alpha:true, premultipliedAlpha:true,
      antialias:false, depth:false, stencil:false, powerPreference:'low-power' });
    if (!gl) return null;
    let count = 0, frame = 0, x = 0, y = 0, tilt = 0;
    let gaze, pose, fit;

    function fallback() {
      count = 0;
      cancelAnimationFrame(frame);
      frame = 0;
      canvas.style.visibility = 'hidden';
      img.style.visibility = '';
    }

    function draw() {
      frame = 0;
      if (!count || !canvas.clientWidth || !canvas.clientHeight) return;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 850 / Math.max(w, h));
      const bw = Math.max(1, Math.round(w * dpr)), bh = Math.max(1, Math.round(h * dpr));
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw; canvas.height = bh;
      }
      gl.viewport(0, 0, bw, bh);
      const aspect = (img.naturalWidth / img.naturalHeight) / (w / h);
      // The canvas extends 6% beyond the image on all sides for moving fur.
      gl.uniform2f(fit, Math.min(1, aspect) / 1.12, Math.min(1, 1/aspect) / 1.12);
      gl.uniform2f(gaze, x, y);
      gl.uniform1f(pose, tilt);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
      canvas.style.visibility = 'visible';
      img.style.visibility = 'hidden';
    }

    function invalidate() {
      if (count && !frame) frame = requestAnimationFrame(draw);
    }

    function initialize() {
      if (!img.naturalWidth || gl.isContextLost()) return false;
      const program = gl.createProgram();
      for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(kind);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return false; }
      gl.useProgram(program);
      const indexCount = grid(gl);
      const uv = gl.getAttribLocation(program, 'uv');
      gl.enableVertexAttribArray(uv);
      gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
      fit = gl.getUniformLocation(program, 'fit');
      gaze = gl.getUniformLocation(program, 'look');
      pose = gl.getUniformLocation(program, 'pose');
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, param, gl.CLAMP_TO_EDGE);
      for (const param of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, param, gl.LINEAR);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); }
      catch { fallback(); return false; }
      if (gl.getError() !== gl.NO_ERROR) { fallback(); return false; }
      count = indexCount;
      draw();
      return true;
    }

    if (img.complete && !initialize()) return null;
    if (!img.complete) img.addEventListener('load', initialize, { once:true });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fallback(); });
    canvas.addEventListener('webglcontextrestored', initialize);
    if (window.ResizeObserver) new ResizeObserver(invalidate).observe(canvas);
    else window.addEventListener('resize', invalidate);
    const clamp = n => Math.max(-1, Math.min(1, n));
    return {
      look(horizontal, vertical) { x = clamp(horizontal); y = clamp(vertical); invalidate(); },
      pose(amount) { tilt = clamp(amount); invalidate(); },
      reset() { x = y = tilt = 0; invalidate(); }
    };
  };
})();
