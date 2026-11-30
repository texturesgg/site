Turbo Melee brings classic cancel-on-hit combos to native rollback netplay in under 50 lines of Luau. Land any normal, aerial, or hitting special, and the moment hitlag ends your fighter cancels cleanly into `WAIT` (grounded) or `FALL` (airborne) so you can chain straight into your next move.

## Cancel-on-hit without eating inputs (`scripts/sim.luau`)

```luau
local tgg = require("@tgg")

-- Maps each fighter handle to the attack action waiting to cancel once hitlag ends.
local state = tgg.state({ pending = {} :: { [tgg.Fighter]: number } })

local function is_cancelable_attack(action: number, hitlag: number): boolean
  if action >= tgg.action.ATTACK11 and action <= tgg.action.ATTACK_AIR_LW then
    return true
  end
  return action >= tgg.action.FIGHTER_FIRST and hitlag > 0
end

tgg.on.match_setup(function()
  state.pending = {}
end)

tgg.on.fighter_damaged(function(victim, dmg)
  if dmg.source_kind ~= tgg.source.FIGHTER or dmg.source == nil then
    return
  end
  local attacker = dmg.source
  if attacker == victim or attacker.out_of_play then
    return
  end
  if is_cancelable_attack(attacker.action, attacker.hitlag) then
    state.pending[attacker] = attacker.action
  end
end)

tgg.on.fighter_update(function(fighter)
  local expected = state.pending[fighter]
  if expected == nil then
    return
  end
  if fighter.out_of_play or fighter.action ~= expected then
    state.pending[fighter] = nil
    return
  end
  if fighter.hitlag == 0 then
    state.pending[fighter] = nil
    local target = if fighter.grounded then tgg.action.WAIT else tgg.action.FALL
    if fighter:enter_action(target) then
      tgg.post({ port = fighter.port })
    end
  end
end)
```

## Why it works

1. **Wait for `hitlag == 0` in `fighter_update`.** `fighter_update` runs at the end of each logic frame, right before the next frame's interrupt check. Calling `fighter:enter_action(WAIT/FALL)` on the exact frame hitlag finishes leaves the fighter actionable on frame 1 of the very next frame — zero eaten button presses.
2. **Track the attack's `action` id.** Storing `state.pending[attacker] = attacker.action` prevents two subtle bugs: if the attacker trades and gets put into hitstun (`DAMAGE_*`), we never cancel their hitstun; and if a remote projectile (like a Fox laser) connects after the shooter already entered `DASH` or `FALL`, `hitlag == 0` and the non-attack action ensure we never interrupt movement.
3. **Visual feedback stays local.** Posting `{ port = fighter.port }` triggers a 9-frame golden-white `tgg.draw.fighter_tint` flash in `view.luau` so every cancel reads cleanly in play and clips.
