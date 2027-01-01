# Evidence images

`viewports/` holds Planning (level 12, the busiest board) and the signal configuration sheet at every viewport the brief requires. They are regenerated from the real build by `NODE_PATH=$(npm root -g) node tools/capture-evidence.cjs` and are evidence of layout only. Geometry is asserted by `tools/e2e-web.cjs`; these images let a reviewer check it by eye. They are not a sign-off.
- `memory-samples.json`: raw per-retry heap samples from the 3 x 50 retry memory protocol (desktop Chromium, written by `tools/stability-check.cjs`). Not a device measurement.
