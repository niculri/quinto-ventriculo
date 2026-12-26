// Tests that a test reaches this computer and nothing else, and that what it asked for is noted.
import { createServer } from 'node:http';
import net, { type AddressInfo } from 'node:net';
import tls from 'node:tls';
import { expect, it } from 'vitest';
import { takeAttempts } from '../network';

it('refuses any other address, by any way, and notes it', async () => {
  await expect(fetch('https://example.com/a')).rejects.toThrow('fetch failed');
  const failure = (socket: net.Socket) =>
    new Promise((resolve) => {
      socket.on('error', (error) => {
        resolve(error.message);
      });
    });
  const closed = 'A test may not use the network: example.com:80';
  expect(await failure(net.connect(80, 'example.com'))).toBe(closed);
  expect(await failure(new net.Socket().connect(80, 'example.com'))).toBe(closed);
  expect(await failure(tls.connect({ host: 'example.com', port: 80 }))).toBe(closed);
  expect(takeAttempts()).toEqual(['example.com:443', ...Array<string>(3).fill('example.com:80')]);
  expect(takeAttempts()).toEqual([]);
});

it('lets a test talk to the server it started', async () => {
  const server = createServer((_, response) => response.end('hola'));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const answer = await fetch(`http://localhost:${port}`, { headers: { Connection: 'close' } });
  expect(await answer.text()).toBe('hola');
  await new Promise((resolve) => server.close(resolve));
});
