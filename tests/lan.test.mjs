import test from 'node:test';
import assert from 'node:assert/strict';
import { lanAddresses, lanIp } from '../src/lib/lan.js';
import { addresses, chosenAddress, nextAddress } from '../src/lib/address.ts';
const v4 = (address, internal = false) => ({ family: 'IPv4', internal, address });
test('phones get the Wi-Fi address, then a cable, and Docker or a VPN only when there is nothing else', () => {
  const virtual = { lo: [v4('127.0.0.1', true)], docker0: [v4('172.30.1.1')], 'br-0a1b2c3d4e5f': [v4('172.30.2.1')], tailscale0: [v4('100.64.0.9')] };
  const wired = { ...virtual, eno1: [{ family: 'IPv6', internal: false, address: 'fd00::1' }, v4('192.168.50.7')] };
  assert.equal(lanIp({ ...wired, wlp9s0: [v4('192.168.1.20')] }), '192.168.1.20');
  assert.equal(lanIp(wired), '192.168.50.7');
  assert.equal(lanIp({ 'vEthernet (WSL)': [v4('172.30.0.1')], Ethernet: [v4('10.0.0.5')], 'Wi-Fi': [v4('10.0.0.6')] }), '10.0.0.6');
  assert.equal(lanIp({ tailscale0: [v4('100.64.0.9')] }), '100.64.0.9');
  assert.equal(lanIp({ lo: [v4('127.0.0.1', true)], eth0: [v4('169.254.3.3')] }), 'localhost');
  assert.equal(lanIp(wired, '10.1.1.1'), '10.1.1.1');
});

test('the next addresses to try: Wi-Fi, cable, then a VPN, and never a network inside the computer', () => {
  const nets = { lo: [v4('127.0.0.1', true)], docker0: [v4('172.30.1.1')], 'br-0a1b2c3d4e5f': [v4('172.30.2.1')], veth12: [], tailscale0: [v4('100.64.0.9')],
    'VirtualBox Host-Only Network': [v4('192.168.56.1')], eno1: [v4('192.168.50.7'), v4('169.254.3.3')], wlp9s0: [v4('192.168.1.20')], again: [v4('192.168.50.7')] };
  assert.deepEqual(lanAddresses(nets), [{ address: '192.168.1.20', kind: 'wifi' }, { address: '192.168.50.7', kind: 'cable' }, { address: '100.64.0.9', kind: 'virtual' }]);
  assert.equal(lanIp({ docker0: [v4('172.30.1.1')] }), 'localhost');
  // Hyper-V can put the real network on a vEthernet, a bridge br0 on Linux: those stay in the list.
  assert.deepEqual(lanAddresses({ 'vEthernet (External)': [v4('10.0.0.5')], br0: [v4('10.0.0.6')] }).map(a => a.address), ['10.0.0.6', '10.0.0.5']);
});
const wifi = { address: '192.168.1.20', kind: 'wifi' }, cable = { address: '192.168.50.7', kind: 'cable' }, vpn = { address: '100.64.0.9', kind: 'virtual' };
test('the QR code goes round all addresses, and remembers the one somebody chose while it exists', () => {
  const list = addresses('localhost', { fixed: null, all: [wifi, cable, vpn] });
  assert.equal(chosenAddress(list, null), wifi);
  assert.deepEqual([wifi, cable, vpn].map(a => nextAddress(list, a.address)), [cable, vpn, wifi]);
  assert.equal(chosenAddress(list, cable.address), cable);
  assert.equal(chosenAddress(addresses('localhost', { fixed: null, all: [wifi, vpn] }), cable.address), wifi);
});
test('LAN_IP wins everywhere; a page opened through a real address starts with that one', () => {
  for (const host of ['localhost', cable.address]) assert.deepEqual(addresses(host, { fixed: '10.1.1.1', all: [wifi, cable] }), [{ address: '10.1.1.1', kind: 'fixed' }]);
  assert.deepEqual(addresses(cable.address, { fixed: null, all: [wifi, cable] }), [cable, wifi]);
  assert.deepEqual(addresses('party.example', { fixed: null, all: [wifi] }), [{ address: 'party.example', kind: 'page' }, wifi]);
  assert.deepEqual(addresses(cable.address, null), [{ address: cable.address, kind: 'page' }]);
});
test('without a network the TV can say so', () => {
  const [only] = addresses('localhost', { fixed: null, all: [] });
  assert.deepEqual(only, { address: 'localhost', kind: 'none' });
  assert.equal(nextAddress([only], 'localhost'), only);
});
