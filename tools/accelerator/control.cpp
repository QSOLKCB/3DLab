// Independent C++ control for the 27 x 27 double precision height grid.
// No fast math or fused multiply-add. Unsigned operations wrap as in Math.imul.
using U = unsigned;
static_assert(sizeof(U) == 4 && sizeof(double) == 8);

static double value(U seed, int x, int z) {
    U h = seed ^ U(x) * 0x1f1f1f1fu ^ U(z) * 0x45d9f3bu;
    h = (h ^ (h >> 16)) * 0x7feb352du;
    h = (h ^ (h >> 15)) * 0x846ca68bu;
    return (h ^ (h >> 16)) / 4294967296.;
}

static double smooth(double t) { return t*t*(3-2*t); }

static double noise(U seed, double x, double z, double scale) {
    x /= scale;
    z /= scale;
    int i = int(__builtin_floor(x)), j = int(__builtin_floor(z));
    double u = smooth(x-i);
    auto row = [&](int k) {
        double a = value(seed,i,k);
        return a + (value(seed,i+1,k)-a)*u;
    };
    double a = row(j);
    return a + (row(j+1)-a)*smooth(z-j);
}

extern "C" const double* generate(U seed, int east, int forward) {
    if (east < -1000000 || east > 1000000 || forward < -1000000 || forward > 1000000)
        return nullptr;
    static thread_local double grid[729];
    for (int j = 0; j < 27; ++j) {
        double s = (forward*24+j-1)*8;
        double bend = 92*(noise(seed^117,0,s,230)-.5)+36*(noise(seed^37,0,s,104)-.5);
        for (int i = 0; i < 27; ++i) {
            double x = (east*24+i-1)*8;
            double bank = __builtin_fabs(x-bend)-30-23*noise(seed^9,x,s,119);
            double ridge = 1-__builtin_fabs(2*noise(seed^73,x,s,165)-1);
            double rock = noise(seed^15,x,s,62)-.5, scree = noise(seed^54,x,s,24)-.5;
            double t = (bank-12)/203;
            double high = t < 0 ? 0 : t > 1 ? 1 : t;
            grid[j*27+i] = (bank*.36 < 38 ? bank*.36 : 38)
                + smooth(high)*(6+111*ridge*ridge+44*rock+18*scree)
                + 15*rock+6*scree+2*(noise(seed^123,x,s,11)-.5);
        }
    }
    return grid;
}
