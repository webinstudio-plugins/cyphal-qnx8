// SPDX-License-Identifier: MIT
#define _POSIX_C_SOURCE 200809L
#include "cyphal_bus_core.h"
#include <errno.h>
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#ifdef __QNX__
#include <sys/neutrino.h>
#include <sys/syspage.h>
#endif

enum { Allocate, Release, Loopback, Serialize, Hash, Metrics, MaxSamples = 100000, Warmup = 1000 };
static const char *const names[] = {"o1heap_allocate", "o1heap_free", "libcanard_loopback", "yyjson_export", "xxh3_4096"};
static uint64_t samples[Metrics][MaxSamples];
static CyphalBus bus;
static volatile uint64_t sink;

static uint64_t now_ns(void)
{
#ifdef __QNX__
    const uint64_t hz = SYSPAGE_ENTRY(qtime)->cycles_per_sec;
    const uint64_t ticks = ClockCycles();
    return (ticks / hz) * UINT64_C(1000000000) + ((ticks % hz) * UINT64_C(1000000000)) / hz;
#else
    struct timespec ts;
    if (clock_gettime(CLOCK_MONOTONIC, &ts) != 0) {
        perror("clock_gettime");
        exit(EXIT_FAILURE);
    }
    return (uint64_t)ts.tv_sec * UINT64_C(1000000000) + (uint64_t)ts.tv_nsec;
#endif
}

static int compare_u64(const void *a, const void *b)
{
    const uint64_t x = *(const uint64_t *)a, y = *(const uint64_t *)b;
    return (x > y) - (x < y);
}

static uint64_t percentile(const uint64_t *sorted, size_t n, size_t rank)
{
    return sorted[(n * rank + 99U) / 100U - 1U];
}

static void write_distribution(FILE *out, unsigned metric, size_t n)
{
    uint64_t *s = samples[metric];
    uint64_t total = 0;
    size_t buckets[13] = {0};
    for (size_t i = 0; i < n; ++i) {
        total += s[i];
        unsigned b = 0;
        while (b < 12 && s[i] > (16U << b)) ++b;
        ++buckets[b];
    }
    qsort(s, n, sizeof(*s), compare_u64);
    fprintf(out, "    \"%s\": {\"p50\": %" PRIu64 ", \"p95\": %" PRIu64 ", \"p99\": %" PRIu64
                 ", \"max\": %" PRIu64 ", \"sum_ns\": %" PRIu64 ", \"histogram\": [",
            names[metric], percentile(s,n,50), percentile(s,n,95), percentile(s,n,99), s[n-1], total);
    for (size_t i = 0; i < 13; ++i) fprintf(out, "%s%zu", i ? ", " : "", buckets[i]);
    fputc(']', out);
    if (metric == Hash && total) fprintf(out, ", \"gb_per_s\": %.6f", (4096.0 * (double)n) / (double)total);
    fprintf(out, "}%s\n", metric + 1 < Metrics ? "," : "");
}

static const char *numeric_env(const char *key, const char *alphabet)
{
    const char *s = getenv(key);
    return s && strspn(s, alphabet) == strlen(s) ? s : "";
}

static bool run_samples(size_t n)
{
    uint8_t data[4096];
    for (size_t k = 0; k < sizeof(data); ++k) data[k] = (uint8_t)k;
    CyphalJson json;
    const uint64_t frames = bus.stats.frames, transfers = bus.stats.transfers;
    for (size_t k = 0; k < Warmup + n; ++k) {
        const size_t i = k < Warmup ? 0 : k - Warmup;
        data[0] = (uint8_t)k;
        uint64_t t = now_ns();
        void *p = o1heapAllocate(bus.heap, 64);
        samples[Allocate][i] = now_ns() - t;
        if (!p) return false;
        t = now_ns();
        o1heapFree(bus.heap, p);
        samples[Release][i] = now_ns() - t;
        t = now_ns();
        const int rc = cyphal_publish(&bus, LIDAR, canard_prio_nominal, data, 187);
        samples[Loopback][i] = now_ns() - t;
        if (rc || bus.stats.payload_size != 187 || memcmp(data, bus.last_payload, 187)) return false;
        t = now_ns();
        const size_t len = cyphal_export(&bus, json.data, sizeof(json.data));
        samples[Serialize][i] = now_ns() - t;
        if (!len) return false;
        t = now_ns();
        const uint64_t value = cyphal_checksum(data, sizeof(data));
        samples[Hash][i] = now_ns() - t;
        sink ^= value;
    }
    const CyphalStats stats = cyphal_stats(&bus);
    return stats.invariants && !stats.oom_count && !stats.rx_errors &&
           stats.frames - frames == 3 * (n + Warmup) && stats.transfers - transfers == n + Warmup;
}

