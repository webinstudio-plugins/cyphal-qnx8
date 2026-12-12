import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export const read = path => readFileSync(path, 'utf8');
const uncomment = text => text.replace(/#.*/g, '').trim();

export function policyCheck(input) {
  const policy = uncomment(input);
  assert(!/allow_all|\.\.\.|\*|able_priv|gain_priv|mem_phys|setuid/.test(policy), 'overbroad rule');
  const expected = [
    'type cyphal_bus_t', 'type cyphal_client_t', 'allow_attach cyphal_bus_t /dev/cyphal0',
    'allow cyphal_bus_t slogger2_t:channel connect', 'allow cyphal_client_t cyphal_bus_t:channel connect'
  ];
  const rules = policy.split(';').map(r => r.replace(/\s+/g, ' ').trim());
  assert.equal(rules.pop(), '', 'missing terminator');
  const grants = rules.filter(r => r.includes('self:ability'));
  assert.equal(grants.length, 1, 'one startup ability block');
  const grant = /^allow cyphal_bus_t self:ability \{ ([a-z_ ]+) \}$/.exec(grants[0]);
  assert(grant, 'invalid startup grant');
  const capabilities = grant[1].split(' ').sort();
  assert.deepEqual(capabilities, ['nonroot','pathspace','public_channel','unlock']);
  assert.deepEqual(rules.filter(r => r !== grants[0]).sort(), expected.sort());
  return capabilities;
}

export function imageCheck(input) {
  const text = uncomment(input);
  assert.match(input, /\[virtual=aarch64le,raw\]/);
  assert.match(text, /\[\+script\]\s+\.cyphal-start\s*=\s*\{[^}]*secpolpush \/proc\/boot\/secpol\.bin[^}]*slogger2[^}]*on -T cyphal_bus_t -u [1-9]\d*:[1-9]\d* cyphal_resmgr &[^}]*waitfor \/dev\/cyphal0 5\s*\}/);
  for (const name of ['secpol','secpolpush','slogger2','slog2info','io-sock','on','libslog2.so','libsecpol.so','/proc/boot/secpol.bin=secpol.bin']) {
    assert(text.split('\n').includes(name), name + ' missing in IFS');
  }
  assert.match(text, /\[perms=0755\] cyphal_resmgr/);
  assert(!text.includes('allow_all') && !text.includes('perms=0777'));
}

export function nativeCheck(input) {
  const native = input.split('#ifdef __QNX__')[1]?.split('#else')[0];
  assert(native, 'missing native branch');
  for (const header of ['sys/dispatch.h','sys/iofunc.h','sys/resmgr.h','sys/neutrino.h','sys/procmgr.h','sys/slog2.h','sys/dcmd_misc.h','devctl.h']) {
    assert(native.includes('#include <' + header + '>'), header);
  }
  for (const header of ['sys/dispatch.h','sys/resmgr.h']) {
    assert(native.indexOf('#include <sys/iofunc.h>') < native.indexOf('#include <' + header + '>'), 'OCB header order');
  }
  const devctl = native.slice(native.indexOf('static int io_devctl('), native.indexOf('static int io_notify('));
  assert(!/msg->i\.(nbytes|combine_len)/.test(devctl), 'untrusted devctl size');
  for (const check of ['ctp->size < sizeof(msg->i)', 'resmgr_msggetsize(ctp, sizeof(msg->i), NULL, NULL)',
    'ctp->msg_max_size < sizeof(response->o) + reply','ctp->info.dstmsglen < sizeof(response->o) + reply',
    '_IO_OUTPUT_PAYLOAD(response)']) assert(devctl.includes(check), 'missing IPC check ' + check);
  const order = ['dispatch_create_channel(-1, DISPATCH_FLAG_NOLOCK)', 'iofunc_func_init(', 'iofunc_attr_init(',
    'resmgr_attach(dpp, &options, "/dev/cyphal0", _FTYPE_ANY', 'procmgr_ability(', 'dispatch_context_alloc(', 'dispatch_block('];
  let previous = -1;
  for (const token of order) {
    const index = native.indexOf(token);
    assert(index > previous, 'invalid sequence at ' + token);
    previous = index;
  }
  for (const token of ['PROCMGR_ADN_NONROOT','PROCMGR_ADN_ROOT','PROCMGR_AOP_DENY','PROCMGR_AOP_LOCK',
    'PROCMGR_AID_PATHSPACE','PROCMGR_AID_PUBLIC_CHANNEL','PROCMGR_AID_EOL','iofunc_notify(','iofunc_notify_remove(',
    'iofunc_notify_trigger(', 'SIGEV_PULSE_INIT(', 'MsgRegisterEvent(', 'MsgVerifyEvent(', 'MsgDeliverEvent(',
    'MsgUnregisterEvent(', 'slog2_register(', 'slog2f(', 'ClockCycles()', 'SYSPAGE_ENTRY(qtime)->cycles_per_sec']) {
    assert(native.includes(token), token);
  }
  for (const name of ['read','write','devctl','notify','close_dup']) assert(native.includes('io.' + name + ' = io_' + name + ';'));
  assert(!native.includes('PROCMGR_AOP_ALLOW'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  policyCheck(read('qnx8/secpol/cyphal_resmgr.secpol'));
  imageCheck(read('qnx8/buildfiles/cyphal-qnx8.build'));
  nativeCheck(read('src/qnx_resmgr/cyphal_resmgr.c'));
  console.log('QNX 8 structural checks passed. No qcc, secpolcompile, mkifs or target execution.');
}
