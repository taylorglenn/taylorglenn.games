// Builds every game that has its own build.js, so adding a game never means touching this file.
const fs = require('fs');
const path = require('path');

for (const entry of fs.readdirSync(__dirname, { withFileTypes: true })) {
  const buildScript = path.join(__dirname, entry.name, 'build.js');
  if (entry.isDirectory() && fs.existsSync(buildScript)) require(buildScript);
}
