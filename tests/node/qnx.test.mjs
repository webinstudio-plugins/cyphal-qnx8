import { test } from 'node:test';
import assert from 'node:assert/strict';
import { imageCheck, nativeCheck, policyCheck, read } from '../../scripts/audit_qnx.mjs';
const policy = read('qnx8/secpol/cyphal_resmgr.secpol');
const image = read('qnx8/buildfiles/cyphal-qnx8.build');
const native = read('src/qnx_resmgr/cyphal_resmgr.c');
const core = read('src/cyphal_bus_core.c');

test('only the two startup abilities are adjustable', () => policyCheck(policy));
test('reject unrestricted attachments', () => assert.throws(() => policyCheck(policy.replace('cyphal0', '...'))));
test('reject any extra channel or grant', () => assert.throws(() => policyCheck(policy + 'allow cyphal_client_t other_t:channel connect;')));
test('reject implicit privilege escalation', () => assert.throws(() => policyCheck(policy.replace('unlock','unlock able_priv'))));
test('reject a policy that prevents post-bind drop', () => assert.throws(() => policyCheck(policy.replace('unlock',''))));
test('reject wildcard device rules', () => assert.throws(() => policyCheck(policy.replace('cyphal0','*'))));
test('IFS fragment orders policy, log service, typed process and device wait', () => imageCheck(image));
test('IFS rejects a root launch', () => assert.throws(() => imageCheck(image.replace('120:120','0:0'))));
test('IFS rejects missing policy activation', () => assert.throws(() => imageCheck(image.replace('secpolpush /proc', 'echo /proc'))));
test('native branch statically covers the device lifecycle and secure notifications', () => nativeCheck(native));
test('audit notices a missing deny and lock', () => assert.throws(() => nativeCheck(native.replace('PROCMGR_AOP_LOCK', '0'))));
test('audit notices stale per-descriptor notifications', () => assert.throws(() => nativeCheck(native.replace('iofunc_notify_remove(', 'gone('))));
test('read freezes short reads, validates offset and sets the exact length', () => {
  assert.match(native, /iofunc_read_verify[\s\S]+ocb->offset < 0[\s\S]+state->snapshot[\s\S]+_IO_SET_READ_NBYTES/);
});
test('devctl gates write access and checks input and output sizes', () => {
  assert.match(native, /_IO_FLAG_WR : _IO_FLAG_RD/);
  assert.match(native, /resmgr_msgget\(ctp, &frame, size, sizeof\(msg->i\)\) != \(int\)size/);
  assert.match(native, /dstmsglen < sizeof\(response->o\) \+ reply/);
});
test('reject a handler that trusts the client devctl length field', () => {
  assert.throws(() => nativeCheck(native.replace('resmgr_msggetsize(ctp, sizeof(msg->i), NULL, NULL)', 'msg->i.nbytes')), /untrusted/);
});
test('reply is bounded by both receive storage and the client capacity', () => {
  for (const field of ['ctp->msg_max_size','ctp->info.dstmsglen']) {
    assert.throws(() => nativeCheck(native.replaceAll(field, '65536')), /missing IPC/);
  }
});
test('iofunc OCB definitions precede the resource manager framework', () => {
  const bad=native.replace('#include <sys/iofunc.h>', '').replace('#include <sys/dispatch.h>', '#include <sys/dispatch.h>\n#include <sys/iofunc.h>');
  assert.throws(() => nativeCheck(bad),/OCB header order/);
});
test('native ingress advances monotonic time before transport admission', () => {
  assert.match(native, /clock_gettime\(CLOCK_MONOTONIC[\s\S]+cyphal_poll_at\(&bus, us\)[\s\S]+cyphal_devctl\(&bus, DCMD_CYPHAL_INJECT_FRAME/);
  assert.match(core, /now_us < bus->now_us[\s\S]+canard_poll\(&bus->nodes\[i\], 0\)/);
});
test('target client covers both ingress paths, resets and verifies short reads', () => {
  assert.match(native, /write\(fd, &f,[\s\S]+devctl\(fd, DCMD_CYPHAL_INJECT_FRAME[\s\S]+devctl\(fd, DCMD_CYPHAL_RESET_PEAK/);
  assert.match(native, /devctl\(fd, DCMD_CYPHAL_EXPORT_JSON[\s\S]+read\(fd, snapshot\.data[\s\S]+memcmp\(exported\.data, snapshot\.data/);
  assert(native.includes('"--self-test"') && native.includes('"--pulse-test"'));
});
test('pulse client requires exactly one new rejection without frame admission', () => {
  assert.match(native, /MsgReceivePulse\([\s\S]+stats\.checksum_errors == before\.checksum_errors \+ 1 && stats\.frames == before\.frames/);
});
test('C11 core explicitly assigns all five memory resources to the arena', () => {
  for (const key of ['tx_frame','tx_transfer','rx_payload','rx_session','rx_filters']) assert(core.includes('.' + key + ' = arena'));
  assert(!/\b(malloc|calloc|realloc)\s*\(/.test(core));
});
test('integration workflow has strict sanitizers and preserves two measured reports', () => {
  const ci = read('.github/workflows/ci.yml');
  for (const item of ['gcc, clang', 'detect_leaks=1:halt_on_error=1', 'UBSAN_OPTIONS', '--iterations 50000',
    'ci-benchmark-results', 'ci-benchmark-clang-sanitized', 'node scripts/verify_upstreams.mjs', 'npm test']) assert(ci.includes(item));
});
