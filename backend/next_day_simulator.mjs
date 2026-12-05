// Drive Evan's pinned simulator over a line-delimited JSON pipe to Python.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline";

const source = "5dc8dbc3e1eb7147c0b9e5ba5373b43bb3e3941b:frontend/src/";
const read = path => execFileSync("git", ["show", source + path], {encoding: "utf8"});
const moduleUrl = code => "data:text/javascript;base64," + Buffer.from(code).toString("base64");
const simulator = read("simulation.js").replace("'./settings.js'", JSON.stringify(moduleUrl(read("settings.js"))));
const { makeWorld, simulate } = await import(moduleUrl(simulator));
const { defaults, orderDecision } = await import(moduleUrl(read("settings.js")));
const input = createInterface({input: process.stdin})[Symbol.asyncIterator]();
async function receive() {
  const line = await input.next();
  if (line.done) throw Error("Evaluation runner closed the input");
  return JSON.parse(line.value);
}
const send = message => process.stdout.write(JSON.stringify(message) + "\n");
const { config, seed, arms = ["deterministic", "oracle"] } = await receive();
const world = makeWorld(config, seed);
const worldId = createHash("sha256").update(JSON.stringify(world)).digest("hex");
send({world, worldId});
const plan = await receive();
const orders = new Map(plan.map(row => [row.date + "/" + row.sku, row.orderQty]));
for (const arm of arms) {
  const trace = await simulate(config, world, {create: () => ({
    async decide(obs) {
      if (arm === "oracle") return orders.get(obs.date + "/" + obs.sku);
      if (obs.inTransit !== 0) throw Error("Outstanding inbound after next-day receipts");
      const today = obs.history.at(-1);
      if (arm === "control" || arm === "context") {
        send({arm, sku: obs.sku, date: obs.date, opening: today.available, sold: today.sold,
              paused: today.paused, authorized: defaults.maxUnits});
        let reply = await receive();
        while (typeof reply === "object") {
          send(orderDecision(reply.submit, defaults, obs.orderLimits).quantity);
          reply = await receive();
        }
        return reply;
      }
      send({sku: obs.sku, date: obs.date, opening: today.available, paused: today.paused,
            previous: obs.history.at(-2)});
      return await receive();
    }
  })});
  send({arm, trace});
}
process.stdin.destroy();
