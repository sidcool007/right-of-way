# RIGHT OF WAY

## Game Design Document and Claude Code Implementation Specification

**Document status:** Proposed design baseline --- prototype phase\
**Version:** 1.0\
**Target:** Android-first, offline-first mobile puzzle game\
**Working tagline:** One decision. A city of consequences.

------------------------------------------------------------------------

## 1. Executive summary

RIGHT OF WAY is a deterministic, single-player traffic-network puzzle
game. The player does not drive vehicles directly. Instead, they inspect
a small road network, identify a traffic problem, make a limited number
of rule changes, and run a simulation to see whether the network behaves
as intended.

The intended emotional payoff is the satisfaction of solving a
complicated system through a small, clever intervention.

The game must not become a traffic-management simulator, city builder,
or realistic driving game. Its focus is compact, legible, handcrafted
puzzles built around cause and effect.

### Product thesis

A player should be able to understand the objective quickly, form a
hypothesis, change a rule, and receive clear feedback from the
simulation. The game earns replay through alternative solutions,
efficiency challenges, and increasingly interesting interactions between
a small set of rules.

### Prototype objective

Prove that changing traffic rules is more enjoyable and distinctive than
simply moving cars or switching traffic lights.

The first prototype is successful only if new players: - Understand the
objective without lengthy explanation. - Can predict at least some
consequences of their interventions. - Enjoy watching the simulation. -
Understand why a failed attempt failed. - Voluntarily replay a completed
level to improve their solution.

Do not build the full campaign, online services, complex economy, or
extensive cosmetics before this is demonstrated.

------------------------------------------------------------------------

## 2. Product boundaries

### In scope for the initial prototype

-   Single-player.
-   Portrait-first mobile interface, subject to usability testing.
-   Offline play.
-   Small grid-based or node-based road networks.
-   A limited set of vehicle types.
-   Intersections and road segments.
-   A small, explicit set of traffic interventions.
-   Deterministic simulation.
-   Objective evaluation and clear failure explanations.
-   Restart, undo-before-run, pause and fast-forward.
-   A small handcrafted level set.
-   Local progress saving.

### Out of scope for the initial prototype

-   Real-world maps or GPS.
-   Realistic traffic physics.
-   Free-form city building.
-   Multiplayer traffic control.
-   User accounts or mandatory cloud saves.
-   Live events requiring a backend.
-   Real-time weather simulation.
-   Complex economic systems.
-   Large open-world maps.
-   Procedurally generated campaign levels without validation.

Any proposal outside the scope requires an explicit design review.

------------------------------------------------------------------------

## 3. Core gameplay loop

1.  **Observe:** inspect the network, vehicles, destinations and
    restrictions.
2.  **Diagnose:** identify the bottleneck, conflict or priority problem.
3.  **Intervene:** make a limited number of permitted rule changes.
4.  **Simulate:** execute the deterministic traffic simulation.
5.  **Evaluate:** check completion, safety, delay and other level
    objectives.
6.  **Improve:** replay with fewer interventions or a better outcome.

The loop should remain short. The player should spend most of their time
making decisions, not navigating menus or waiting for long animations.

### Design principle

The simulation is a feedback mechanism for the puzzle, not the puzzle
itself. The player must make the important decisions before or during a
clearly defined intervention phase.

------------------------------------------------------------------------

## 4. Core design pillars

### 4.1 Small interventions, large consequences

The defining experience is that a small change can alter traffic
behaviour across several connected intersections.

### 4.2 Deterministic and learnable

Identical starting state plus identical interventions must produce the
same simulation result. Randomness must not decide whether a solution
succeeds.

### 4.3 Legible cause and effect

The player must be able to understand: - Why a vehicle moved. - Why a
vehicle waited. - Why two vehicles could not move simultaneously. - Why
a route was selected. - Why an objective failed.

### 4.4 Multiple legitimate solutions

