/** Reject unsuccessful dispatches rather than leaving the UI scanning forever. */
export async function requestScan(base: string, token: string | undefined, id: string): Promise<void> {
  if (!token) throw new Error("Your session has expired. Please sign in again before scanning.");
  const response = await fetch(`${base}/triangulate`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ build_signal_id: id }),
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error("Your scan could not be authorised. Please sign in again.");
    if (response.status === 404) throw new Error("The scan service or signal could not be found. Please contact support.");
    throw new Error(`The scan could not start (HTTP ${response.status}). Please retry.`);
  }
}
