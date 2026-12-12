// SPDX-License-Identifier: MIT
#include "cyphal_bus_core.h"

#ifdef __QNX__
#include <devctl.h>
#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <limits.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
// Define the POSIX-layer OCB type before the dispatch and resmgr headers.
#include <sys/iofunc.h>
#include <sys/resmgr.h>
#include <sys/dispatch.h>
#include <sys/dcmd_misc.h>
#include <sys/iomsg.h>
#include <sys/neutrino.h>
#include <sys/procmgr.h>
#include <sys/slog2.h>
#include <sys/stat.h>
#include <sys/syspage.h>
#include <time.h>
#include <unistd.h>

// A single dispatch thread owns both this bounded OCB pool and the transport.
enum { OpenLimit = 16, FaultCode = _PULSE_CODE_MINAVAIL + 1 };
#define DCMD_CYPHAL_ARM_FAULT ((int)__DIOT(_DCMD_MISC, 0x84, struct sigevent))
typedef struct {
    iofunc_ocb_t base;
    bool used;
    size_t size;
    CyphalJson snapshot;
    rcvid_t listener;
    struct sigevent event;
} OpenState;

static OpenState opens[OpenLimit];
static CyphalBus bus;
static iofunc_notify_t notifications[3];
static slog2_buffer_t log_buffer;
static bool fault_pending;

static iofunc_ocb_t *acquire_ocb(resmgr_context_t *ctp, iofunc_attr_t *attr)
{
    (void)ctp;
    (void)attr;
    for (unsigned i = 0; i < OpenLimit; ++i) {
        if (!opens[i].used) {
            memset(&opens[i], 0, sizeof(opens[i]));
            opens[i].used = true;
            return &opens[i].base;
        }
    }
    errno = EMFILE;
    return NULL;
}

static void release_ocb(iofunc_ocb_t *ocb)
{
    OpenState *state = (OpenState *)ocb;
    memset(state, 0, sizeof(*state));
}

static int io_read(resmgr_context_t *ctp, io_read_t *msg, RESMGR_OCB_T *ocb)
{
    if (ctp->size < sizeof(msg->i)) return EBADMSG;
    const int rc = iofunc_read_verify(ctp, msg, ocb, NULL);
    if (rc != EOK) return rc;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE) return ENOSYS;
    if (ctp->rcvid == 0 || ocb->offset < 0) return EINVAL;
    OpenState *state = (OpenState *)ocb;
    const size_t count = _IO_READ_GET_NBYTES(msg);
    // Freeze one document per open file so short reads cannot splice generations.
    if (ocb->offset == 0 && count) {
        state->size = cyphal_export(&bus, state->snapshot.data, sizeof(state->snapshot.data));
        if (!state->size) return EIO;
    }
    const size_t pos = (size_t)ocb->offset;
    const size_t left = pos < state->size ? state->size - pos : 0;
    const size_t n = count < left ? count : left;
    if ((size_t)ctp->info.dstmsglen < n) return EMSGSIZE;
    _IO_SET_READ_NBYTES(ctp, n);
    if (!n) return _RESMGR_NPARTS(0);
    ocb->offset += (off_t)n;
    ocb->attr->flags |= IOFUNC_ATTR_ATIME;
    return _RESMGR_PTR(ctp, state->snapshot.data + pos, n);
}

static void signal_fault(int error, uint64_t start)
{
    fault_pending = true;
    const uint64_t hz = SYSPAGE_ENTRY(qtime)->cycles_per_sec;
    const uint64_t elapsed = ClockCycles() - start;
    const uint64_t ns = (elapsed / hz) * UINT64_C(1000000000) + (elapsed % hz) * UINT64_C(1000000000) / hz;
    slog2f(log_buffer, 1, SLOG2_ERROR, "event=can_fd_fault errno=%d handling_ns=%" PRIu64, error, ns);
    iofunc_notify_trigger(notifications, 1, IOFUNC_NOTIFY_OBAND);
    for (unsigned i = 0; i < OpenLimit; ++i) {
        OpenState *state = &opens[i];
        if (state->used && state->listener != 0) {
            // A one-shot secure event handle is scoped to the registering client.
            const rcvid_t rcvid = state->listener;
            state->listener = 0;
            if (MsgDeliverEvent(rcvid, &state->event) == -1)
                slog2f(log_buffer, 2, SLOG2_WARNING, "event=pulse_failed errno=%d", errno);
        }
    }
}

