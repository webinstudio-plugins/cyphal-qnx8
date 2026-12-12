// SPDX-License-Identifier: MIT
#include "cyphal_bus_core.h"
#include "xxhash.h"
#include "yyjson.h"

#include <errno.h>
#include <inttypes.h>
#include <stdio.h>
#include <string.h>

_Static_assert(sizeof(CyphalFrame) == 80, "device frame ABI");
_Static_assert(sizeof(CyphalStats) == 128, "device stats ABI");
enum { Controller, Monitor, Scanner, Rpc };
static const uint8_t ids[] = {ACTUATOR, SAFETY, LIDAR};
static const uint16_t subjects[] = {TORQUE_SUBJECT, OVERRIDE_SUBJECT, LIDAR_SUBJECT};

static int index_of(uint8_t source)
{
    for (int i = Controller; i <= Scanner; ++i) {
        if (ids[i] == source) return i;
    }
    return -1;
}

uint64_t cyphal_checksum(const void *data, size_t size)
{
    return XXH3_64bits(data, size);
}

uint64_t cyphal_frame_checksum(const CyphalFrame *frame)
{
    if (!frame || frame->length > sizeof(frame->data)) return 0;
    uint8_t wire[5 + CANARD_MTU_CAN_FD];
    for (unsigned i = 0; i < 4; ++i) wire[i] = (uint8_t)(frame->id >> (8U * i));
    wire[4] = frame->length;
    memcpy(wire + 5, frame->data, frame->length);
    return cyphal_checksum(wire, 5U + frame->length);
}

static void *pool_allocate(canard_mem_t mem, size_t size)
{
    CyphalBus *bus = mem.context;
    void *p = o1heapAllocate(bus->heap, size);
    if (p) {
        ++bus->stats.pool_allocations;
        const size_t used = o1heapGetDiagnostics(bus->heap).allocated;
        if (used > bus->stats.window_peak) bus->stats.window_peak = used;
    }
    return p;
}

static void pool_release(canard_mem_t mem, size_t size, void *p)
{
    (void)size;
    CyphalBus *bus = mem.context;
    if (p) {
        o1heapFree(bus->heap, p);
        ++bus->stats.pool_frees;
    }
}

static canard_us_t logical_time(const canard_t *node)
{
    const CyphalBus *bus = node->user_context;
    return bus->now_us;
}

static bool submit_frame(canard_t *node, void *ctx, canard_us_t deadline, uint_least8_t iface,
                         bool fd, uint32_t id, canard_bytes_t bytes)
{
    (void)ctx;
    (void)deadline;
    CyphalBus *bus = node->user_context;
    if (!fd || iface != 0 || bus->pending == CYPHAL_QUEUE) return false;
    // No recursive ingest from inside libcanard. Retain the frame until poll returns.
    canard_refcount_inc(bytes);
    bus->wire[bus->pending++] = (CyphalMailbox){id, bytes};
    return true;
}

static void receive(canard_subscription_t *sub, canard_us_t timestamp, canard_prio_t priority,
                    uint_least8_t source, uint_least8_t tid, canard_payload_t payload)
{
    (void)timestamp;
    CyphalBus *bus = sub->owner->user_context;
    CyphalStats *s = &bus->stats;
    // v1 transfers may have trailing CAN FD zero padding. Hash the actual
    // reassembled view, including padding, never a host struct with ABI holes.
    if (payload.view.size <= sizeof(bus->last_payload)) {
        ++s->transfers;
        if (sub->kind == canard_kind_request) ++s->requests;
        if (sub->kind == canard_kind_response) ++s->responses;
        s->source = source;
        s->destination = sub->owner->node_id;
        s->transfer_id = tid;
        s->priority = (uint8_t)priority;
        s->payload_size = (uint32_t)payload.view.size;
        if (payload.view.size) memcpy(bus->last_payload, payload.view.data, payload.view.size);
        s->payload_checksum = cyphal_checksum(bus->last_payload, payload.view.size);
    }
    // Single-frame views are borrowed. Multi-frame views own a separate RX slot.
    if (payload.origin.data) {
        const canard_mem_t mem = sub->owner->mem.rx_payload;
        mem.vtable->free(mem, payload.origin.size, payload.origin.data);
    }
}

static const canard_mem_vtable_t pool_ops = { .free = pool_release, .alloc = pool_allocate };
static const canard_vtable_t node_ops = { .now = logical_time, .tx = submit_frame, .filter = NULL };
static const canard_subscription_vtable_t rx_ops = { .on_message = receive };