Where the rules allow multiple valid solutions, the game must accept
them. Do not hard-code one exact arrangement as the only successful
answer.

### 4.5 Difficulty through interaction

Increase difficulty by combining known mechanics, not by simply adding
more vehicles or making roads visually confusing.

------------------------------------------------------------------------

## 5. World model

### 5.1 Road network

Represent the map as a graph.

-   **Nodes:** intersections, junctions, entrances, exits and
    destinations.
-   **Edges:** road segments connecting nodes.
-   **Lanes:** directional movement permissions and capacity within a
    road segment.
-   **Conflict zones:** areas within an intersection where simultaneous
    vehicle movements may collide.
-   **Crossings:** pedestrian movement paths that may conflict with
    vehicle movements.

A graph-based representation is preferred over pixel-based vehicle
movement as the source of truth. Visual coordinates are a presentation
layer.

### 5.2 Road segment data

Each road segment should define: - Stable unique ID. - Start and end
node IDs. - Direction permissions. - Capacity. - Allowed vehicle
categories. - Movement cost or travel duration. - Current
restrictions. - Visual presentation metadata.

Do not infer logical road connectivity from sprites or screen
coordinates.

### 5.3 Intersection data

Each intersection should define: - Stable ID. - Connected road
segments. - Legal movement connections. - Conflict relationships. -
Priority rules. - Signal or control state, if applicable. - Pedestrian
crossing relationships.

Conflict data must be explicit and validated. Two movements that occupy
intersecting space must not be allowed simultaneously unless the design
explicitly supports a safe separation.

------------------------------------------------------------------------

## 6. Vehicle model

Every vehicle must have a stable unique ID and explicit state.

### Required fields

-   `id`
-   `vehicleType`
-   `originNodeId`
-   `destinationNodeId`
-   `currentNodeId` or current road-segment position
-   `route`
-   `routeIndex`
-   `movementState`
-   `priorityClass`
-   `waitDuration`
-   `arrivalStatus`

### Initial vehicle categories

Start with only a few categories:

1.  Standard car.
2.  Bus.
3.  Emergency vehicle.
4.  Delivery or heavy vehicle.

Do not give every category special abilities. A category should exist
only if it creates a meaningful puzzle distinction.

### Vehicle states

Suggested state machine:

`WAITING → ELIGIBLE → MOVING → ARRIVED`

Additional states: - `BLOCKED` - `REROUTING` - `FAILED`

Every transition must have explicit preconditions and postconditions.

A vehicle must never: - Exist in two road locations simultaneously. - Be
processed by two intersections in the same simulation step. - Move
through a prohibited road. - Enter a conflicting intersection
movement. - Disappear because a route was recalculated. - Remain in a
terminal state while still occupying a live road segment.

------------------------------------------------------------------------

## 7. Rule and intervention system

The intervention system is the main player-facing mechanic. Keep it
small and understandable.

### 7.1 Intervention categories

  -----------------------------------------------------------------------
  Category                Purpose                 Example
  ----------------------- ----------------------- -----------------------
  Direction               Change permitted travel Make a segment one-way
                          direction               

  Priority                Change right-of-way     Give a bus priority at
                          order                   a junction

  Timing                  Change when a movement  Adjust a signal phase
                          is allowed              

  Restriction             Limit which vehicles    Bus-only segment
                          can use a road          

  Routing                 Influence route         Prefer an alternate
                          selection               route
  -----------------------------------------------------------------------

The prototype should implement only the smallest subset needed to prove
the mechanic. Recommended first subset: - One-way direction. -
Intersection priority. - One simple signal timing intervention.

Do not implement all categories merely because they are listed.

### 7.2 Intervention contract

Each intervention must define: - Stable intervention ID. - Applicable
target types. - Preconditions. - Cost or intervention-slot
consumption. - Exact state change. - Duration: permanent or temporary. -
Whether it can be undone before simulation. - Validation message if
invalid.

