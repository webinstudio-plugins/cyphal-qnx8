// SPDX-License-Identifier: MIT
#include "cyphal_bus_core.h"
#include "yyjson.h"
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static CyphalBus bus;
static unsigned checks;
#define CHECK(condition) do { \
    if (!(condition)) { \
        fprintf(stderr, "FAIL %s:%d  %s\n", __FILE__, __LINE__, #condition); \
        exit(EXIT_FAILURE); \
    } \
    ++checks; \
} while (0)

typedef struct { CyphalFrame frames[64]; size_t count; bool inside; } Trace;
static Trace trace;

static void capture(void *ctx, uint32_t id, canard_bytes_t bytes)
{
    Trace *t = ctx;
    const uintptr_t p = (uintptr_t)bytes.data;
    if (p < (uintptr_t)bus.arena || p + bytes.size > (uintptr_t)bus.arena + sizeof(bus.arena))
        t->inside = false;
    if (t->count == 64 || bytes.size > 64) abort();
    CyphalFrame *f = &t->frames[t->count++];
    f->id = id;
    f->length = (uint8_t)bytes.size;
    memcpy(f->data, bytes.data, bytes.size);
    f->checksum = cyphal_frame_checksum(f);
}

static void begin_trace(void)
{
    trace = (Trace){ .inside = true };
    bus.tap = capture;
    bus.tap_context = &trace;
}

static int inject(CyphalFrame *f)
{
    return cyphal_devctl(&bus, DCMD_CYPHAL_INJECT_FRAME, f, sizeof(*f));
}

static void allocator(void)
{
    static _Alignas(O1HEAP_ALIGNMENT) uint8_t memory[CYPHAL_ARENA_SIZE];
    O1HeapInstance *h = o1heapInit(memory, sizeof(memory));
    CHECK(h != NULL);
    CHECK(o1heapDoInvariantsHold(h));
    CHECK(o1heapGetDiagnostics(h).allocated == 0);
    CHECK(o1heapGetDiagnostics(h).capacity < CYPHAL_ARENA_SIZE);
    void *fragments[128];
    bool aligned = true, valid = true;
    for (size_t i = 0; i < 128; ++i) {
        fragments[i] = o1heapAllocate(h, 1 + (i * 17) % 250);
        aligned &= fragments[i] && (uintptr_t)fragments[i] % O1HEAP_ALIGNMENT == 0;
        valid &= o1heapDoInvariantsHold(h);
    }
    CHECK(aligned);
    CHECK(valid);
    const size_t peak = o1heapGetDiagnostics(h).peak_allocated;
    for (size_t i = 0; i < 128; i += 2) o1heapFree(h, fragments[i]);
    CHECK(o1heapGetDiagnostics(h).allocated < peak);
    CHECK(o1heapDoInvariantsHold(h));
    for (size_t i = 1; i < 128; i += 2) o1heapFree(h, fragments[i]);
    CHECK(o1heapGetDiagnostics(h).allocated == 0);
    CHECK(o1heapGetDiagnostics(h).oom_count == 0);
    void *large = o1heapAllocate(h, 30000);
    CHECK(large != NULL); // formerly fragmented free space has coalesced
    o1heapFree(h, large);
    CHECK(o1heapDoInvariantsHold(h));
    // Isolated negative test, independent of the zero-OOM transport arena.
    CHECK(!o1heapAllocate(h, sizeof(memory)));
    CHECK(o1heapGetDiagnostics(h).oom_count == 1);
    CHECK(o1heapDoInvariantsHold(h));
}

