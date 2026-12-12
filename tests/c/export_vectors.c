// SPDX-License-Identifier: MIT
// Feed actual libcanard wire bytes and upstream XXH3 results to the JS parity test.
#include "cyphal_bus_core.h"
#include <inttypes.h>
#include <stdio.h>
#include <string.h>

static void print_frame(void *context, uint32_t id, canard_bytes_t bytes)
{
    (void)context;
    CyphalFrame f = {.id = id, .length = (uint8_t)bytes.size};
    memcpy(f.data, bytes.data, bytes.size);
    printf(" %08" PRIx32 "/", id);
    for (size_t i = 0; i < f.length; ++i) printf("%02x", (unsigned)f.data[i]);
    printf("/%016" PRIx64, cyphal_frame_checksum(&f));
}

// Reproducible client trace independent of libcanard's internal object layout.
// Expose offsets relative to the arena, never absolute addresses.
static int export_arena(void)
{
    static _Alignas(O1HEAP_ALIGNMENT) uint8_t arena[CYPHAL_ARENA_SIZE];
    O1HeapInstance *heap = o1heapInit(arena, sizeof(arena));
    if (!heap) return 1;
    void *slots[96] = {0};
    uint32_t state = UINT32_C(0x5a17ca11);
    for (unsigned i = 0; i < 4096; ++i) {
        state = state * UINT32_C(1664525) + UINT32_C(1013904223);
        const unsigned index = (state >> 8) % 96U;
        if (slots[index]) {
            o1heapFree(heap, slots[index]);
            slots[index] = NULL;
        } else {
            const size_t bytes = i % 257U == 0 ? sizeof(arena) : 1U + (state >> 16) % 800U;
            slots[index] = o1heapAllocate(heap, bytes);
        }
        const size_t offset = slots[index] ? (size_t)((uintptr_t)slots[index] - (uintptr_t)arena) : 0;
        const O1HeapDiagnostics d = o1heapGetDiagnostics(heap);
        if (!o1heapDoInvariantsHold(heap)) return 1;
        printf("%u %zu %zu %zu %zu\n", index, offset, d.allocated, d.peak_allocated, (size_t)d.oom_count);
    }
    for (unsigned i = 0; i < 96; ++i) if (slots[i]) o1heapFree(heap, slots[i]);
    return !(o1heapDoInvariantsHold(heap) && o1heapGetDiagnostics(heap).allocated == 0);
}

int main(int argc, char **argv)
{
    if (argc == 2 && strcmp(argv[1], "--arena") == 0) return export_arena();
    if (argc != 1) return 2;
    static CyphalBus bus;
    if (!cyphal_init(&bus)) return 1;
    bus.tap = print_frame;
    uint8_t payload[CYPHAL_EXTENT];
    for (size_t n = 0; n <= CYPHAL_EXTENT; ++n) {
        for (size_t i = 0; i < n; ++i) payload[i] = (uint8_t)(i * 73 + n * 19);
        printf("%zu %016" PRIx64, n, cyphal_checksum(payload, n));
        if (cyphal_publish(&bus, LIDAR, canard_prio_nominal, payload, n) != 0) return 1;
        printf(" %016" PRIx64 "\n", bus.stats.payload_checksum);
    }
    if (cyphal_rpc(&bus, "status?", 7) != 0) return 1;
    puts("");
    return cyphal_destroy(&bus) ? 0 : 1;
}
