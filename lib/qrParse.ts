export function parseScannedTeamQr(decodedText: string): { teamId: string; token?: string } {
  const trimmed = String(decodedText || '').trim();
  if (!trimmed) return { teamId: '' };
  try {
    if (trimmed.includes('team=')) {
      const url = new URL(trimmed);
      const teamParam = url.searchParams.get('team');
      const tokenParam = url.searchParams.get('token');
      if (teamParam) {
        return {
          teamId: teamParam.trim().toUpperCase(),
          ...(tokenParam ? { token: tokenParam.trim() } : {}),
        };
      }
    }
  } catch {
    // Fall through to raw Team ID parsing
  }
  return { teamId: trimmed.toUpperCase() };
}
