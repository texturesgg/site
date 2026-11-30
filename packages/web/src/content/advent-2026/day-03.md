Vampire Melee turns every neutral win into sustain: landing any fighter hit removes a configurable percentage of the damage dealt from your own percent, down to `0%`, with a rising green `-N%` popup and emerald flash.

## The entire gameplay rule (`scripts/sim.luau`)

```luau
local tgg = require("@tgg")

tgg.on.fighter_damaged(function(victim, dmg)
  if dmg.source_kind ~= tgg.source.FIGHTER or dmg.source == nil then
    return
  end
  local attacker = dmg.source
  if attacker == victim or dmg.amount <= 0 or attacker.out_of_play then
    return
  end

  local ratio = (tgg.settings.heal_percent :: number) / 100
  local healed = math.min(attacker.percent, dmg.amount * ratio)
  if healed <= 0 then
    return
  end

  attacker:set_percent(math.max(0, attacker.percent - healed))
  local shown = math.floor(healed + 0.5)
  if shown > 0 then
    tgg.post({ port = attacker.port, x = attacker.x, y = attacker.y, amount = shown })
  end
end)
```

## Why it works

1. **Check `dmg.source_kind` before using `dmg.source`.** `fighter_damaged` fires for stage hazards, items, and self-damage too. Checking `dmg.source_kind == tgg.source.FIGHTER` and `attacker ~= victim` keeps stage damage or self-hits from healing you.
2. **Settings are synced in netplay automatically.** Declaring `heal_percent` in `manifest.json` without `"local": true` lets the host tune lifesteal from `25%` to `200%` in the in-game Mods menu, and everyone in the room receives the host's value.
3. **World-space popups via `tgg.post`.** Passing `{ x = attacker.x, y = attacker.y, amount = shown }` through `tgg.post` lets `view.luau` spawn a rising label right at the point of impact with `tgg.draw.world_to_screen`.
