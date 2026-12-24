/** Message to show for a failed API call: the server's explanation when there is one. */
export function getRequestErrorMessage(requestError: unknown, fallback: string) {
  if (requestError instanceof Error && requestError.message) return requestError.message;
  if (requestError && typeof requestError === 'object' && 'message' in requestError && requestError.message) {
    return String(requestError.message);
  }
  return fallback;
}
