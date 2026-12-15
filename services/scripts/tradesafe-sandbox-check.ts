/**
 * Sandbox checks for CoverPro's TradeSafe escrow flow. Sandbox only: refuses to run
 * unless TRADESAFE_ENV=sandbox. Uses CoverPro's own API wrappers, with CoverPro as the
 * AGENT party, exactly like a real booking.
 *
 * Run from services/:
 *   npx tsx scripts/tradesafe-sandbox-check.ts introspect
 *       Enum values for transaction and allocation states, and the arguments of the
 *       escrow mutations. Read-only.
 *   npx tsx scripts/tradesafe-sandbox-check.ts create [value]
 *       New escrow (default R100, at least R50) with throwaway buyer and seller tokens.
 *       Prints a checkout link (valid 15 minutes) to pay in the sandbox.
 *   npx tsx scripts/tradesafe-sandbox-check.ts status <transactionId>
 *   npx tsx scripts/tradesafe-sandbox-check.ts link <transactionId>
 *   npx tsx scripts/tradesafe-sandbox-check.ts <step> <id> [args]
 *       start <allocationId>              allocationStartDelivery
 *       complete <allocationId>           allocationCompleteDelivery
 *       accept <allocationId>             allocationAcceptDelivery
 *       dispute <allocationId>            allocationDisputeDelivery (comment is required)
 *       amend <allocationId> <value>      amendmentCreate (lower the value)
 *       amend-accept <amendmentId>        amendmentAccept (takes the amendment id)
 *       amend-cancel <amendmentId>        amendmentCancel (takes the amendment id)
 *       amendments <allocationId>         list amendments
 *       cancel <transactionId>            transactionCancel (full refund)
 *
 * Scenarios, one at a time (pay the link in between):
 *   happy path:     create, pay, start, accept, status
 *   full refund:    create, pay, cancel, status
 *   partial refund: create, pay, start, amend, (amend-accept), accept, status
 *   dispute:        create, pay, start, dispute, status
 */
import { env } from "../src/config/env.js";
import { tradesafeGraphqlUrl, tradesafeQuery } from "../src/config/tradesafe.js";
import {
  createEscrowTransaction,
  createTradeSafeUserToken,
  getCheckoutLink,
  getPlatformToken,
} from "../src/modules/tradesafe/tradesafe.api.js";

type TypeRef = { name: string | null; kind: string; ofType: TypeRef | null };

const typeName = (type: TypeRef | null): string => {
  if (!type) return "?";
  if (type.kind === "NON_NULL") return `${typeName(type.ofType)}!`;
  if (type.kind === "LIST") return `[${typeName(type.ofType)}]`;
  return type.name ?? "?";
};

const TYPE_REF = "name kind ofType { name kind ofType { name kind ofType { name kind } } }";

const namedType = (type: TypeRef | null): string | null =>
  !type ? null : type.name ?? namedType(type.ofType);

const enumValues = async (name: string) => {
  const data = await tradesafeQuery<{ __type: { enumValues: { name: string }[] | null } | null }>(
    `query ($name: String!) { __type(name: $name) { enumValues { name } } }`,
    { name },
  );
  return data.__type?.enumValues?.map((value) => value.name) ?? null;
};

/** The enum behind an object's `state` field, found by introspection, not guessed. */
const stateEnumOf = async (objectType: string) => {
  const data = await tradesafeQuery<{
    __type: { fields: { name: string; type: TypeRef }[] } | null;
  }>(`query ($name: String!) { __type(name: $name) { fields { name type { ${TYPE_REF} } } } }`, {
    name: objectType,
  });
  const field = data.__type?.fields.find((item) => item.name === "state");
  const name = namedType(field?.type ?? null);
  return { name, values: name ? await enumValues(name) : null };
};

const MUTATIONS = [
  "allocationStartDelivery",
  "allocationInTransit",
  "allocationCompleteDelivery",
  "allocationAcceptDelivery",
  "allocationDisputeDelivery",
  "amendmentCreate",
  "amendmentAccept",
  "amendmentCancel",
  "transactionCancel",
  "transactionDelete",
  "checkoutLink",
];

const introspect = async () => {
  for (const objectType of ["Transaction", "Allocation", "Amendment"]) {
    const { name, values } = await stateEnumOf(objectType);
    console.log(`${objectType}.state: ${name ?? "(not found)"}`);
    console.log(`  ${values?.join(", ") ?? "(no enum values)"}\n`);
  }

  const data = await tradesafeQuery<{
    __type: {
      fields: { name: string; args: { name: string; type: TypeRef }[]; type: TypeRef }[];
    };
  }>(
    `query { __type(name: "Mutation") { fields { name type { ${TYPE_REF} } args { name type { ${TYPE_REF} } } } } }`,
  );
  console.log("Mutations:");
  for (const name of MUTATIONS) {
    const field = data.__type.fields.find((item) => item.name === name);
    if (!field) {
      console.log(`  ${name}: (not in schema)`);
      continue;
    }
    const args = field.args.map((arg) => `${arg.name}: ${typeName(arg.type)}`).join(", ");
    console.log(`  ${name}(${args}): ${typeName(field.type)}`);
  }

  // Input types of the mutations above, so their fields are known too.
  for (const input of ["AmendmentInput", "AmendmentCreateInput"]) {
    const fields = await tradesafeQuery<{
      __type: { inputFields: { name: string; type: TypeRef }[] | null } | null;
    }>(`query ($name: String!) { __type(name: $name) { inputFields { name type { ${TYPE_REF} } } } }`, {
      name: input,
    });
    if (fields.__type?.inputFields) {
      console.log(
        `\n${input} { ${fields.__type.inputFields.map((f) => `${f.name}: ${typeName(f.type)}`).join(", ")} }`,
      );
    }
  }

  for (const name of ["DepositMethod", "PaymentMethod"]) {
    const values = await enumValues(name);
    if (values) console.log(`\n${name}: ${values.join(", ")}`);
  }
};

