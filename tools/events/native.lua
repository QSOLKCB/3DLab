-- Optional native Lua 5.3+ control, fed integer rows by route.js.
local events = {}
function emit(tick, kind, id, cell)
    assert(#events < 2048)
    events[#events + 1] = string.format('[%d,"%s",%d,%d]', tick, kind, id, cell)
end
dofile(arg[1])
local n, rows = io.read("*n","*n")
assert(n <= 16 and rows <= 120001)
for i = 1, n do rule(io.read("*n","*n","*n","*n","*n")) end
for i = 1, rows do step(io.read("*n","*n","*n","*n","*n","*n")) end
print("[" .. table.concat(events, ",") .. "]")
