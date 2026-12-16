# Vera Node 0.2.0 Stable 10

The Stable and Beta initialization selectors now match the Vera Web catalog at `8b4b0f09776a1228e2ad5047fc0bb56a69c95562`. Both channels use the original release [veranode-zero-1-74a425ef417037b9](https://github.com/deradrea/Daily-BangleApps/releases/tag/veranode-zero-1-74a425ef417037b9).

- The 304290-byte initializer has SHA-256 `74a425ef417037b98cb0ac1572b4cc2cbc7c54fb2cb7d177d991e6b4d37da1e6`.
- Runtime `veranode-0.2.0-dev-431266536aa528ed` is unchanged. The source commit is `0a001e21d44853c199ba12c33112a72f74849509`.
- The minimum Mobile version is 1.0.237. The current Google Play internal version is 1.0.245.
- Stable 9 remains available by revision for provenance and existing operations. Do not overwrite any historical artifact.

Run `node bin/verify-veranode-installable.cjs --remote` to verify the Git source manifest, the rebuilt initializer and the GitHub download. Run the Vera Node tests after committing changes to the selection since the builders read Git objects from HEAD. The tests use the pinned submodules and the Mobile native hash fixture in the adjacent vera-mobile project.

This catalog alignment performs no device initialization, data transfer or broker change. The original descriptor and its validation flags remain intact. The 24-hour trial is suspended.
