// SPDX-License-Identifier: MIT
#ifndef CYPHAL_BUS_CORE_H
#define CYPHAL_BUS_CORE_H

#include "canard.h"
#include "o1heap.h"
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define CYPHAL_DEVICE "/dev/cyphal0"
#define CYPHAL_ARENA_SIZE 65536U
#define CYPHAL_EXTENT 256U
#define CYPHAL_QUEUE 64U
#define CYPHAL_JSON_SIZE 2048U
#define CYPHAL_SERVICE 84U

enum { ACTUATOR = 42, SAFETY = 17, LIDAR = 88 };
enum { TORQUE_SUBJECT = 1200, OVERRIDE_SUBJECT = 1201, LIDAR_SUBJECT = 1202 };

// Device ABI uses fixed-width fields. The checksum covers the 29-bit ID in
// four little-endian octets, one length octet and exactly length data octets.
typedef struct {
    uint32_t id;
    uint8_t length;
    uint8_t reserved[3];
    uint8_t data[64];
    uint64_t checksum;
} CyphalFrame;

typedef struct {
    uint64_t frames, transfers, requests, responses, checksum_errors, rx_errors;
    uint64_t allocated, peak_allocated, window_peak, capacity, oom_count;
    uint64_t payload_checksum, pool_allocations, pool_frees;
    uint32_t payload_size, invariants;
    uint8_t source, destination, transfer_id, priority;
    uint8_t reserved[4];
} CyphalStats;

typedef struct { char data[CYPHAL_JSON_SIZE]; } CyphalJson;

#if defined(__QNXNTO__) && !defined(__QNX__)
#define __QNX__ 1
#endif
#ifdef __QNX__
#include <devctl.h>
#include <sys/dcmd_misc.h>
#define DCMD_CYPHAL_GET_STATS    ((int)__DIOF(_DCMD_MISC, 0x80, CyphalStats))
#define DCMD_CYPHAL_INJECT_FRAME ((int)__DIOT(_DCMD_MISC, 0x81, CyphalFrame))
#define DCMD_CYPHAL_RESET_PEAK   ((int)__DION(_DCMD_MISC, 0x82))
#define DCMD_CYPHAL_EXPORT_JSON  ((int)__DIOF(_DCMD_MISC, 0x83, CyphalJson))
#else
// Private host command numbers exercise the same dispatch logic.
#define DCMD_CYPHAL_GET_STATS    0x435980
#define DCMD_CYPHAL_INJECT_FRAME 0x435981
#define DCMD_CYPHAL_RESET_PEAK   0x435982
#define DCMD_CYPHAL_EXPORT_JSON  0x435983
#endif

typedef struct {
    uint32_t id;
    canard_bytes_t bytes;
} CyphalMailbox;
typedef void (*CyphalTap)(void *ctx, uint32_t id, canard_bytes_t bytes);

// Single owner. Give this object static storage and never copy a live instance.
// All five canard memory resources point into arena. Mailboxes retain references,
// not frame copies. The JSON pool is separate from the transport allocator.
typedef struct {
    _Alignas(O1HEAP_ALIGNMENT) uint8_t arena[CYPHAL_ARENA_SIZE];
    _Alignas(max_align_t) uint8_t json_pool[16384];
    O1HeapInstance *heap;
    canard_t nodes[3];
    canard_subscription_t subscriptions[5];
    CyphalMailbox wire[CYPHAL_QUEUE];
    size_t pending;
    canard_us_t now_us;
    bool external_clock;
    uint8_t next_tid[4];
    CyphalStats stats;
    uint8_t last_payload[CYPHAL_EXTENT];
    CyphalTap tap;
    void *tap_context;
} CyphalBus;

bool cyphal_init(CyphalBus *bus);
bool cyphal_destroy(CyphalBus *bus);
// Switch from the loopback's logical ticks to caller-supplied monotonic time.
// Poll before each external frame. This never submits queued TX frames.
int cyphal_poll_at(CyphalBus *bus, canard_us_t now_us);
int cyphal_enqueue(CyphalBus *bus, uint8_t source, canard_prio_t priority, const void *data, size_t size);
int cyphal_flush(CyphalBus *bus, uint8_t source);
int cyphal_publish(CyphalBus *bus, uint8_t source, canard_prio_t priority, const void *data, size_t size);
int cyphal_rpc(CyphalBus *bus, const void *data, size_t size);
bool cyphal_stress(CyphalBus *bus, size_t rounds);
uint64_t cyphal_checksum(const void *data, size_t size);
uint64_t cyphal_frame_checksum(const CyphalFrame *frame);
CyphalStats cyphal_stats(const CyphalBus *bus);
size_t cyphal_export(CyphalBus *bus, char *out, size_t capacity);
int cyphal_devctl(CyphalBus *bus, int cmd, void *data, size_t size);
#endif