static void message_roundtrip(void)
{
    CHECK(cyphal_init(&bus));
    CHECK(bus.nodes[0].node_id == ACTUATOR && bus.nodes[1].node_id == SAFETY && bus.nodes[2].node_id == LIDAR);
    CHECK(bus.nodes[0].tx.fd && bus.nodes[1].tx.fd && bus.nodes[2].tx.fd);
    CHECK(canard_find_subscription(&bus.nodes[1], canard_kind_message_13b, LIDAR_SUBJECT) != NULL);
    begin_trace();
    const uint8_t xyz[] = {0x61, 0x62, 0x63};
    CHECK(cyphal_publish(&bus, ACTUATOR, canard_prio_high, xyz, 3) == 0);
    CHECK(trace.count == 1 && trace.inside);
    CHECK(trace.frames[0].length == 4 && trace.frames[0].data[3] == 0xe0);
    CHECK(trace.frames[0].id == ((3U << 26) | (3U << 21) | (TORQUE_SUBJECT << 8) | ACTUATOR));
    CHECK(bus.stats.transfers == 1 && bus.stats.source == ACTUATOR && bus.stats.destination == SAFETY);
    CHECK(bus.stats.payload_checksum == UINT64_C(0x78af5f94892f3950));
    CHECK(bus.stats.payload_size == 3 && memcmp(bus.last_payload, xyz, sizeof(xyz)) == 0);
    CHECK(inject(&trace.frames[0]) == 0);
    CHECK(bus.stats.transfers == 1); // duplicate TID is silently suppressed
    begin_trace();
    uint8_t payload[187];
    for (size_t i = 0; i < sizeof(payload); ++i) payload[i] = (uint8_t)i;
    CHECK(cyphal_publish(&bus, LIDAR, canard_prio_low, payload, sizeof(payload)) == 0);
    CHECK(trace.count == 3 && trace.inside);
    CHECK(trace.frames[0].length == 64 && trace.frames[1].length == 64 && trace.frames[2].length == 64);
    CHECK(trace.frames[0].data[63] == 0xa0 && trace.frames[1].data[63] == 0 && trace.frames[2].data[63] == 0x60);
    CHECK(bus.stats.payload_size == sizeof(payload));
    CHECK(memcmp(bus.last_payload, payload, sizeof(payload)) == 0);
    CHECK(bus.stats.payload_checksum == cyphal_checksum(payload, sizeof(payload)));
    CHECK(bus.stats.source == LIDAR && bus.stats.destination == SAFETY && bus.stats.priority == canard_prio_low);
    CHECK(cyphal_destroy(&bus));

    // Recalculate per-frame checksum after mutation, so the transfer CRC is
    // the layer that must catch this fault on the final frame.
    CHECK(cyphal_init(&bus));
    trace.frames[1].data[2] ^= 1U;
    trace.frames[1].checksum = cyphal_frame_checksum(&trace.frames[1]);
    CHECK(inject(&trace.frames[0]) == 0 && inject(&trace.frames[1]) == 0);
    CHECK(bus.stats.transfers == 0);
    CHECK(inject(&trace.frames[2]) == EBADMSG);
    CHECK(bus.nodes[1].err.rx_transfer == 1 && bus.stats.rx_errors == 1);
    CHECK(bus.stats.transfers == 0 && bus.stats.checksum_errors == 0);
    CHECK(cyphal_destroy(&bus));
}

static void priority_rpc_and_tid(void)
{
    CHECK(cyphal_init(&bus));
    begin_trace();
    CHECK(cyphal_enqueue(&bus, SAFETY, canard_prio_optional, "low", 3) == 0);
    CHECK(cyphal_enqueue(&bus, SAFETY, canard_prio_exceptional, "now", 3) == 0);
    CHECK(bus.stats.frames == 0 && canard_pending_ifaces(&bus.nodes[1]) == 1);
    CHECK(cyphal_flush(&bus, SAFETY) == 0);
    CHECK(trace.count == 2 && trace.inside);
    CHECK((trace.frames[0].id >> 26) == canard_prio_exceptional);
    CHECK((trace.frames[1].id >> 26) == canard_prio_optional);
    CHECK(memcmp(trace.frames[0].data, "now", 3) == 0);
    CHECK(canard_pending_ifaces(&bus.nodes[1]) == 0);
    begin_trace();
    CHECK(cyphal_rpc(&bus, "status?", 7) == 0);
    CHECK(bus.stats.requests == 1 && bus.stats.responses == 1);
    CHECK(bus.stats.source == ACTUATOR && bus.stats.destination == SAFETY);
    CHECK(trace.count == 2 && (trace.frames[0].id & (1U << 24)) && !(trace.frames[1].id & (1U << 24)));
    CHECK((trace.frames[0].data[7] & 31U) == (trace.frames[1].data[7] & 31U));
    CHECK(memcmp(bus.last_payload, "status?", 7) == 0);
    uint8_t large[124] = {0xde, 0xad, 0xbe, 0xef};
    CHECK(cyphal_rpc(&bus, large, sizeof(large)) == 0);
    CHECK(bus.stats.transfer_id == 1 && bus.stats.payload_size == sizeof(large));
    CHECK(memcmp(bus.last_payload, large, sizeof(large)) == 0);
    bus.tap = NULL;
    bool wrap = true;
    for (unsigned i = 0; i < 97; ++i) {
        wrap &= cyphal_publish(&bus, ACTUATOR, canard_prio_fast, "xyz", 3) == 0;
        wrap &= bus.stats.transfer_id == (i % 32);
    }
    CHECK(wrap && bus.stats.transfer_id == 0);
    CHECK(cyphal_publish(&bus, SAFETY, canard_prio_high, large, 9) == 0);
    CHECK(bus.stats.payload_size == 11 && bus.last_payload[9] == 0 && bus.last_payload[10] == 0);
    CHECK(cyphal_destroy(&bus));
}

