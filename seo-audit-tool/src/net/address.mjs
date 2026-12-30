// Which network addresses may be opened. Only public ones: a website must not be able to lead the app into this computer or its network.
import net from 'node:net';

const v4 = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) v4.addSubnet(a, n, 'ipv4');
const ALSO_NOT = ['168.63.129.16', '100.100.100.200']; // service addresses of two cloud companies

/** The eight parts of an IPv6 address as numbers, or null. */
export function parts6(ip) {
  let s = ip.split('%')[0]; const m = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (m) { const b = m[2].split('.').map(Number); s = `${m[1]}${((b[0] << 8) | b[1]).toString(16)}:${((b[2] << 8) | b[3]).toString(16)}`; }
  const [l, r] = s.split('::'), a = l ? l.split(':') : [], b = r ? r.split(':') : [];
  const all = s.includes('::') ? [...a, ...Array(8 - a.length - b.length).fill('0'), ...b] : a;
  return all.length === 8 ? all.map((x) => parseInt(x, 16)) : null;
}
const dotted = (hi, lo) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;

export function isPublic(ip) {
  const kind = net.isIP(String(ip).split('%')[0]);
  if (kind === 4) return !v4.check(ip, 'ipv4') && !ALSO_NOT.includes(ip);
  if (kind !== 6) return false;
  const p = parts6(ip); if (!p) return false;
  // IPv4 inside IPv6: ::ffff:a.b.c.d, ::a.b.c.d, 64:ff9b::a.b.c.d, 2002:aabb:ccdd::
  if (p.slice(0, 5).every((x) => !x) && (p[5] === 0xffff || p[5] === 0)) return p[5] === 0xffff && isPublic(dotted(p[6], p[7]));
  if (p[0] === 0x64 && p[1] === 0xff9b) return p.slice(2, 6).every((x) => !x) && isPublic(dotted(p[6], p[7]));
  if (p[0] === 0x2002) return isPublic(dotted(p[1], p[2]));
  if ((p[0] & 0xe000) !== 0x2000) return false; // only 2000::/3 is in public use
  if (p[0] === 0x2001 && (p[1] < 0x200 || p[1] === 0xdb8)) return false; // Teredo, tests, examples
  if (p[0] === 0x3fff && p[1] < 0x1000) return false; // examples
  return true;
}
