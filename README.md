# Visual Verilog Builder

A runnable first release of a browser-based digital schematic editor that turns visual circuits into synthesizable SystemVerilog RTL.

This repository is a production-oriented vertical slice: the architecture supports the full project vision, while the enabled component set is intentionally limited to the blocks that have complete editor, simulation, validation, and HDL-generation behavior today.

## Included now

- React + TypeScript + React Flow schematic canvas.
- Tailwind CSS Vite integration plus a polished Multisim-style workspace.
- Zustand state management.
- Drag/drop, click-to-add, move, rotate, delete, zoom, pan, multi-select, copy/paste, undo, and redo.
- Click-to-connect routed wires with live colors: blue=`0`, green=`1`, red=`X`.
- Toggle switches, push buttons, clock sources, constants, LEDs, probes, basic gates, 2:1 MUX, and positive-edge DFF with reset and enable.
- Real-time simulation run modes and step-by-step execution.
- Integrated waveform table.
- Validation for floating pins, multiple drivers, invalid clocks, unused outputs, unsupported blocks, and combinational loops.
- Guideline-formatted synthesizable SystemVerilog generation, `.sv` download, simple structural Verilog import, and XDC constraint template download.
- Separate FSM Design / ASM Chart workspace with validated NSL, continuous output logic, PSR generation, RTL preview, copy, and `.sv` download.
- IndexedDB autosave, explicit save/open, JSON import/export.
- Express API scaffold with a storage adapter interface.
- Unit tests and implementation roadmap.

## Start locally

Requirements: Node.js 20 or newer and npm.

```bash
npm install
npm run dev
```

Open the web editor at `http://localhost:5173`. The API health endpoint is available at `http://localhost:3001/api/health`.

## Verify the project

```bash
npm run typecheck
npm test
npm run build
```

## Use the editor

1. Load the included AND gate demo or create a blank project.
2. Drag components from the left panel onto the schematic.
3. Connect source handles on the right of components to input handles on the left.
4. Click a toggle switch to change its value.
5. Use the simulation controls to run clocks or step sequential logic.
6. Open the waveform tab to inspect captured values.
7. Click **Generate RTL** or **Download .sv**.

## Release boundary

The library visibly includes planned arithmetic, memory, hierarchy, FPGA, AI, and advanced parsing blocks so the product direction is clear. Planned entries are disabled rather than pretending to work. See `docs/ROADMAP.md` for the staged implementation plan.

## Repository structure

```text
apps/web   React application, core simulator, validator, generator, importer, tests
apps/api   Express API scaffold and storage adapter
docs       architecture, persistence schema, and roadmap
```

## Windows installation note

Open **Command Prompt** in the project folder and run:

```bat
npm install
npm run dev
```

If an older extracted copy reports a request to an unreachable internal package registry, delete that copy and use the updated archive. The packaged lockfile now uses the public npm registry.
