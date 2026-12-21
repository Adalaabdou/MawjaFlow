/**
 * The parts of the Deno runtime that the Edge Function uses.
 *
 * The function runs on Deno (Supabase Edge Functions). The app itself never
 * imports these files, they are only type checked by `npm run typecheck`.
 */
declare namespace Deno {
  /** Starts the HTTP server of an Edge Function. */
  function serve(handler: (request: Request) => Response | Promise<Response>): {
    finished: Promise<void>;
  };

  /** The environment variables of the runtime: the secrets of the function. */
  const env: {
    get(key: string): string | undefined;
  };
}