static int inject(CyphalFrame *frame)
{
    const uint64_t start = ClockCycles();
    struct timespec now;
    if (clock_gettime(CLOCK_MONOTONIC, &now) == -1) return errno;
    const canard_us_t us = (canard_us_t)now.tv_sec * INT64_C(1000000) + now.tv_nsec / 1000;
    if (cyphal_poll_at(&bus, us) != 0) return EIO;
    const int rc = cyphal_devctl(&bus, DCMD_CYPHAL_INJECT_FRAME, frame, sizeof(*frame));
    if (rc == EBADMSG || rc == ENOMEM || !o1heapDoInvariantsHold(bus.heap)) {
        signal_fault(rc ? rc : EIO, start);
        if (!rc) return EIO;
    }
    return rc;
}

static int io_write(resmgr_context_t *ctp, io_write_t *msg, RESMGR_OCB_T *ocb)
{
    if (ctp->size < sizeof(msg->i)) return EBADMSG;
    int rc = iofunc_write_verify(ctp, msg, ocb, NULL);
    if (rc != EOK) return rc;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE) return ENOSYS;
    CyphalFrame frame;
    if (_IO_WRITE_GET_NBYTES(msg) != sizeof(frame)) return EMSGSIZE;
    if (resmgr_msgget(ctp, &frame, sizeof(frame), sizeof(msg->i)) != (int)sizeof(frame)) return EBADMSG;
    rc = inject(&frame);
    if (rc != EOK) return rc;
    _IO_SET_WRITE_NBYTES(ctp, sizeof(frame));
    ocb->attr->flags |= IOFUNC_ATTR_MTIME | IOFUNC_ATTR_CTIME;
    return _RESMGR_NPARTS(0);
}

static int io_devctl(resmgr_context_t *ctp, io_devctl_t *msg, RESMGR_OCB_T *ocb)
{
    if (ctp->size < sizeof(msg->i)) return EBADMSG;
    const int def = iofunc_devctl_default(ctp, msg, ocb);
    if (def != _RESMGR_DEFAULT) return def;
    if (!ctp->rcvid) return EINVAL;
    const int cmd = (int)msg->i.dcmd;
    // Use the received extent, including any remote part. A client's declared
    // byte count and combine length are not authoritative.
    const size_t size = resmgr_msggetsize(ctp, sizeof(msg->i), NULL, NULL);
    // A combined request may start near the end of the receive buffer.
    // Place the reply at its beginning after consuming all input fields.
    io_devctl_t *const response = (io_devctl_t *)ctp->msg;
    if (ctp->msg_max_size < sizeof(response->o) ||
        (size_t)ctp->info.dstmsglen < sizeof(response->o)) return EMSGSIZE;
    const bool mutating = cmd == (int)DCMD_CYPHAL_INJECT_FRAME || cmd == (int)DCMD_CYPHAL_RESET_PEAK;
    if (!(ocb->ioflag & (mutating ? _IO_FLAG_WR : _IO_FLAG_RD))) return EBADF;
    size_t reply = 0;
    int rc = EOK;
    switch (cmd) {
    case DCMD_CYPHAL_INJECT_FRAME: {
        CyphalFrame frame;
        if (size != sizeof(frame)) return EMSGSIZE;
        if (resmgr_msgget(ctp, &frame, size, sizeof(msg->i)) != (int)size) return EBADMSG;
        rc = inject(&frame);
        break;
    }
    case DCMD_CYPHAL_ARM_FAULT: {
        struct sigevent event;
        if (size != sizeof(event)) return EMSGSIZE;
        if (resmgr_msgget(ctp, &event, size, sizeof(msg->i)) != (int)size) return EBADMSG;
        if (MsgVerifyEvent(ctp->rcvid, &event) == -1) return errno;
        OpenState *state = (OpenState *)ocb;
        state->listener = ctp->rcvid;
        state->event = event;
        break;
    }
    case DCMD_CYPHAL_RESET_PEAK:
        rc = cyphal_devctl(&bus, cmd, NULL, size);
        break;
    case DCMD_CYPHAL_GET_STATS:
    case DCMD_CYPHAL_EXPORT_JSON:
        reply = cmd == (int)DCMD_CYPHAL_GET_STATS ? sizeof(CyphalStats) : sizeof(CyphalJson);
        if (ctp->msg_max_size < sizeof(response->o) + reply ||
            (size_t)ctp->info.dstmsglen < sizeof(response->o) + reply) return EMSGSIZE;
        rc = cyphal_devctl(&bus, cmd, _IO_OUTPUT_PAYLOAD(response), reply);
        if (rc == EOK && cmd == (int)DCMD_CYPHAL_GET_STATS) fault_pending = false;
        break;
    default:
        return ENOTTY;
    }
    if (rc != EOK) return rc;
    memset(&response->o, 0, sizeof(response->o));
    response->o.nbytes = (uint32_t)reply;
    return _RESMGR_PTR(ctp, &response->o, sizeof(response->o) + reply);
}

