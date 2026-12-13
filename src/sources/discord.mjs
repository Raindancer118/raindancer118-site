// Public invite lookup (no bot token): server name and approximate member count.
export function parseInvite(j) {
  if (!j?.guild?.name) return null;
  return { name: j.guild.name, members: Number(j.approximate_member_count) || 0 };
}

export async function fetchInvite(code, fetchImpl = fetch) {
  const res = await fetchImpl(`https://discord.com/api/v10/invites/${encodeURIComponent(code)}?with_counts=true`,
    { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`discord invite ${res.status}`);
  return parseInvite(await res.json());
}
