const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1", "[::1]"]);

/**
 * Returns an error message when a hosted (Vercel) deployment would talk to a local Supabase
 * stack, or null when the configuration is acceptable. `NEXT_PUBLIC_*` values are inlined at
 * build time, so a wrong value ships to the browser and only a rebuild fixes it.
 */
export function findLocalSupabaseProblem(input: { supabaseUrl?: string; vercelEnv?: string }): string | null {
  if (!input.vercelEnv || !input.supabaseUrl) return null;

  let hostname: string;
  try {
    hostname = new URL(input.supabaseUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (!LOCAL_HOSTS.has(hostname)) return null;

  return (
    `NEXT_PUBLIC_SUPABASE_URL points to a local address (${hostname}) but this is a Vercel "${input.vercelEnv}" build. ` +
    "Set it to your hosted Supabase project URL (https://<project-ref>.supabase.co) in Vercel -> Environment Variables, then redeploy."
  );
}

export function assertNoLocalSupabaseOnVercel(env: Record<string, string | undefined> = process.env): void {
  const problem = findLocalSupabaseProblem({
    supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL,
    vercelEnv: env.VERCEL_ENV,
  });
  if (problem) throw new Error(problem);
}
