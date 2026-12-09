# Mythos Atlas

**Every seed tells a different story.**

Mythos Atlas is an offline-first, deterministic procedural cartography engine for creating illustrated fantasy worlds. It is designed to run locally in a browser, as an installable PWA, and in native Android, Windows, and Linux application shells.

## Project principles

- **No AI:** no machine-learning models, LLMs, AI APIs, or generated content services.
- **Offline-first:** world generation runs entirely on the user's device.
- **Deterministic:** the same seed, configuration, and engine version reproduce the same world.
- **Portable:** world projects use a documented, versioned JSON format.
- **Cross-platform:** one shared generation engine powers every supported interface.
- **Open source:** licensed under Apache License 2.0.

## Planned capabilities

- Continents, islands, coastlines, elevation, mountains, and hills
- Climate, rainfall, temperature, and biome simulation
- Rivers, lakes, watersheds, and drainage
- Kingdoms, empires, settlements, and political borders
- Procedural names, roads, and trade routes
- Fantasy, Dark Fantasy, and Cyberpunk cartographic themes
- Interactive editing and map layers
- PNG, SVG, PDF, and JSON project export

## Architecture

The repository is organized as a workspace:

- `apps/web`: browser application and PWA
- `apps/android`: Android application shell
- `apps/desktop`: Windows and Linux application shell
- `apps/cli`: optional command-line interface
- `packages/core`: deterministic world-generation engine
- `packages/renderer`: SVG and Canvas cartographic rendering
- `packages/editor`: shared editing logic and tools
- `packages/shared`: shared schemas and utilities

The core engine must not depend on browser APIs, native APIs, network access, or UI frameworks.

## Development status

**Early development.** M0 deterministic foundations are implemented and CI-verified. M1 planar geography has its first plate-inspired relief implementation under validation. Hydrology, climate, erosion, civilization simulation, and native platform packaging are not yet implemented.

## License

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE).

## Guiding rule

A generated world belongs to the user. It must be possible to create, save, move, reopen, and render a world without an account or network connection.
