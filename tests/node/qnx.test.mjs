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
  assert.match(native, /dstmsglen < sizeof\(msg->o\) \+ reply/);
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
