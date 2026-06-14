# Production roadmap

## Release 1 — completed in this repository

- Professional three-panel editor layout with top toolbar and bottom workspace.
- Drag/drop and click-to-add components.
- Move, multi-select, rotate, delete, copy/paste, zoom, pan, undo, and redo.
- Click-to-connect nets with routed React Flow edges.
- Live wire colors for `0`, `1`, and undefined `X`.
- Toggle, button, clock, constants, LEDs, probes, basic gates, 2:1 MUX, and DFF.
- Logic stepping, run modes, waveform capture, validation, JSON import/export, browser autosave, Verilog export, simple Verilog import, and constraints template export.
- Express API scaffold and unit tests.

## Release 2 — component depth and wire UX

- Bus-aware ports and bit slices.
- Adders, subtractors, comparators, encoders, decoders, priority encoders, ALUs, registers, counters, and shift registers.
- Manual orthogonal wire waypoints, junction nodes, net labels, split/merge operations, and net highlighting.
- More precise event queue with propagation-delay scheduling.
- VCD waveform export.

## Release 3 — memory, hierarchy, and parser service

- RAM, ROM, FIFO, register file, Block RAM, DSP wrapper, PLL symbol, and clock divider.
- Custom hierarchical modules, parameterized module instances, reusable libraries, and project-level module browser.
- ANTLR-based Verilog/SystemVerilog parser service with an elaboration stage and explicit unsupported-syntax diagnostics.
- AST-to-schematic layout service for `always`, `if`, and `case` logic.

## Release 4 — FPGA and education workflows

- XDC/QSF/LPF constraint editors and board presets.
- Yosys synthesis reports, lint integration, testbench generation, truth tables, K-maps, and FSM designer.
- AI command layer that translates requests such as “Create a 4-bit ripple-carry adder” into validated schematic transactions.

## Release 5 — multi-user professional deployment

- User accounts, PostgreSQL persistence, project sharing, role-based access, version history, collaboration presence, background synthesis workers, and object storage for exports.
