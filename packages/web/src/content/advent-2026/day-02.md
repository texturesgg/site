Combo Counter tracks live strings for every player and draws the hit count and total percent above the attacker's HUD, plus an optional escalating hit flash on the victim.

Because `scripts/sim.luau` only **reads** simulation state and sends confirmed events with `tgg.post`, the mod loader classifies it as **Display only**. You can stack it on top of Competitive or any online queue without splitting matchmaking.

## Confirming combos across rollbacks (`scripts/sim.luau`)

```luau
tgg.on.fighter_damaged(function(victim, dmg)
  if dmg.source_kind ~= tgg.source.FIGHTER or dmg.source == nil then
    return
  end
  local vp = victim.port
  local ap = dmg.source.port
  if vp < 0 or vp >= 4 or ap < 0 or ap >= 4 or vp == ap or victim.follower then
    return
  end

  local slot = state.victims[vp + 1]
  if slot.attacker ~= ap then
    if slot.attacker >= 0 then
      end_combo(vp, false)
    end
    slot = state.victims[vp + 1]
    slot.attacker = ap
    slot.hits = 0
    slot.damage = 0
  end

  slot.hits += 1
  slot.damage += dmg.amount
  slot.grace = GRACE_FRAMES

  tgg.post({
    attacker = ap,
    victim = vp,
    hits = slot.hits,
    damage = math.floor(slot.damage + 0.5),
    ended = false,
    ko = false,
  })
end)
```

## Drawing the HUD and tint (`scripts/view.luau`)

```luau
tgg.on.posted(function(value)
  local p: combo.ComboPost = value
  local s = slots[p.attacker + 1]
  s.hits = p.hits
  s.damage = p.damage
  s.victim = p.victim
  s.active = not p.ended
  s.ko = p.ko
  s.age = 0
  if not p.ended then
    s.flash = FLASH_FRAMES
  end
end)
```

## Why it works

1. **Use `tgg.post` for counters and announcements.** During rollback netplay, `fighter_damaged` can run more than once for the same frame as predictions get corrected. `tgg.post` buffers values until a frame is final, so `view.luau`'s `tgg.on.posted` sees each hit exactly once.
2. **State stays deterministic, visuals stay local.** `sim.luau` checks hitstun, tumble, knockdown, and grab states in `fighter_update` with a 45-frame grace timer. `view.luau` handles fading, color tiers (cyan -> amber -> crimson -> gold KO), and `tgg.draw.fighter_tint`.
3. **Zero queue split.** Neither `tgg.state` nor `tgg.post` mutates the match, so `tgg-script check` marks the mod as display-only automatically.