static bool write_report(FILE *out, size_t n)
{
    CyphalJson snap;
    if (cyphal_devctl(&bus, DCMD_CYPHAL_EXPORT_JSON, &snap, sizeof(snap))) return false;
#if defined(__linux__) && defined(__x86_64__)
    const char *host = "Linux x86_64";
#elif defined(__QNX__)
    const char *host = "QNX";
#else
    const char *host = "other";
#endif
#ifdef CYPHAL_SANITIZERS
    const char *sanitizers = "ASan+UBSan";
#else
    const char *sanitizers = "none";
#endif
#ifdef __clang__
    const char *compiler = "clang";
#else
    const char *compiler = "gcc";
#endif
    const char *digits = "0123456789";
    fprintf(out, "{\n  \"schema\": \"cyphalqnx.bench.v1\",\n  \"host\": \"%s\",\n"
                 "  \"compiler\": \"%s\", \"version\": \"%s\", \"sanitizers\": \"%s\",\n"
                 "  \"commit\": \"%s\", \"run_id\": \"%s\", \"attempt\": \"%s\",\n"
                 "  \"iterations\": %zu, \"warmup\": %d, \"unit\": \"ns\",\n"
                 "  \"histogram_upper_ns\": [16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384, 32768, null],\n"
                 "  \"metrics\": {\n",
            host, compiler, __VERSION__, sanitizers, numeric_env("GITHUB_SHA","0123456789abcdef"),
            numeric_env("GITHUB_RUN_ID",digits), numeric_env("GITHUB_RUN_ATTEMPT",digits), n, Warmup);
    for (unsigned m = 0; m < Metrics; ++m) write_distribution(out, m, n);
    fprintf(out, "  },\n  \"diagnostic\": %s\n}\n", snap.data);
    return !ferror(out);
}

int cyphal_benchmark_main(int argc, char **argv)
{
    size_t n = 50000;
    const char *path = NULL;
    for (int i = 1; i < argc; ++i) {
        if (strcmp(argv[i], "--iterations") == 0 && i + 1 < argc) {
            const char *s = argv[++i];
            char *end = NULL;
            errno = 0;
            const unsigned long count = strtoul(s, &end, 10);
            if (errno || end == s || *end || count == 0 || count > MaxSamples || strspn(s,"0123456789") != strlen(s)) {
                fprintf(stderr, "Expected 1..%d iterations\n", MaxSamples);
                return 2;
            }
            n = count;
        } else if (strcmp(argv[i], "--json") == 0 && i + 1 < argc && !path) {
            path = argv[++i];
        } else {
            fprintf(stderr, "Usage: %s [--iterations N] [--json FILE]\n", argv[0]);
            return 2;
        }
    }
    if (!cyphal_init(&bus)) return 1;
    const bool ok = cyphal_publish(&bus, ACTUATOR, canard_prio_high, "torque!", 7) == 0 &&
                    cyphal_publish(&bus, SAFETY, canard_prio_exceptional, "override", 8) == 0 &&
                    cyphal_rpc(&bus, "status?", 7) == 0 && cyphal_stress(&bus, 128) && run_samples(n);
    if (!ok) {
        fputs("Loopback or heap validation failed\n", stderr);
        (void)cyphal_destroy(&bus);
        return 1;
    }
    FILE *out = path ? fopen(path, "wb") : stdout;
    if (!out) {
        perror(path);
        (void)cyphal_destroy(&bus);
        return 1;
    }
    bool written = write_report(out, n);
    if (path && fclose(out) != 0) written = false;
    return cyphal_destroy(&bus) && written ? 0 : 1;
}