static int io_notify(resmgr_context_t *ctp, io_notify_t *msg, RESMGR_OCB_T *ocb)
{
    const OpenState *state = (const OpenState *)ocb;
    int ready = _NOTIFY_COND_OUTPUT;
    if (ocb->offset == 0 || (size_t)ocb->offset < state->size) ready |= _NOTIFY_COND_INPUT;
    if (fault_pending) ready |= _NOTIFY_COND_OBAND;
    return iofunc_notify(ctp, msg, notifications, ready, NULL, NULL);
}

static int io_close_dup(resmgr_context_t *ctp, io_close_t *msg, RESMGR_OCB_T *ocb)
{
    ((OpenState *)ocb)->listener = 0;
    iofunc_notify_trigger_strict(ctp, notifications, INT_MAX, IOFUNC_NOTIFY_INPUT);
    iofunc_notify_trigger_strict(ctp, notifications, INT_MAX, IOFUNC_NOTIFY_OUTPUT);
    iofunc_notify_trigger_strict(ctp, notifications, INT_MAX, IOFUNC_NOTIFY_OBAND);
    iofunc_notify_remove(ctp, notifications);
    return iofunc_close_dup_default(ctp, msg, ocb);
}

// Run against an otherwise idle device. Exercise both ingress paths, then
// compare a series of small reads with the independently exported document.
static int device_test(void)
{
    const int fd = open(CYPHAL_DEVICE, O_RDWR);
    if (fd < 0) {
        perror("open " CYPHAL_DEVICE);
        return EXIT_FAILURE;
    }
    int status = EXIT_FAILURE;
    CyphalStats before, after;
    CyphalJson exported, snapshot;
    if (devctl(fd, DCMD_CYPHAL_GET_STATS, &before, sizeof(before), NULL) != EOK) goto done;
    CyphalFrame f = { .id = (3U << 21) | (OVERRIDE_SUBJECT << 8) | SAFETY,
                      .length = 4, .data = {0x61, 0x62, 0x63, 0xe0} };
    f.data[3] |= (uint8_t)((before.transfer_id + 1U) & CANARD_TRANSFER_ID_MAX);
    f.checksum = cyphal_frame_checksum(&f);
    if (write(fd, &f, sizeof(f)) != (ssize_t)sizeof(f)) goto done;
    f.data[3] = (uint8_t)(0xe0U | ((before.transfer_id + 2U) & CANARD_TRANSFER_ID_MAX));
    f.checksum = cyphal_frame_checksum(&f);
    if (devctl(fd, DCMD_CYPHAL_INJECT_FRAME, &f, sizeof(f), NULL) != EOK ||
        devctl(fd, DCMD_CYPHAL_RESET_PEAK, NULL, 0, NULL) != EOK ||
        devctl(fd, DCMD_CYPHAL_GET_STATS, &after, sizeof(after), NULL) != EOK ||
        after.frames != before.frames + 2 || after.transfers <= before.transfers ||
        after.source != SAFETY || after.destination != ACTUATOR || after.payload_size != 3 ||
        after.payload_checksum != cyphal_checksum(f.data, 3) || after.oom_count != before.oom_count ||
        !after.invariants || after.allocated != after.window_peak) goto done;
    if (devctl(fd, DCMD_CYPHAL_EXPORT_JSON, &exported, sizeof(exported), NULL) != EOK) goto done;
    size_t n = 0;
    while (n < sizeof(snapshot.data)) {
        const size_t left = sizeof(snapshot.data) - n;
        const ssize_t count = read(fd, snapshot.data + n, left < 17 ? left : 17);
        if (count < 0) goto done;
        if (count == 0) break;
        n += (size_t)count;
    }
    if (!n || n == sizeof(snapshot.data) || exported.data[n] != '\0' ||
        memcmp(exported.data, snapshot.data, n) != 0) goto done;
    printf("PASS write, injection, window reset and %zu JSON bytes in short reads\n", n);
    status = EXIT_SUCCESS;
done:
    (void)close(fd);
    return status;
}

