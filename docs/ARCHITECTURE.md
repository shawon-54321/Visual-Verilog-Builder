# Architecture

## Current release boundary

This repository is a working vertical slice of the Visual Verilog Builder. It is intentionally structured so that the enabled components are reliable before the full component catalog is implemented. The UI still lists the future catalog, but planned blocks are disabled and visibly marked.

## Runtime layers

```text
React UI
  ├─ React Flow schematic canvas
  ├─ Component toolbox and properties editor
  ├─ Bottom console / waveform / generated HDL panel
  └─ Project toolbar
        │
        ▼
Zustand circuit store
  ├─ nodes and edges
  ├─ undo / redo snapshots
  ├─ selected items and clipboard
  ├─ simulation state and captured waveform samples
  └─ project serialization
        │
        ├───────────────┬─────────────────┬─────────────────┐
        ▼               ▼                 ▼                 ▼
Event-driven-ish   Validation engine   Verilog emitter   IndexedDB adapter
logic evaluator    graph checks         synthesizable     browser autosave
        │
        ▼
Optional Express API scaffold
  └─ replace in-memory adapter with PostgreSQL, SQLite, or cloud storage
```

## Enabled component set

The first release implements toggle switches, push buttons, clock generators, logic constants, LEDs, probes, eight basic gates, a 2:1 multiplexer, and a D flip-flop with clock, reset, and enable.

## Important design decisions

1. **Schematic nodes are editor entities, not HDL AST nodes.** This keeps coordinates, labels, rotation, and UI properties separate from generated HDL.
2. **Simulation-only properties are excluded from synthesis.** Gate delay and clock period are useful for teaching and visualization but are not emitted into the default synthesizable SystemVerilog.
3. **Validation runs independently of HDL generation.** A user can inspect an incomplete schematic while the validator explains missing pins and unsafe topology.
4. **The importer is deliberately constrained.** The current parser recreates schematics from simple `assign`-based structural Verilog. ANTLR-backed behavioral parsing belongs in the parser service described in the roadmap.
5. **The API is optional in local mode.** Browser projects use IndexedDB. The Express service is the integration point for accounts, teams, and remote persistence.

## Extension seams

- Add component models in `apps/web/src/data/componentRegistry.ts`.
- Add simulation semantics in `apps/web/src/core/simulator.ts`.
- Add synthesis semantics in `apps/web/src/core/verilogGenerator.ts`.
- Add graph checks in `apps/web/src/core/validator.ts`.
- Replace the API store by implementing `ProjectStore` in `apps/api/src/projectStore.ts`.