### 7.3 Intervention budget

Each level specifies: - Available intervention types. - Maximum
intervention count. - Eligible target locations. - Whether repeated
edits to the same target consume multiple slots. - Whether the player
can undo and reassign an unused slot.

These rules must be visible before the player commits.

### 7.4 Avoid hidden penalties

Do not secretly penalise players for using an intervention that the UI
presents as valid. If a change has a trade-off, communicate it through
the simulation and objective feedback.

------------------------------------------------------------------------

## 8. Simulation engine

This is the highest-risk technical component.

### 8.1 Separation of logic and presentation

The simulation engine must not depend on animation timing, frame rate,
screen size or rendering order.

The engine calculates state transitions. The renderer visualises them.

### 8.2 Deterministic execution

Given: - The same level definition. - The same initial state. - The same
interventions. - The same simulation configuration.

The result must be identical.

Use fixed simulation steps and stable iteration ordering. Never rely on
unordered collection iteration for gameplay decisions.

### 8.3 Recommended simulation-step pipeline

1.  Increment simulation step.
2.  Update temporary rule timers.
3.  Determine vehicles eligible to move.
4.  Calculate intended movements.
5.  Check road permissions and capacity.
6.  Check intersection conflict zones.
7.  Resolve priority.
8.  Resolve ties using documented deterministic tie-breakers.
9.  Reserve movement resources.
10. Commit accepted movements atomically.
11. Update waiting and delay counters.
12. Check arrivals.
13. Evaluate deadlock, starvation and level objectives.
14. Record replay events.
15. Stop if terminal conditions are reached.

This ordering must be documented and covered by automated tests.

### 8.4 Priority resolution

Do not leave simultaneous movement decisions to arbitrary code order.

Define a consistent hierarchy. A possible initial hierarchy is: 1.
Movement legality. 2. Explicit level priority. 3. Vehicle priority
class. 4. Waiting duration, where appropriate. 5. Stable deterministic
tie-breaker, such as vehicle ID.

This is a proposed baseline, not a claim about real-world traffic law.
The game must communicate its own rules.

Priority must not override collision or road-permission safety.

### 8.5 Deadlock detection

Detect situations where vehicles cannot progress because of circular
dependencies or blocked resources.

The engine should distinguish: - Temporary waiting. - A recoverable
queue. - A true deadlock. - A level that is impossible under current
interventions.

Use a maximum simulation-step limit as a safety guard. If reached,
terminate with an understandable result rather than hanging.

### 8.6 Starvation

A vehicle must not wait forever while other vehicles continue moving
unless the level explicitly intends that outcome.

Track wait duration and evaluate starvation conditions. If fairness is
part of the level, define a maximum permitted wait.

### 8.7 Route planning

Route planning must be deterministic and based on explicit road costs
and restrictions.

A shortest-path algorithm may be used, but the route cost must be
defined. Do not silently switch between shortest distance, fastest time
and least congested route.

For the prototype, prefer a simple and explainable routing policy. If
multiple routes have equal cost, use a stable tie-breaker.

Avoid route oscillation. A vehicle should not repeatedly switch between
equally attractive routes. Recalculate only at defined points or under
explicit conditions.

### 8.8 Atomic movement and reservations

When multiple vehicles request movement: - Resolve all conflicts before
committing. - Reserve required road capacity and conflict zones. -
Commit accepted moves together. - Release reservations correctly on
failure or cancellation.

This prevents two vehicles from claiming the same space or a
material-like duplication bug in the traffic model.

------------------------------------------------------------------------

## 9. Objective and scoring system

A level may contain one primary objective and optional secondary
objectives.

### Primary objective examples

-   All required vehicles reach destinations.
-   Emergency vehicle reaches the hospital.
-   Required public transport reaches designated stops.
-   Network clears without deadlock.

### Secondary objective examples

