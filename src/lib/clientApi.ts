/**
 * Respaldo de sesión para el cliente: si el navegador no conservó la cookie
 * (contextos embebidos o restrictivos), inyecta el token guardado como
 * Authorization: Bearer en todas las llamadas a /api/.
 */

declare global {
  interface Window {
    __rumboFetchPatched?: boolean;
  }
}

if (typeof window !== "undefined" && !window.__rumboFetchPatched) {
  window.__rumboFetchPatched = true;
  const original = window.fetch.bind(window);

  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.href : (input as Request).url;
      const token = window.localStorage.getItem("rumbo.token");
      if (token && url.startsWith("/api/")) {
        const headers = new Headers(init?.headers);
        if (!headers.has("Authorization")) {
          headers.set("Authorization", `Bearer ${token}`);
          return original(input, { ...init, headers });
        }
      }
    } catch {
      // el respaldo jamás debe romper una solicitud
    }
    return original(input, init);
  };
}

export {};
