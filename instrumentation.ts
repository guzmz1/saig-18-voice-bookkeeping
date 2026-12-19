// Stamp the transport peer before Next constructs a Web Request.
// Always overwrite incoming values, including on LAN requests.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { subscribe } = await import("node:diagnostics_channel");
    subscribe("http.server.request.start", (event) => {
      const { request } = event as {
        request: import("node:http").IncomingMessage;
      };
      const peer = request.socket.remoteAddress;
      request.headers["x-tao-local"] =
        peer === "127.0.0.1" || peer === "::1" || peer === "::ffff:127.0.0.1"
          ? "yes"
          : "no";
    });
  }
}
