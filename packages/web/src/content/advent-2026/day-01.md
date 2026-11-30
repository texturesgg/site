Black Ice scales three fighter attributes the first time each fighter spawns in a match:

- `TRACTION` down to 10% (configurable in Mods settings)
- `AIR_FRICTION` down to 20%
- `DASH_SPEED` up by 15%

Every character slides across the stage and gets Luigi-length wavedashes without changing any move frame data.

## The core simulation (`scripts/sim.luau`)

```luau
local tgg = require("@tgg")

-- Attributes persist across stocks in a match, so scale each fighter once.
local state = tgg.state({ done = {} :: { [tgg.Fighter]: boolean } })

-- match_setup runs before the match's first fighter_spawn (match_start comes after).
tgg.on.match_setup(function()
  state.done = {}
end)

tgg.on.fighter_spawn(function(fighter)
  if state.done[fighter] then
    return
  end
  state.done[fighter] = true

  local traction_scale = (tgg.settings.traction :: number) / 100
  fighter:set_attribute(tgg.attribute.TRACTION, fighter:attribute(tgg.attribute.TRACTION) * traction_scale)
  fighter:set_attribute(tgg.attribute.AIR_FRICTION, fighter:attribute(tgg.attribute.AIR_FRICTION) * 0.2)
  fighter:set_attribute(tgg.attribute.DASH_SPEED, fighter:attribute(tgg.attribute.DASH_SPEED) * 1.15)
end)
```

## Why it works

1. **Reset in `match_setup`, not `match_start`.** A match's initial `fighter_spawn` fires before `match_start`. Clearing `state.done` in `match_setup` ensures every fighter gets scaled on stock 1 of a fresh match, and never gets scaled twice after a KO.
2. **Rollback safety comes for free.** Keeping `done` inside `tgg.state(...)` means rollback saves and restores it automatically alongside Melee's simulation state.
3. **Visuals stay in `view.luau`.** The frosty speed trail behind sliding fighters lives in `scripts/view.luau` using `tgg.draw.world_to_screen` and `tgg.draw.circle`. Presentation code never runs during rollback re-runs and never affects sync.