-   Complete within intervention budget.
-   Keep pedestrian waiting below a threshold.
-   Keep total delay below a threshold.
-   Avoid blocking a designated road.
-   Complete with a limited number of rule changes.

### Scoring principles

Separate: 1. **Validity:** did the player satisfy mandatory conditions?
2. **Efficiency:** how well did they satisfy optional targets? 3.
**Mastery:** did they achieve a challenge such as fewer interventions?

Do not let a high efficiency score compensate for failure of a mandatory
safety objective.

### Three-star recommendation

-   One star: complete all mandatory objectives.
-   Two stars: satisfy the intervention or efficiency target.
-   Three stars: satisfy a harder optional performance target.

The thresholds must be authored per level and playtested. Avoid
thresholds that require a single exact solution unless the level clearly
teaches that mechanic.

------------------------------------------------------------------------

## 10. Level design framework

### 10.1 Level specification

Each level should include: - Unique level ID. - Chapter ID. - Title and
short scenario. - Graph and road definitions. - Vehicle definitions. -
Initial traffic state. - Available interventions. - Intervention
budget. - Primary objectives. - Secondary objectives. - Simulation
limit. - Reference solution. - Known alternative solutions, if
available. - Intended learning outcome. - Difficulty rating. - Required
tutorial or mechanic unlocks.

### 10.2 Campaign progression

  Chapter                Focus
  ---------------------- -----------------------------------------------
  1\. First Junction     Basic movement and intersections
  2\. Priority           Competing right-of-way rules
  3\. Bottlenecks        Congestion and alternate routes
  4\. Crossings          Pedestrian conflicts
  5\. Public Transport   Bus lanes and priorities
  6\. Emergency          Emergency response
  7\. Network            Interconnected intersections
  8\. Crisis             Multiple objectives and limited interventions

Introduce one new mechanic at a time. Follow introduction with practice,
combination and mastery levels.

### 10.3 Level quality rules

Reject a level if: - It has no valid solution. - The objective is
ambiguous. - A required rule has not been taught. - The intended
solution relies on an undocumented behaviour. - An unintended trivial
solution bypasses the puzzle. - A valid alternative solution is
rejected. - The map is visually unreadable on supported screens. - The
level can run indefinitely without a defined terminal outcome.

### 10.4 Alternative solutions

The validator should verify at least one reference solution. It should
not require exact reproduction of the reference solution.

Where practical, use exhaustive search or bounded search to discover
alternatives for small levels. For larger levels, combine automated
checks with human playtesting.

------------------------------------------------------------------------

## 11. Tutorial and onboarding

Teach through playable examples, not long text.

Suggested tutorial sequence: 1. Select a road. 2. Change its direction.
3. Run the simulation. 4. Observe a vehicle taking the new route. 5.
Introduce an intersection conflict. 6. Change priority. 7. Explain why a
vehicle waited. 8. Complete a level with a limited intervention budget.

Tutorial rules: - Introduce one concept at a time. - Allow the player to
undo mistakes. - Do not hide important controls. - Do not force repeated
text explanations. - Allow tutorial replay from settings. - Never
require the player to guess an undisclosed mechanic.

------------------------------------------------------------------------

## 12. UI/UX requirements

### Main screens

-   Home.
-   Campaign map or chapter selection.
-   Level briefing.
-   Puzzle board.
-   Simulation results.
-   Level completion.
-   Settings.
-   Optional daily challenge screen.

### Puzzle screen hierarchy

1.  Objective and remaining intervention budget.
2.  Road network.
3.  Vehicle and destination indicators.
4.  Intervention controls.
5.  Run and reset controls.
6.  Contextual explanation and feedback.

### Interaction requirements

-   Tap a road or intersection to inspect it.
-   Show available interventions for the selected object.
-   Preview the proposed change before committing.
-   Make invalid actions explainable.
-   Provide undo before simulation.
-   Provide a clear reset.
-   Make the Run button visually prominent.
-   Provide pause, step or speed controls during simulation.
-   Avoid tiny targets and excessive menus.

