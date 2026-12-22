// The gateway does not support idempotency keys. Never replay a timeout or a missing acknowledgement.
export function gatewayFailure(error: unknown) {
  const msg = error instanceof Error ? error.message : '';
  if (msg.startsWith('email send failed:') && !msg.includes('non-JSON response')) {
    return { status: 'failed', detail: 'The email gateway rejected the send.' } as const;
  }
  return { status: 'unconfirmed', detail: 'The email gateway did not confirm acceptance.' } as const;
}
