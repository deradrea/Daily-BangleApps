# Vera Node 0.2.0 Stable 11

The authorized app can start optical acquisition during session preparation. The first 30-second window uses only fresh samples. A session renewal keeps its current cadence. The barometer is refreshed ahead of the deadline.

The runtime tested on Bangle.js 2 with Espruino 2v29 is aa7c22c7bb60e91e. A five-minute run on Vera Test 1.0.249 recorded ten distinct samples with heart rate and temperature, including the first at approximately 30 seconds. Only the watch reconnected during the run. The test covered a preserving runtime update. Full initialization and the suspended 24-hour trial were excluded.

The dedicated initializer is veranode-zero-1-10a3006b75ede520. Its SHA-256 is 10a3006b75ede520d65f2175c1c2a693f1d3f9499f84b7fdbbf599a7d53a2127. It requires the 1.0.249 client with this hash pinned. Keep the Web catalog on Stable 10 until compatible clients have been distributed. Full initialization replaces device data. Do not initialize a watch to change the release label.
