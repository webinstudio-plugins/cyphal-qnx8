// SPDX-License-Identifier: MIT
// GNU ld interposition is enabled on this test executable only.
#include "cyphal_bus_core.h"
#include <stdio.h>
#include <stdlib.h>

static CyphalBus bus;
static volatile unsigned calls;
static volatile bool armed;
void *__real_malloc(size_t);
void *__real_calloc(size_t, size_t);
void *__real_realloc(void *, size_t);
void __real_free(void *);
void *__wrap_malloc(size_t n) { if (armed) ++calls; return __real_malloc(n); }
void *__wrap_calloc(size_t n, size_t s) { if (armed) ++calls; return __real_calloc(n, s); }
void *__wrap_realloc(void *p, size_t n) { if (armed) ++calls; return __real_realloc(p, n); }
void __wrap_free(void *p) { if (armed) ++calls; __real_free(p); }

// Positive control: confirm that all four symbols actually reach the wrappers
// with this compiler, linker and sanitizer configuration.
static bool probe_wrappers(void)
{
    void *(*volatile allocate)(size_t) = malloc;
    void *(*volatile zero)(size_t, size_t) = calloc;
    void *(*volatile resize)(void *, size_t) = realloc;
    void (*volatile release)(void *) = free;
    armed = true;
    void *p = allocate(32);
    void *q = zero(2, 16);
    const bool allocated = p && q;
    void *r = resize(p, 64);
    const bool valid = allocated && r;
    release(r ? r : p);
    release(q);
    armed = false;
    const bool observed = calls == 5;
    calls = 0;
    return valid && observed;
}

int main(void)
{
    if (!probe_wrappers() || !cyphal_init(&bus)) return 1;
    CyphalJson out;
    const uint8_t payload[187] = {1, 2, 3};
    armed = true;
    bool ok = cyphal_stress(&bus, 128);
    for (unsigned i = 0; i < 1000 && ok; ++i) {
        ok = !cyphal_publish(&bus, LIDAR, canard_prio_low, payload, sizeof(payload)) &&
             !cyphal_rpc(&bus, payload, sizeof(payload)) &&
             !cyphal_devctl(&bus, DCMD_CYPHAL_EXPORT_JSON, &out, sizeof(out));
    }
    armed = false;
    printf("Direct malloc/calloc/realloc/free calls in transport and JSON path: %u\n", calls);
    return !(ok && !calls && cyphal_destroy(&bus));
}
