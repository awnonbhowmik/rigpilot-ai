export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { serverEnvironment } = await import("@/lib/security/environment");
    serverEnvironment();
  }
}
