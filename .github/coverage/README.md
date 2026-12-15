# Local authored coverage
Run from the repository root with Node, npm and Chromium available:

```sh
npm ci --ignore-scripts
npm ci --prefix .github/coverage --ignore-scripts
CHROMIUM_EXECUTABLE=/path/to/chromium npm --prefix .github/coverage run coverage
```

If Chromium was installed for the locked Playwright version, omit
`CHROMIUM_EXECUTABLE`. The command instruments the shipped `game.ts`, serves
the in-memory bundle on an ephemeral loopback port, exercises the game in
headless Chromium, and reports authored line and branch coverage as JSON.
The fixture positions the player and vehicle for deterministic setup; the
game handles the mission, driving, collision, recovery and input behavior.
It blocks requests outside loopback. It does not overwrite the shipped
bundle. Pull requests run the same report in a non-blocking step; no
coverage requirement or upload is added.
