// Hands finished frames to the capture (scripts/capture.mjs), and never one that a dead graphics process left black.
//
// When that process dies (it failed to start, crashed, ran out of memory) the page hears of it late: for a moment the canvas
// reads black while isContextLost() still says no. So a white dot is left on the graphics card at the start and read back
// after every frame. It only comes back from a context that has been there all the time.
export function frameGrabber(canvas, params) {
  const gl = canvas.getContext('webgl2'), back = new Uint8Array(4);
  const type = params.get('format') === 'jpeg' ? 'image/jpeg' : 'image/png', quality = +(params.get('quality') || 0.92);
  const dot = gl.createFramebuffer(), paint = gl.createRenderbuffer();
  // `look` runs with the dot bound, and puts back what three.js had bound: it keeps count of that itself
  const at = (target, bound, look) => { const was = gl.getParameter(bound); gl.bindFramebuffer(target, dot); look(); gl.bindFramebuffer(target, was); };
  at(gl.DRAW_FRAMEBUFFER, gl.DRAW_FRAMEBUFFER_BINDING, () => {
    gl.bindRenderbuffer(gl.RENDERBUFFER, paint);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, 1, 1);
    gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, paint);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.clearBufferfv(gl.COLOR, 0, [1, 1, 1, 1]);
  });
  return (i) => {
    const url = canvas.toDataURL(type, quality);
    back.fill(0);
    at(gl.READ_FRAMEBUFFER, gl.READ_FRAMEBUFFER_BINDING, () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, back));
    if (back[0] !== 255) throw new Error(`WebGL context lost at frame ${i}`);
    return url;
  };
}
