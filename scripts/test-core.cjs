const fs = require("node:fs");
const path = require("node:path");

const outputDirectory = path.resolve(__dirname, "../.test-dist");
fs.writeFileSync(path.join(outputDirectory, "package.json"), JSON.stringify({ type: "commonjs" }));

const core = require(path.join(outputDirectory, "index.js"));
const suites = [
  ["foundation", core.runFoundationSelfTests()],
  ["geography", core.runGeographySelfTests()],
];

for (const [suite, result] of suites) {
  process.stdout.write(`Mythos Atlas ${suite} self-tests: ${result.passed} passed\\n`);
  for (const name of result.names) process.stdout.write(`  ✓ ${name}\\n`);
}
