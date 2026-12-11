const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const htmlFiles = fs.readdirSync(root).filter(file => file.endsWith(".html"));
const jsFiles = fs.readdirSync(root).filter(file => file.endsWith(".js"));
let failures = 0;

function fail(message) {
  failures++;
  console.error(`FAIL: ${message}`);
}

for (const file of jsFiles) {
  try {
    execFileSync(process.execPath, ["--check", path.join(root, file)], { stdio: "pipe" });
  } catch (error) {
    fail(`${file} has invalid JavaScript`);
  }
}

for (const file of htmlFiles) {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  const stripped = source.replace(/<script[\s\S]*?<\/script>/gi, "");
  const openHtml = (stripped.match(/<html(?:\s|>)/gi) || []).length;
  const openHead = (stripped.match(/<head(?:\s|>)/gi) || []).length;
  const openBody = (stripped.match(/<body(?:\s|>)/gi) || []).length;
  if (openHtml !== 1) fail(`${file} must contain exactly one html element`);
  if (openHead !== 1) fail(`${file} must contain exactly one head element`);
  if (openBody !== 1) fail(`${file} must contain exactly one body element`);

  for (const match of source.matchAll(/(?:href|src)="([^"#]+)"/g)) {
    const target = match[1];
    if (target.includes("${")) continue;
    if (/^(?:https?:|mailto:|tel:|data:)/.test(target)) continue;
    const localTarget = target.split(/[?#]/)[0];
    if (localTarget && !fs.existsSync(path.join(root, localTarget))) {
      fail(`${file} references missing local file: ${target}`);
    }
  }
}

if (fs.readFileSync(path.join(root, "contact.html"), "utf8").includes("YOUR-EMAIL")) {
  fail("contact.html still contains a placeholder email");
}

const indexSource = fs.readFileSync(path.join(root, "index.html"), "utf8");
for (const id of [
  "categoryList",
  "statusFilter",
  "formatFilter",
  "seasonFilter",
  "yearFilter",
  "scoreFilter",
  "sortFilter",
  "resetFilters"
]) {
  if (!indexSource.includes(`id="${id}"`)) {
    fail(`index.html is missing filter control: ${id}`);
  }
}

if (failures) {
  console.error(`\n${failures} site check(s) failed.`);
  process.exit(1);
}

console.log(`PASS: ${htmlFiles.length} HTML pages and ${jsFiles.length} JavaScript files checked.`);
