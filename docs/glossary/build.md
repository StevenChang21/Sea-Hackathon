# Build Harness

The language of the simulator, the evaluation and the comparison between policies. These terms describe the machinery, not the shop it simulates.

## World

**Simulator**:
The code that advances a **World** one day at a time and emits an **Observation stream**.
_Avoid_: Environment, engine, sim

**World**:
A simulated shop with hidden **True demand**, hidden stock and a fixed **Horizon**. It exists to be scored against and is never visible to an agent.
_Avoid_: Environment, scenario, shop

**Horizon**:
The fixed date range over which a **World** runs.
_Avoid_: Period, window, timeline

**True demand**:
The units buyers would have ordered on a day had the listing been available. Never exposed to an agent.
_Avoid_: Real demand, latent demand, actual demand

**Exogenous shock**:
An event a **World** injects regardless of agent behaviour, such as a missed supplier delivery or damaged stock.
_Avoid_: Random event, disturbance, noise

**Data quirk**:
A systematic distortion in the **Observation stream**, such as reporting lag, missing days, or cancelled orders counted as sales.
_Avoid_: Noise, bug, artifact

## Evaluation

**Scenario**:
One configured **World**, defined by a committed file of generator settings.
_Avoid_: Case, config, setup

**Scenario suite**:
The fixed set of **Scenario**s that any reported result must cover in full.
_Avoid_: Test set, benchmark, corpus

**Seed**:
The value that makes one **Run** of a **Scenario** reproducible.
_Avoid_: Trial, replication, sample

**Run**:
One execution of one **Arm** on one **Scenario** with one **Seed**, producing a cost and a decision log.
_Avoid_: Trial, execution, experiment

**Arm**:
One policy evaluated across every **Scenario** and **Seed**. Results are only ever compared between arms.
_Avoid_: Variant, treatment, condition

**Control arm**:
The **Arm** that sees current state, constraints and its own **Episode log**, but no **Record**.
_Avoid_: Baseline agent, cold agent, arm A

**Context arm**:
The **Arm** identical to the **Control arm** except that it also reads the **Record**s it wrote itself.
_Avoid_: Trained agent, warm agent, arm B

**Deterministic arm**:
The **Arm** with no language model, deciding from learned parameters alone.
_Avoid_: Rule-based arm, heuristic arm, arm C

**Oracle arm**:
The **Arm** that knows **True demand** but faces the same lead times and caps. The performance ceiling.
_Avoid_: Perfect agent, upper bound, arm D

**Gap closed**:
The share of the distance from the **Control arm** to the **Oracle arm** that an **Arm** recovers.
_Avoid_: Improvement, accuracy gain, lift

**Pre-registration**:
Committing the **Scenario** and **Context assembly** definitions before the first evaluation **Run**, and citing that commit in the report.
_Avoid_: Locking, freezing, commitment

## Agent interface

**Observation stream**:
The per-day record of what a **World** reveals. The only channel between the **Simulator** and an agent.
_Avoid_: Data feed, input, telemetry

**Trigger**:
A deterministic rule that creates a **Decision point**.
_Avoid_: Hook, event, condition

**Decision point**:
A day on which a **Trigger** fires and every **Arm** is invoked. Identical across arms by construction.
_Avoid_: Step, tick, decision day

**Episode log**:
An agent's own recent decisions and their outcomes, given to every **Arm**.
_Avoid_: History, memory, transcript

**Context assembly**:
The deterministic code that builds the block an agent reads, from the record store and the current state.
_Avoid_: Prompt building, retrieval, context window

**Snapshot**:
A restorable copy of the record store as of a given day.
_Avoid_: Checkpoint, backup, save state

**Reset**:
Restoring the record store to a **Snapshot** so a **Run** can be replayed.
_Avoid_: Rewind, restart, clear
