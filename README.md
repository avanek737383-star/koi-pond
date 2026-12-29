# Koi Pond

Interactive top-view koi pond service for Andrew's NUC, served through Tailscale.

- Local backend: `server.py` on port 8110
- Tailnet service: port 8460
- Version: see `VERSION`
- v1.2.7 (Dec 28, 2026): embedded Music/Options pills align with the Aero Awake sun row (safe-area + 28px top, 44px tall portrait; top 6px / 40px landscape) instead of floating above it.
- v1.2.6 (Dec 25, 2026): adaptive quality for long phone sessions (Andrew: after ~12 min the fish went super glitchy and Awake would not toggle off). Touch devices start at DPR cap 1.5 / refraction 0.5 / 1024 shadow map; a frame-time monitor steps quality down (never up mid-session) if frames average worse than ~42fps, ending at DPR 1 with the refraction pass skipped. Same-size resizes are no-ops instead of reallocating render targets, scenery replants dispose old GPU resources, pellet geometry/material are shared, koi normals recompute staggered half-per-frame, cluster-pad matrices update on alternate frames.
- v1.2.5 (Dec 24, 2026): loading percentage overlay on raw-link open; surface vegetation planted to screen edges (placement scales with frustum, denser instanced layers) instead of a fixed-box clump on big screens.
