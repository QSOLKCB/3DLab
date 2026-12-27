-- Fixed, trusted event rules. Only the host advances flight time.
local last_x, last_s
function station(tick, east, forward, metres, width)
    local tile_x, tile_s = east // width, forward // width
    if tile_x ~= last_x or tile_s ~= last_s then
        emit("enter", tick, tile_x, tile_s)
        last_x, last_s = tile_x, tile_s
    end
    if metres > 0 and metres % 1000 == 0 then
        emit("kilometre", tick, metres // 1000)
    end
end
