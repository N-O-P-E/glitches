// http.ts — tiny JSON response helper + unified error mapping for workspace functions.

import { corsHeaders } from './cors.ts';
import { WorkspaceError } from './workspaces.ts';

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}

export function errorResponse(err: unknown): Response {
  if (err instanceof WorkspaceError) {
    return json({ error: err.code, message: err.message }, err.httpStatus);
  }
  const message = err instanceof Error ? err.message : String(err);
  return json({ error: 'internal_error', message }, 500);
}
