export interface WebGLSupportInfo {
  supported: boolean;
  renderer: string | null;
  reason: string | null;
}

export function detectWebGLSupport(): WebGLSupportInfo {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { supported: false, renderer: null, reason: "SSR environment" };
  }
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");

    if (!gl) {
      return {
        supported: false,
        renderer: null,
        reason: "WebGL context unavailable on this browser or graphics driver.",
      };
    }

    const webgl = gl as WebGLRenderingContext;
    const debugInfo = webgl.getExtension("WEBGL_debug_renderer_info");
    const renderer = debugInfo
      ? String(webgl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL))
      : "Standard WebGL Renderer";

    return { supported: true, renderer, reason: null };
  } catch (err) {
    return {
      supported: false,
      renderer: null,
      reason: err instanceof Error ? err.message : "WebGL initialization error",
    };
  }
}