### Accessibility

-   Do not use colour alone to distinguish road permissions or
    priorities.
-   Provide icons, patterns or labels.
-   Support readable text scaling where feasible.
-   Use high-contrast states.
-   Avoid flashing effects as the only warning.
-   Provide audio controls and haptic settings.

------------------------------------------------------------------------

## 13. Replay system

Record gameplay events independently of visual animation.

Replay data should include: - Initial level state. - Applied
interventions. - Simulation configuration version. - Ordered
state-transition events or sufficient deterministic inputs. - Final
evaluation.

Support: - Replay. - Pause. - Fast-forward. - Restart. - Step-by-step
inspection where practical.

A replay must be reproducible after app restart. Version replay data so
future simulation changes do not silently invalidate old replays.

------------------------------------------------------------------------

## 14. Retention and social features

### Initial release

-   Campaign progression.
-   Optional daily challenge, if it can be supported without a backend
    or through a small static content update.
-   Local best scores.
-   Shareable replay or result image, subject to platform capabilities.

### Later possibilities

-   Weekly challenge.
-   Leaderboards.
-   User-created levels.
-   Friend challenges.
-   Community level packs.

Do not introduce online systems until the core game proves it needs
them.

If online leaderboards are later added, validate submitted scores
server-side. Never trust a client-provided score.

------------------------------------------------------------------------

## 15. Monetisation

Potential model: - Free introductory campaign. - Optional rewarded
hints. - Optional rewarded retry. - One-time ad removal. - Premium
chapter packs. - Cosmetic road and city themes.

Rules: - Never force an ad after every level. - Never sell a required
solution. - Never make the puzzle unfair to encourage purchases. - Do
not add energy timers. - Make purchases restorable where platform rules
require. - Clearly distinguish paid content from free content.

Monetisation must be tested with real users. Do not assume rewarded ads
or chapter packs will generate meaningful revenue.

------------------------------------------------------------------------

## 16. Technical architecture for Claude Code

Recommended modules:

-   `RoadGraph`
-   `RoadSegment`
-   `Intersection`
-   `ConflictZone`
-   `Vehicle`
-   `VehicleStateMachine`
-   `RoutePlanner`
-   `InterventionDefinition`
-   `RuleEngine`
-   `SimulationEngine`
-   `PriorityResolver`
-   `DeadlockDetector`
-   `ObjectiveEvaluator`
-   `ScoreManager`
-   `LevelDefinition`
-   `LevelValidator`
-   `ReplayRecorder`
-   `ReplayPlayer`
-   `CampaignManager`
-   `SaveManager`
-   `UIController`

Choose a game engine only after a small rendering and input spike. Godot
4 is a reasonable candidate for an offline-first 2D prototype, but
engine choice should be validated against the target device and team
workflow.

### Architecture rules

-   Gameplay logic must not depend on UI nodes.
-   Rendering must not determine simulation results.
-   Level data must be externalised from code.
-   Use stable IDs.
-   Validate all level data at load.
-   Avoid hidden global state.
-   Use versioned saves.
-   Keep simulation deterministic.
-   Keep modules small and testable.

------------------------------------------------------------------------

## 17. Testing strategy

### Unit tests

-   Road direction permissions.
-   Vehicle eligibility.
-   Conflict detection.
-   Priority resolution.
-   Route selection.
-   Capacity checks.
-   Deadlock detection.
-   Starvation detection.
-   Objective evaluation.
-   Scoring.

### Integration tests

-   Multi-intersection movement.
-   Simultaneous vehicle requests.
-   Rule changes affecting multiple intersections.
-   Emergency priority.
-   Pedestrian conflict handling.
-   Route recalculation.
-   Simulation termination.
-   Replay reconstruction.

### Regression tests

Every fixed gameplay bug must receive a regression test.

