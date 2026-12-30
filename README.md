# RIGHT OF WAY

A deterministic, single-player traffic-rule puzzle: inspect a small road network, make a few rule
changes, run the simulation, and see whether the network behaves as intended.
Full design: [docs/GDD.md](docs/GDD.md). Architecture, risks and plan: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Status: Milestone 1 (core movement) - simulation core only
Implemented: engine-independent simulation core (road graph, route planner, intervention rules,
deterministic step engine, objectives/stars, level validator with solution search, versioned replay)
and one handcrafted level. **Not implemented:** any UI, rendering, Android build, audio, save system, tutorial.
The game engine is intentionally not chosen yet (GDD §16: decide after a rendering/input spike).

## Run
Requires Node 20+ (tested on 22). No dependencies.

    npm test                 # unit, integration, stress and mutation-sensitive tests
    npm run validate:levels  # structure + reference solution + solution search for data/levels/*.json
    npm run build:levels     # regenerate level-001.json from tools/build-level-001.mjs

## Layout
    src/core/    simulation logic (no UI, no clocks, no randomness)
    data/levels/ level definitions (data, validated at load)
    tools/       level generator and validator CLI
    tests/       node:test suites
    docs/        GDD and architecture/plan