// Run in a separate target process. Register only against this device's fd.
// The packet carries deliberately inconsistent data to test the notification.
static int pulse_test(void)
{
    const int fd = open(CYPHAL_DEVICE, O_RDWR);
    if (fd < 0) return EXIT_FAILURE;
    int status = EXIT_FAILURE;
    const int chid = ChannelCreate(_NTO_CHF_PRIVATE);
    const int coid = chid < 0 ? -1 : ConnectAttach(0, 0, chid, _NTO_SIDE_CHANNEL, 0);
    struct sigevent event;
    CyphalStats before;
    bool registered = false;
    if (coid >= 0) {
        SIGEV_PULSE_INIT(&event, coid, SIGEV_PULSE_PRIO_INHERIT, FaultCode, 1);
        registered = MsgRegisterEvent(&event, fd) == EOK;
    }
    if (registered && devctl(fd, DCMD_CYPHAL_GET_STATS, &before, sizeof(before), NULL) == EOK &&
        devctl(fd, DCMD_CYPHAL_ARM_FAULT, &event, sizeof(event), NULL) == EOK) {
        CyphalFrame f = { .id = (3U << 21) | (OVERRIDE_SUBJECT << 8) | SAFETY,
                          .length = 4, .data = {1, 2, 3, 0xe0} };
        f.checksum = cyphal_frame_checksum(&f);
        f.data[0] ^= 1U;
        struct _pulse pulse;
        const uint64_t timeout = UINT64_C(2000000000);
        if (devctl(fd, DCMD_CYPHAL_INJECT_FRAME, &f, sizeof(f), NULL) == EBADMSG &&
            TimerTimeout(CLOCK_MONOTONIC, _NTO_TIMEOUT_RECEIVE, NULL, &timeout, NULL) != -1 &&
            MsgReceivePulse(chid, &pulse, sizeof(pulse), NULL) == EOK && pulse.code == FaultCode) {
            CyphalStats stats;
            if (devctl(fd, DCMD_CYPHAL_GET_STATS, &stats, sizeof(stats), NULL) == EOK &&
                stats.checksum_errors == before.checksum_errors + 1 && stats.frames == before.frames) {
                puts("PASS registered CAN FD fault pulse");
                status = EXIT_SUCCESS;
            }
        }
    }
    if (registered) (void)MsgUnregisterEvent(&event);
    if (coid >= 0) (void)ConnectDetach(coid);
    if (chid >= 0) (void)ChannelDestroy(chid);
    (void)close(fd);
    return status;
}