bool cyphal_init(CyphalBus *bus)
{
    if (!bus) return false;
    memset(bus, 0, sizeof(*bus));
    bus->heap = o1heapInit(bus->arena, sizeof(bus->arena));
    if (!bus->heap) return false;
    const canard_mem_t arena = {&pool_ops, bus};
    const canard_mem_set_t mem = {
        .tx_transfer = arena, .tx_frame = arena, .rx_session = arena,
        .rx_payload = arena, .rx_filters = arena
    };
    for (int i = Controller; i <= Scanner; ++i) {
        canard_t *n = &bus->nodes[i];
        if (!canard_new(n, &node_ops, mem, 1, CYPHAL_QUEUE, ids[i], 0)) return false;
        n->user_context = bus;
        if (!canard_set_node_id(n, ids[i])) return false;
    }
    canard_subscription_t *sub = bus->subscriptions;
    const canard_us_t timeout = CANARD_DEFAULT_TRANSFER_ID_TIMEOUT_us;
    for (int i = Controller; i <= Scanner; ++i) {
        canard_t *dst = &bus->nodes[i == Monitor ? Controller : Monitor];
        if (canard_subscribe_13b(dst, &sub[i], subjects[i], CYPHAL_EXTENT, timeout, &rx_ops) != &sub[i]) return false;
    }
    return canard_subscribe_request(&bus->nodes[Controller], &sub[3], CYPHAL_SERVICE, CYPHAL_EXTENT,
                                    timeout, &rx_ops) == &sub[3] &&
           canard_subscribe_response(&bus->nodes[Monitor], &sub[4], CYPHAL_SERVICE, CYPHAL_EXTENT, &rx_ops) == &sub[4];
}

bool cyphal_destroy(CyphalBus *bus)
{
    if (!bus || !bus->heap || bus->pending) return false;
    for (size_t i = 0; i < 5; ++i) {
        canard_subscription_t *s = &bus->subscriptions[i];
        canard_unsubscribe(s->owner, s);
    }
    for (int i = Controller; i <= Scanner; ++i) canard_destroy(&bus->nodes[i]);
    const bool clean = o1heapDoInvariantsHold(bus->heap) && o1heapGetDiagnostics(bus->heap).allocated == 0 &&
                       bus->stats.pool_allocations == bus->stats.pool_frees;
    bus->heap = NULL;
    return clean;
}

int cyphal_poll_at(CyphalBus *bus, canard_us_t now_us)
{
    // Leave room for the 10 ms TX deadlines used below. Each poll inspects
    // at most the oldest RX session on each node, even after a long idle gap.
    if (!bus || !bus->heap || bus->pending || now_us < bus->now_us ||
        now_us > INT64_MAX - 10000) return EINVAL;
    bus->external_clock = true;
    bus->now_us = now_us;
    for (int i = Controller; i <= Scanner; ++i) canard_poll(&bus->nodes[i], 0);
    return 0;
}

static int distribute(CyphalBus *bus, uint32_t id, canard_bytes_t bytes)
{
    const uint8_t source = (uint8_t)(id & CANARD_NODE_ID_MAX);
    ++bus->stats.frames;
    if (!bus->external_clock) ++bus->now_us;
    int status = 0;
    for (int i = Controller; i <= Scanner; ++i) {
        canard_t *node = &bus->nodes[i];
        if (node->node_id == source) continue;
        const uint64_t errors = node->err.rx_frame + node->err.rx_transfer;
        const uint64_t oom = node->err.oom;
        if (!canard_ingest_frame(node, bus->now_us, 0, id, bytes) ||
            errors != node->err.rx_frame + node->err.rx_transfer) status = EBADMSG;
        if (node->err.oom != oom) status = ENOMEM;
    }
    if (status) ++bus->stats.rx_errors;
    return status;
}

static uint8_t advance(uint8_t tid)
{
    return (uint8_t)((tid + 1U) & CANARD_TRANSFER_ID_MAX);
}

int cyphal_enqueue(CyphalBus *bus, uint8_t source, canard_prio_t priority, const void *data, size_t size)
{
    const int i = index_of(source);
    if (!bus || !bus->heap || i < 0 || (unsigned)priority >= CANARD_PRIO_COUNT ||
        (size && !data) || size > CYPHAL_EXTENT) return EINVAL;
    const canard_bytes_chain_t bytes = {{size, data}, NULL};
    const uint8_t tid = bus->next_tid[i];
    if (!canard_publish_13b(&bus->nodes[i], bus->now_us + 10000, 1, priority, subjects[i], tid, bytes, NULL))
        return ENOBUFS;
    bus->next_tid[i] = advance(tid);
    return 0;
}

