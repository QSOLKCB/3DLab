// One synchronous borrow per tile. The returned grid expires on the next call
// on this thread. Never share a scratch address across workers.
use std::cell::RefCell;
#[path = "../../cli/src/terrain/kernel.rs"]
#[allow(dead_code)]
mod kernel;

thread_local! {
    static GRID: RefCell<[f64;729]> = const { RefCell::new([0.;729]) };
}

#[no_mangle]
pub extern "C" fn generate(seed: u32, east: i32, forward: i32) -> *const f64 {
    if east.unsigned_abs().max(forward.unsigned_abs()) > 1_000_000 {
        return std::ptr::null();
    }
    GRID.with(|grid| {
        let Ok(mut data) = grid.try_borrow_mut() else {
            return std::ptr::null();
        };
        kernel::halo(seed, east, forward, &mut data);
        data.as_ptr()
    })
}
