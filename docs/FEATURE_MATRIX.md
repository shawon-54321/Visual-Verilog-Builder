# Feature matrix

## Implemented and usable now

| Area | Included |
| --- | --- |
| Schematic editing | Drag/drop, click-to-add, move, multi-select, rotate, delete, zoom, pan, copy/paste, undo/redo |
| Wiring | Click-to-connect handles, routed wires, live colors for `0`, `1`, `X` |
| Inputs and outputs | Toggle, push button, clock, constants, LED, probe |
| Gates | AND, OR, NOT, NAND, NOR, XOR, XNOR, BUFFER |
| Blocks | 2:1 MUX, DFF with clock/reset/enable |
| Simulation | Live combinational propagation, clock stepping, sequential updates, run modes, waveform capture |
| Validation | Floating pins, unused outputs, multiple drivers, invalid clocks, combinational loops, unsupported blocks |
| HDL | Guideline-formatted synthesizable SystemVerilog generation, `.sv` export, constraints template, simple structural `assign` importer |
| FSM / ASM | Structured module, signal, state, transition, output, reset, validation, preview, copy, and `.sv` generation workflow |
| Projects | IndexedDB autosave, save/open, JSON import/export |
| Backend | Express project CRUD scaffold with replaceable storage adapter |
| Quality | TypeScript strict mode, unit tests, production build, dependency audit |

## Represented in the library but intentionally disabled

Arithmetic blocks, broader sequential blocks, memory blocks, and FPGA primitives are displayed as planned items so the catalog direction is visible without pretending their simulation or synthesis behavior is complete.

## Roadmap items

Manual orthogonal waypoints, junction nodes, bus routing, VCD export, hierarchy, parameterized reusable modules, full ANTLR elaboration, behavioral `always`/`case` schematic reconstruction, truth tables, K-maps, AI circuit generation, VHDL export, board presets, and synthesis integration are staged in `ROADMAP.md`.
