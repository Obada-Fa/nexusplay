import test from 'node:test';
import assert from 'node:assert/strict';
import { lanIp } from '../src/lib/lan.js';
const v4 = (address, internal = false) => ({ family: 'IPv4', internal, address });
test('phones get the Wi-Fi address, then a cable, and Docker or a VPN only when there is nothing else', () => {
  const virtual = { lo: [v4('127.0.0.1', true)], docker0: [v4('172.17.0.1')], 'br-1cb7dba4e42a': [v4('172.19.0.1')], tailscale0: [v4('100.64.0.9')] };
  const wired = { ...virtual, eno1: [{ family: 'IPv6', internal: false, address: 'fd00::1' }, v4('192.168.2.1')] };
  assert.equal(lanIp({ ...wired, wlp9s0: [v4('192.168.68.124')] }), '192.168.68.124');
  assert.equal(lanIp(wired), '192.168.2.1');
  assert.equal(lanIp({ 'vEthernet (WSL)': [v4('172.30.0.1')], Ethernet: [v4('10.0.0.5')], 'Wi-Fi': [v4('10.0.0.6')] }), '10.0.0.6');
  assert.equal(lanIp({ tailscale0: [v4('100.64.0.9')] }), '100.64.0.9');
  assert.equal(lanIp({ lo: [v4('127.0.0.1', true)], eth0: [v4('169.254.3.3')] }), 'localhost');
  assert.equal(lanIp(wired, '10.1.1.1'), '10.1.1.1');
});
