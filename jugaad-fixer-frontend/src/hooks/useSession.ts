import { useSessionContext } from '../context/SessionContext';

/** Current session (appliance, diagnosis, decision) plus handy derived flags. */
export function useSession() {
  const ctx = useSessionContext();
  const { session } = ctx;
  return {
    ...ctx,
    sessionId: session?.sessionId ?? null,
    appliance: session?.appliance ?? null,
    diagnosis: session?.diagnosis ?? null,
    safety: session?.safety ?? null,
    decision: session?.safety?.decision ?? null,
  };
}