int cyphal_flush(CyphalBus *bus, uint8_t source)
{
    const int i = index_of(source);
    if (!bus || !bus->heap || i < 0 || bus->pending) return EINVAL;
    canard_t *node = &bus->nodes[i];
    canard_poll(node, 1);
    int status = 0;
    for (size_t f = 0; f < bus->pending; ++f) {
        const CyphalMailbox m = bus->wire[f];
        if (bus->tap) bus->tap(bus->tap_context, m.id, m.bytes);
        const int result = distribute(bus, m.id, m.bytes);
        if (result) status = result;
        canard_refcount_dec(node, m.bytes);
    }
    bus->pending = 0;
    return status;
}

int cyphal_publish(CyphalBus *bus, uint8_t source, canard_prio_t priority, const void *data, size_t size)
{
    const int status = cyphal_enqueue(bus, source, priority, data, size);
    if (status) return status;
    const uint64_t before = bus->stats.transfers;
    const int result = cyphal_flush(bus, source);
    if (result) return result;
    return bus->stats.transfers > before ? 0 : EPROTO;
}

int cyphal_rpc(CyphalBus *bus, const void *data, size_t size)
{
    if (!bus || !bus->heap || (!data && size) || size > CYPHAL_EXTENT) return EINVAL;
    const canard_bytes_chain_t request = {{size, data}, NULL};
    const uint8_t tid = bus->next_tid[Rpc];
    const uint64_t requests = bus->stats.requests, responses = bus->stats.responses;
    if (!canard_request(&bus->nodes[Monitor], bus->now_us + 10000, canard_prio_high,
                        CYPHAL_SERVICE, ACTUATOR, tid, request, NULL)) return ENOBUFS;
    bus->next_tid[Rpc] = advance(tid);
    if (cyphal_flush(bus, SAFETY) || bus->stats.requests != requests + 1 || bus->stats.transfer_id != tid)
        return EPROTO;
    // The actuator echoes the payload after the RX callback has returned.
    const canard_bytes_chain_t response = {{bus->stats.payload_size, bus->last_payload}, NULL};
    if (!canard_respond(&bus->nodes[Controller], bus->now_us + 10000, canard_prio_high,
                        CYPHAL_SERVICE, SAFETY, tid, response, NULL)) return ENOBUFS;
    if (cyphal_flush(bus, ACTUATOR) || bus->stats.responses != responses + 1 || bus->stats.transfer_id != tid)
        return EPROTO;
    return 0;
}

bool cyphal_stress(CyphalBus *bus, size_t rounds)
{
    if (!bus || !bus->heap) return false;
    const canard_mem_t mem = bus->nodes[Scanner].mem.tx_frame;
    void *blocks[48] = {0};
    uint8_t burst[187] = {0}; // 187 bytes plus CRC exactly fill three FD frames.
    bool ok = true;
    for (size_t r = 0; r < rounds && ok; ++r) {
        for (size_t i = 0; i < 48; ++i) {
            if (!blocks[i]) blocks[i] = pool_allocate(mem, 16 + ((r * 43 + i * 17) % 384));
            if (!blocks[i]) ok = false;
        }
        for (size_t i = r % 2; i < 48; i += 2) {
            pool_release(mem, 0, blocks[i]);
            blocks[i] = NULL;
        }
        const uint64_t before = bus->stats.transfers;
        for (unsigned i = 0; i < 8 && ok; ++i) {
            burst[0] = (uint8_t)r;
            burst[1] = (uint8_t)i;
            ok = cyphal_enqueue(bus, LIDAR, canard_prio_nominal, burst, sizeof(burst)) == 0;
        }
        ok = cyphal_flush(bus, LIDAR) == 0 && ok && bus->stats.transfers == before + 8 &&
             o1heapDoInvariantsHold(bus->heap);
    }
    for (size_t i = 0; i < 48; ++i) pool_release(mem, 0, blocks[i]);
    return ok && o1heapDoInvariantsHold(bus->heap) && o1heapGetDiagnostics(bus->heap).oom_count == 0;
}

CyphalStats cyphal_stats(const CyphalBus *bus)
{
    CyphalStats s = bus->stats;
    const O1HeapDiagnostics d = o1heapGetDiagnostics(bus->heap);
    s.allocated = d.allocated;
    s.peak_allocated = d.peak_allocated;
    s.capacity = d.capacity;
    s.oom_count = d.oom_count;
    s.invariants = o1heapDoInvariantsHold(bus->heap);
    return s;
}