static void device_and_json(void)
{
    CHECK(cyphal_init(&bus));
    CHECK(cyphal_devctl(&bus, -1, NULL, 0) == ENOTTY);
    CHECK(cyphal_devctl(&bus, DCMD_CYPHAL_GET_STATS, NULL, 0) == EINVAL);
    CHECK(cyphal_devctl(&bus, DCMD_CYPHAL_INJECT_FRAME, NULL, 0) == EINVAL);
    CHECK(cyphal_devctl(&bus, DCMD_CYPHAL_RESET_PEAK, NULL, 5) == EINVAL);
    CHECK(cyphal_devctl(&bus, DCMD_CYPHAL_EXPORT_JSON, NULL, 0) == EINVAL);
    CyphalFrame frame = { .id = (3U << 21) | (OVERRIDE_SUBJECT << 8) | SAFETY,
                          .length = 4, .data = {0x61, 0x62, 0x63, 0xe0} };
    frame.checksum = cyphal_frame_checksum(&frame);
    CHECK(inject(&frame) == 0);
    CHECK(bus.stats.transfers == 1 && bus.stats.destination == ACTUATOR);
    frame.data[0] ^= 1;
    CHECK(cyphal_frame_checksum(&frame) != frame.checksum);
    CHECK(inject(&frame) == EBADMSG);
    CHECK(bus.stats.transfers == 1 && bus.stats.checksum_errors == 1 && bus.stats.frames == 1);
    frame.length = 65;
    CHECK(inject(&frame) == EINVAL);
    frame.length = 9;
    CHECK(inject(&frame) == EINVAL);
    frame.length = 0;
    CHECK(inject(&frame) == EINVAL);
    frame.length = 4;
    frame.id |= 1U << 29;
    CHECK(inject(&frame) == EINVAL);
    CyphalJson out;
    CHECK(cyphal_export(&bus, out.data, 4) == 0 && out.data[0] == 0);
    CHECK(cyphal_devctl(&bus, DCMD_CYPHAL_EXPORT_JSON, &out, sizeof(out)) == 0);
    yyjson_doc *doc = yyjson_read(out.data, strlen(out.data), 0);
    CHECK(doc != NULL);
    yyjson_val *root = yyjson_doc_get_root(doc);
    CHECK(yyjson_is_obj(root) && yyjson_obj_size(root) == 21);
    CHECK(yyjson_equals_str(yyjson_obj_get(root, "schema"), "cyphalqnx.stats.v1"));
    CHECK(yyjson_equals_str(yyjson_obj_get(root, "device"), CYPHAL_DEVICE));
    CHECK(yyjson_get_uint(yyjson_obj_get(root, "arena_bytes")) == 65536);
    CHECK(yyjson_get_bool(yyjson_obj_get(root, "invariants")));
    CHECK(yyjson_equals_str(yyjson_obj_get(root, "xxh3_64"), "78af5f94892f3950"));
    CHECK(yyjson_get_uint(yyjson_obj_get(root, "checksum_errors")) == 1);
    yyjson_doc_free(doc);
    CHECK(cyphal_destroy(&bus));
}

