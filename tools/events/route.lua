-- Trusted replay observer. Only integers cross the bridge.
local rules, count, mask, taken = {}, 0, 0, 0
function rule(zone, x, z, width, depth)
    count = count + 1
    rules[count] = {zone = zone == 1, x = x, z = z, right = x + width, bottom = z + depth}
end

function step(tick, cell, bits, flag, done, columns)
    local x, z = cell % columns, cell // columns
    if tick == 0 then emit(tick, "spawn", 0, cell) end
    for i = 1, count do
        local r = rules[i]
        local inside = x >= r.x and x < r.right and z >= r.z and z < r.bottom
        if inside and not r.active then
            r.active = true
            emit(tick, r.zone and "enter" or "checkpoint", i, cell)
        elseif not inside and r.zone and r.active then
            r.active = false
            emit(tick, "leave", i, cell)
        end
    end
    if ((mask ~ bits) & 1) ~= 0 then emit(tick, "relay A", 0, cell) end
    if ((mask ~ bits) & 2) ~= 0 then emit(tick, "relay B", 0, cell) end
    if flag > taken then emit(tick, "flag", 0, cell) end
    if done == 1 then emit(tick, "capture", 0, cell) end
    mask, taken = bits, flag
end

-- One host call carries up to twelve consecutive samples. Still evaluate
-- every tick in order, even when the runner stays in the same cell.
function batch(first, columns, ...)
    local rows = {...}
    for i = 1, #rows do
        local n = rows[i]
        step(first + i - 1, n // 16, (n // 4) % 4, (n // 2) % 2, n % 2, columns)
    end
end
