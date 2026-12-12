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

int main(void)
{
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