size_t cyphal_export(CyphalBus *bus, char *out, size_t capacity)
{
    if (!bus || !bus->heap || !out || !capacity) return 0;
    out[0] = '\0';
    yyjson_alc pool;
    if (!yyjson_alc_pool_init(&pool, bus->json_pool, sizeof(bus->json_pool))) return 0;
    yyjson_mut_doc *doc = yyjson_mut_doc_new(&pool);
    if (!doc) return 0;
    yyjson_mut_val *root = yyjson_mut_obj(doc);
    if (!root) {
        yyjson_mut_doc_free(doc);
        return 0;
    }
    yyjson_mut_doc_set_root(doc, root);
    const CyphalStats s = cyphal_stats(bus);
    char hex[17];
    (void)snprintf(hex, sizeof(hex), "%016" PRIx64, s.payload_checksum);
    const bool valid =
        yyjson_mut_obj_add_str(doc, root, "schema", "cyphalqnx.stats.v1") &&
        yyjson_mut_obj_add_str(doc, root, "device", CYPHAL_DEVICE) &&
        yyjson_mut_obj_add_uint(doc, root, "arena_bytes", CYPHAL_ARENA_SIZE) &&
        yyjson_mut_obj_add_uint(doc, root, "capacity", s.capacity) &&
        yyjson_mut_obj_add_uint(doc, root, "allocated", s.allocated) &&
        yyjson_mut_obj_add_uint(doc, root, "peak_allocated", s.peak_allocated) &&
        yyjson_mut_obj_add_uint(doc, root, "window_peak", s.window_peak) &&
        yyjson_mut_obj_add_uint(doc, root, "oom_count", s.oom_count) &&
        yyjson_mut_obj_add_bool(doc, root, "invariants", s.invariants != 0) &&
        yyjson_mut_obj_add_uint(doc, root, "frames", s.frames) &&
        yyjson_mut_obj_add_uint(doc, root, "transfers", s.transfers) &&
        yyjson_mut_obj_add_uint(doc, root, "requests", s.requests) &&
        yyjson_mut_obj_add_uint(doc, root, "responses", s.responses) &&
        yyjson_mut_obj_add_uint(doc, root, "rx_errors", s.rx_errors) &&
        yyjson_mut_obj_add_uint(doc, root, "checksum_errors", s.checksum_errors) &&
        yyjson_mut_obj_add_uint(doc, root, "source", s.source) &&
        yyjson_mut_obj_add_uint(doc, root, "destination", s.destination) &&
        yyjson_mut_obj_add_uint(doc, root, "transfer_id", s.transfer_id) &&
        yyjson_mut_obj_add_uint(doc, root, "priority", s.priority) &&
        yyjson_mut_obj_add_uint(doc, root, "payload_size", s.payload_size) &&
        yyjson_mut_obj_add_str(doc, root, "xxh3_64", hex);
    size_t len = 0;
    char *json = valid ? yyjson_mut_write_opts(doc, 0, &pool, &len, NULL) : NULL;
    if (json && len < capacity) memcpy(out, json, len + 1);
    else len = 0;
    if (json) pool.free(pool.ctx, json);
    yyjson_mut_doc_free(doc);
    return len;
}

int cyphal_devctl(CyphalBus *bus, int cmd, void *data, size_t size)
{
    if (!bus || !bus->heap) return EINVAL;
    switch (cmd) {
    case DCMD_CYPHAL_GET_STATS: {
        if (!data || size != sizeof(CyphalStats)) return EINVAL;
        const CyphalStats s = cyphal_stats(bus);
        memcpy(data, &s, sizeof(s));
        return 0;
    }
    case DCMD_CYPHAL_RESET_PEAK:
        if (size != 0) return EINVAL;
        // O1Heap 3 has a lifetime high-water mark. Do not mutate its internals.
        bus->stats.window_peak = o1heapGetDiagnostics(bus->heap).allocated;
        return 0;
    case DCMD_CYPHAL_INJECT_FRAME: {
        if (!data || size != sizeof(CyphalFrame)) return EINVAL;
        CyphalFrame f;
        memcpy(&f, data, sizeof(f));
        if (f.id > 0x1fffffffU || f.length == 0 || f.length > CANARD_MTU_CAN_FD ||
            canard_dlc_to_len[canard_len_to_dlc[f.length]] != f.length ||
            f.reserved[0] || f.reserved[1] || f.reserved[2]) return EINVAL;
        if (cyphal_frame_checksum(&f) != f.checksum) {
            ++bus->stats.checksum_errors;
            return EBADMSG;
        }
        return distribute(bus, f.id, (canard_bytes_t){f.length, f.data});
    }
    case DCMD_CYPHAL_EXPORT_JSON:
        if (!data || size != sizeof(CyphalJson)) return EINVAL;
        memset(data, 0, size);
        return cyphal_export(bus, data, size) ? 0 : ENOSPC;
    default:
        return ENOTTY;
    }
}