int main(int argc, char **argv)
{
    if (argc == 2 && strcmp(argv[1], "--self-test") == 0) return device_test();
    if (argc == 2 && strcmp(argv[1], "--pulse-test") == 0) return pulse_test();
    if (argc != 1 || !cyphal_init(&bus)) return EXIT_FAILURE;
    slog2_buffer_set_config_t cfg = {0};
    cfg.buffer_set_name = "cyphal_resmgr";
    cfg.num_buffers = 1;
    cfg.verbosity_level = SLOG2_INFO;
    cfg.buffer_config[0].buffer_name = "bus";
    cfg.buffer_config[0].num_pages = 2;
    if (slog2_register(&cfg, &log_buffer, 0) == -1) return EXIT_FAILURE;

    dispatch_t *dpp = dispatch_create_channel(-1, DISPATCH_FLAG_NOLOCK);
    if (!dpp) return EXIT_FAILURE;
    resmgr_attr_t options = {0};
    options.nparts_max = 1;
    options.msg_max_size = sizeof(io_devctl_t) + sizeof(CyphalJson) + 512;
    resmgr_connect_funcs_t connect_funcs;
    resmgr_io_funcs_t io;
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &connect_funcs, _RESMGR_IO_NFUNCS, &io);
    io.read = io_read;
    io.write = io_write;
    io.devctl = io_devctl;
    io.notify = io_notify;
    io.close_dup = io_close_dup;
    iofunc_funcs_t funcs = { .nfuncs = _IOFUNC_NFUNCS, .ocb_calloc = acquire_ocb, .ocb_free = release_ocb };
    iofunc_mount_t mount;
    if (iofunc_mount_init(&mount, sizeof(mount)) == -1) return EXIT_FAILURE;
    mount.funcs = &funcs;
    iofunc_attr_t attr;
    iofunc_attr_init(&attr, S_IFNAM | 0660, NULL, NULL);
    attr.uid = geteuid();
    attr.gid = getegid();
    attr.mount = &mount;
    IOFUNC_NOTIFY_INIT(notifications);
    if (resmgr_attach(dpp, &options, "/dev/cyphal0", _FTYPE_ANY, 0, &connect_funcs, &io, &attr) == -1)
        return EXIT_FAILURE;

    const unsigned drop = PROCMGR_ADN_ROOT | PROCMGR_ADN_NONROOT | PROCMGR_AOP_DENY | PROCMGR_AOP_LOCK;
    const int rc = procmgr_ability(0, drop | PROCMGR_AID_PATHSPACE,
                                  drop | PROCMGR_AID_PUBLIC_CHANNEL, PROCMGR_AID_EOL);
    if (rc != EOK) {
        slog2f(log_buffer, 3, SLOG2_ERROR, "event=ability_drop_failed errno=%d", rc);
        return EXIT_FAILURE;
    }
    dispatch_context_t *ctx = dispatch_context_alloc(dpp);
    if (!ctx) return EXIT_FAILURE;
    slog2f(log_buffer, 0, SLOG2_INFO, "event=ready path=%s arena=%u", CYPHAL_DEVICE, CYPHAL_ARENA_SIZE);
    for (;;) {
        dispatch_context_t *next = dispatch_block(ctx);
        if (!next) {
            if (errno == EINTR) continue;
            break;
        }
        ctx = next;
        (void)dispatch_handler(ctx);
    }
    dispatch_context_free(ctx);
    dispatch_destroy(dpp);
    (void)cyphal_destroy(&bus);
    return EXIT_FAILURE;
}
#else
// POSIX harness intentionally bypasses kernel IPC. The tests exercise the
// identical C11 transport and device command dispatcher.
int cyphal_benchmark_main(int argc, char **argv);
int main(int argc, char **argv)
{
    return cyphal_benchmark_main(argc, argv);
}
#endif