static void monotonic_input(void)
{
    const canard_us_t time = 1000000;
    const canard_us_t timeout = CANARD_DEFAULT_TRANSFER_ID_TIMEOUT_us;
    CHECK(cyphal_poll_at(NULL, time) == EINVAL);
    CHECK(cyphal_init(&bus));
    CHECK(cyphal_poll_at(&bus, -1) == EINVAL);
    CHECK(cyphal_poll_at(&bus, INT64_MAX) == EINVAL);
    CHECK(cyphal_poll_at(&bus, time) == 0);
    CHECK(cyphal_poll_at(&bus, time - 1) == EINVAL && bus.now_us == time);
    CyphalFrame frame = { .id = (3U << 21) | (OVERRIDE_SUBJECT << 8) | SAFETY,
                          .length = 4, .data = {1, 2, 3, 0xe0} };
    frame.checksum = cyphal_frame_checksum(&frame);
    CHECK(inject(&frame) == 0 && bus.stats.transfers == 1 && bus.now_us == time);
    CHECK(cyphal_poll_at(&bus, time) == 0 && inject(&frame) == 0);
    CHECK(cyphal_poll_at(&bus, time + timeout) == 0 && inject(&frame) == 0);
    CHECK(bus.stats.transfers == 1 && bus.stats.frames == 3);
    CHECK(cyphal_poll_at(&bus, time + timeout + 1) == 0);
    CHECK(inject(&frame) == 0 && bus.stats.transfers == 2);
    CHECK(cyphal_destroy(&bus));

    // A missing final frame must not occupy arena space indefinitely.
    CHECK(cyphal_init(&bus));
    CHECK(cyphal_poll_at(&bus, time) == 0);
    CyphalFrame partial = { .id = (3U << 21) | (LIDAR_SUBJECT << 8) | LIDAR,
                            .length = 64, .data = { [63] = 0xa0 } };
    partial.checksum = cyphal_frame_checksum(&partial);
    CHECK(inject(&partial) == 0 && bus.stats.transfers == 0);
    CHECK(cyphal_stats(&bus).allocated > 0);
    CHECK(cyphal_poll_at(&bus, time + timeout + 1) == 0 && cyphal_stats(&bus).allocated > 0);
    CHECK(cyphal_poll_at(&bus, time + 30000001) == 0 && cyphal_stats(&bus).allocated == 0);
    CHECK(bus.stats.pool_allocations == bus.stats.pool_frees);

    // Polling without a writable interface must not transmit early.
    CHECK(cyphal_enqueue(&bus, LIDAR, canard_prio_nominal, "late", 4) == 0);
    CHECK(cyphal_poll_at(&bus, bus.now_us + 1) == 0 && canard_pending_ifaces(&bus.nodes[2]) == 1);
    CHECK(cyphal_poll_at(&bus, bus.now_us + 10000) == 0);
    CHECK(bus.nodes[2].err.tx_expiration == 1 && canard_pending_ifaces(&bus.nodes[2]) == 0);
    CHECK(cyphal_stats(&bus).allocated == 0 && bus.stats.frames == 1);
    CHECK(cyphal_destroy(&bus));
    CHECK(cyphal_poll_at(&bus, time) == EINVAL);
}

static void bounded_load(void)
{
    CHECK(cyphal_init(&bus));
    CHECK(cyphal_enqueue(&bus, 99, canard_prio_low, NULL, 0) == EINVAL);
    CHECK(cyphal_enqueue(&bus, SAFETY, canard_prio_low, NULL, 1) == EINVAL);
    CHECK(cyphal_enqueue(&bus, SAFETY, canard_prio_low, "x", 257) == EINVAL);
    CHECK(cyphal_rpc(&bus, NULL, 1) == EINVAL);
    CHECK(cyphal_stress(&bus, 1024));
    CyphalStats s;
    CHECK(cyphal_devctl(&bus, DCMD_CYPHAL_GET_STATS, &s, sizeof(s)) == 0);
    CHECK(s.frames == 24576 && s.transfers == 8192);
    CHECK(s.invariants && s.oom_count == 0 && s.rx_errors == 0);
    CHECK(s.window_peak == s.peak_allocated && s.peak_allocated > s.allocated && s.peak_allocated <= s.capacity);
    CHECK(s.pool_allocations > 8192 && s.pool_frees < s.pool_allocations);
    CHECK(cyphal_devctl(&bus, DCMD_CYPHAL_RESET_PEAK, NULL, 0) == 0);
    CHECK(cyphal_stats(&bus).window_peak == s.allocated);
    CHECK(cyphal_stats(&bus).peak_allocated == s.peak_allocated);
    CHECK(cyphal_publish(&bus, LIDAR, canard_prio_nominal, "abc", 3) == 0);
    CHECK(cyphal_stats(&bus).window_peak > s.allocated);
    CHECK(cyphal_destroy(&bus));
    CHECK(bus.stats.pool_allocations == bus.stats.pool_frees);
}

int main(void)
{
    allocator();
    message_roundtrip();
    priority_rpc_and_tid();
    device_and_json();
    monotonic_input();
    bounded_load();
    printf("PASS %u C11 checks, 1024 fragmentation rounds, 8192 stress transfers\n", checks);
    return 0;
}