const create = async (value: number) => {
  if (!(value >= 50)) throw new Error("A sandbox deal must be at least R50.");
  const stamp = Date.now();
  const [buyerToken, sellerToken, agentToken] = await Promise.all([
    createTradeSafeUserToken({
      givenName: "Test",
      familyName: "Buyer",
      email: `test-buyer-${stamp}@example.com`,
    }),
    createTradeSafeUserToken({
      givenName: "Test",
      familyName: "Seller",
      email: `test-seller-${stamp}@example.com`,
    }),
    getPlatformToken(),
  ]);
  const escrow = await createEscrowTransaction({
    title: "CoverPro sandbox check",
    description: "Sandbox escrow flow check",
    reference: `coverpro-check-${stamp}`,
    buyerToken,
    sellerToken,
    agent: { token: agentToken, feePercent: 10 },
    allocations: [
      {
        title: "Test milestone",
        description: "Sandbox escrow flow check",
        value,
        daysToDeliver: 7,
        daysToInspect: 1,
      },
    ],
  });
  console.log(`Transaction: ${escrow.id} (${escrow.state})`);
  console.log(`Allocation:  ${escrow.allocationIds[0]}`);
  const link = await getCheckoutLink(escrow.id);
  // The checkout host shows which environment the money is in.
  if (!new URL(link).hostname.startsWith("sandbox-")) {
    throw new Error(`Not a sandbox checkout (${new URL(link).hostname}); don't pay it.`);
  }
  console.log(`\nPay within 15 minutes with a sandbox method:\n${link}\n`);
};

const status = async (id: string) => {
  const data = await tradesafeQuery<{ transaction: unknown }>(
    `query ($id: ID!) { transaction(id: $id) {
      id reference state
      allocations { id state value
        amendments { id state value accepted }
        currentAmendment { id state value accepted } }
    } }`,
    { id },
  );
  console.log(JSON.stringify(data.transaction, null, 2));
};

const run = async (query: string, variables: Record<string, unknown>) => {
  const data = await tradesafeQuery<Record<string, unknown>>(query, variables);
  console.log(JSON.stringify(data, null, 2));
};

const STEPS: Record<string, (id: string, arg?: string) => Promise<void>> = {
  start: (id) => run(`mutation ($id: ID!) { allocationStartDelivery(id: $id) { id state } }`, { id }),
  complete: (id) =>
    run(`mutation ($id: ID!) { allocationCompleteDelivery(id: $id) { id state } }`, { id }),
  accept: (id) => run(`mutation ($id: ID!) { allocationAcceptDelivery(id: $id) { id state } }`, { id }),
  dispute: (id) =>
    run(
      `mutation ($id: ID!) { allocationDisputeDelivery(id: $id, comment: "Sandbox dispute check") { id state } }`,
      { id },
    ),
  amend: (id, value) => {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount < 0) throw new Error("amend needs the new, lower value.");
    return run(
      `mutation ($id: ID!, $value: Float!) {
        amendmentCreate(allocationId: $id, input: { value: $value, comment: "Sandbox partial refund check" }) { id state }
      }`,
      { id, value: amount },
    );
  },
  "amend-accept": (id) =>
    run(`mutation ($id: ID!) { amendmentAccept(id: $id) { id state } }`, { id }),
  "amend-cancel": (id) =>
    run(
      `mutation ($id: ID!) { amendmentCancel(id: $id, comment: "Sandbox check") { id state } }`,
      { id },
    ),
  amendments: (id) =>
    run(
      `query ($id: ID!) { allocation(id: $id) {
        id state value amendments { id state value accepted } currentAmendment { id state value accepted }
      } }`,
      { id },
    ),
  cancel: (id) =>
    run(
      `mutation ($id: ID!) { transactionCancel(id: $id, comment: "Sandbox full refund check") { id state } }`,
      { id },
    ),
};

const main = async () => {
  if (env.tradesafe.environment !== "sandbox") {
    throw new Error("Refusing to run: TRADESAFE_ENV is not 'sandbox'.");
  }
  if (!tradesafeGraphqlUrl.includes("tradesafe.dev")) {
    throw new Error(`Refusing to run against ${tradesafeGraphqlUrl}.`);
  }
  console.log(`API: ${tradesafeGraphqlUrl}\n`);

  const [command, id, arg] = process.argv.slice(2);
  if (command === "introspect") return introspect();
  if (command === "create") return create(id ? Number(id) : 100);
  if (command === "status" && id) return status(id);
  if (command === "link" && id) return void console.log(await getCheckoutLink(id));
  const step = command ? STEPS[command] : undefined;
  if (step && id) return step(id, arg);
  throw new Error("Unknown command. See the comment at the top of this script.");
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
