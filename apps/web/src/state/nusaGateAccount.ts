import { BUNDLED_AGENT_INSTANCE_ID, type EnvironmentId, WS_METHODS } from "@t3tools/contracts";
import { createEnvironmentRpcQueryAtomFamily } from "@t3tools/client-runtime/state/runtime";
import { Atom } from "effect/reactivity";

import { connectionAtomRuntime } from "../connection/runtime";
import { providersIgnoringCheckedAtAtom } from "./server";

// Signing in or out changes the key the server reads, so the account is read again right away.
const signInStatusAtom = Atom.family((environmentId: EnvironmentId) =>
  Atom.make(
    (get) =>
      get(providersIgnoringCheckedAtAtom(environmentId)).find(
        (provider) => provider.instanceId === BUNDLED_AGENT_INSTANCE_ID,
      )?.auth.status ?? null,
  ).pipe(Atom.withLabel(`nusagate-account:sign-in:${environmentId}`)),
);

export const nusaGateAccountQuery = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:nusagate:account",
  tag: WS_METHODS.nusaGateAccount,
  staleTimeMs: 60_000,
  idleTtlMs: 10 * 60_000,
  refreshTrigger: ({ environmentId }) => signInStatusAtom(environmentId),
});