### Manual playtests

Test with people who have not seen the design. Observe: - Where they
hesitate. - What they misunderstand. - Whether they can predict
consequences. - Whether they restart voluntarily. - Whether they blame
themselves or the rules after failure.

------------------------------------------------------------------------

## 18. Prototype milestones and acceptance gates

### Milestone 1: Core movement

Build: - One small intersection. - Four vehicles. - One signal or
priority system. - One intervention.

Acceptance: - Vehicles move correctly. - No overlapping conflict
movements. - Identical inputs produce identical outcomes. - Simulation
terminates reliably.

### Milestone 2: Rule interaction

Build: - Multiple connected intersections. - Two intervention types. -
Alternate routes. - A measurable objective.

Acceptance: - One intervention can affect multiple vehicles. - Player
can understand the consequence. - No deadlocks or infinite route
oscillation in test cases.

### Milestone 3: Puzzle prototype

Build five handcrafted levels.

Acceptance: - All levels have verified solutions. - Objectives are
clear. - At least some levels support meaningful alternative
solutions. - Testers voluntarily replay.

### Milestone 4: Vertical slice

Add: - Polished UI. - Audio feedback. - Replay. - Chapter progression. -
Local save. - Basic analytics plan.

Acceptance: - Stable on target Android devices. - No critical gameplay
bugs. - Tutorial completion and replay behaviour meet the team's initial
test thresholds.

Do not expand to a 100-level campaign until the vertical slice passes.

------------------------------------------------------------------------

## 19. Risks and mitigations

  -----------------------------------------------------------------------
  Risk                                Mitigation
  ----------------------------------- -----------------------------------
  Feels like an existing traffic game Make network-wide rule consequences
                                      central

  Simulation feels arbitrary          Deterministic documented resolution

  Puzzles have one hidden solution    Accept all valid solutions

  Too much waiting                    Fast simulation, instant replay and
                                      short levels

  Content becomes repetitive          Introduce new combinations and
                                      objectives

  Level generation creates broken     Validation and human approval
  puzzles                             

  UI becomes cluttered                Limit active interventions and
                                      contextual controls

  Scope expands into city management  Enforce product boundaries

  Replay becomes expensive            Record compact events or
                                      deterministic inputs

  Monetisation harms trust            Optional, non-blocking monetisation
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 20. Claude Code execution instructions

Claude Code must work incrementally.

Before implementation: 1. Inspect the repository and existing project.
2. Report the current architecture and risks. 3. Propose a file and
module structure. 4. Identify technical assumptions. 5. Do not overwrite
working code without understanding it. 6. Create a short implementation
plan and test plan.

During implementation: - Implement one milestone at a time. - Keep
gameplay logic separate from presentation. - Add tests with each core
mechanic. - Do not invent unspecified gameplay rules. - If a design
ambiguity blocks implementation, list the ambiguity and propose options
rather than silently choosing. - Keep a changelog and known-issues
list. - Run tests after each meaningful change. - Fix regressions before
adding features.

At each milestone, report: - Files changed. - Functionality
implemented. - Tests run and results. - Known limitations. - Unresolved
design decisions. - Evidence that acceptance criteria pass.

Do not claim completion based only on a successful build.

------------------------------------------------------------------------

## 21. Final product acceptance criteria

RIGHT OF WAY is not ready for production until:

-   The central rule-changing mechanic is enjoyable.
-   Players understand why traffic moves or waits.
-   Simulation is deterministic.
-   No critical collision, deadlock or state-integrity bugs remain.
-   Multiple valid solutions are accepted.
-   The first five levels teach the mechanic effectively.
-   Players voluntarily replay levels.
-   Level creation is efficient.
-   The game is readable and responsive on target Android devices.
-   The prototype demonstrates a reason to choose it over existing
    traffic puzzles.

**Final principle:** Build a game about clever interventions and visible
consequences, not a miniature traffic simulator.
