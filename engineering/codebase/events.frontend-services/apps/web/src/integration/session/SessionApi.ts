import { decodeBffSession, decodeBffSignOut } from '@wow-two-beta/fe/auth';
import { createApiClient, type ApiFailure } from '@wow-two-beta/fe/foundation/http';
import { ResultExtensions, type Result } from '@wow-two-beta/fe/foundation/results';
import { SessionRouteConstants, type ConsoleSession } from '../../domain/session/ConsoleSession';

const client = createApiClient();

/** Reads the BFF's session answer: `{ isAuthenticated: false }`, or the person, organization, permissions and token. */
export function decodeSession(value: unknown): Result<ConsoleSession, ApiFailure> {
  const session = decodeBffSession(value);
  if (!session.ok) return session;
  const { user, csrfToken } = session.value;
  if (!user || !csrfToken) return ResultExtensions.ok({ isAuthenticated: false });
  return ResultExtensions.ok({
    isAuthenticated: true,
    ...user,
    csrfToken,
    expiresAt: user.expiresAt ?? '',
  });
}

/** Calls Identity's BFF session routes on this origin, with the browser's session cookie. */
export const sessionApi = {
  getSession(signal?: AbortSignal) {
    return client.get<ConsoleSession>(SessionRouteConstants.session, {
      decode: decodeSession,
      ...(signal ? { signal } : {}),
    });
  },
  /** Ends the local session; answers the identity instance's end-session URL to send the browser to. */
  signOut(csrfToken: string) {
    return client.post<string>(SessionRouteConstants.signOut, {
      headers: { [SessionRouteConstants.csrfHeader]: csrfToken },
      decode: (value) => {
        const result = decodeBffSignOut(value);
        return result.ok ? ResultExtensions.ok(result.value.endSessionUrl) : result;
      },
    });
  },
} as const;
