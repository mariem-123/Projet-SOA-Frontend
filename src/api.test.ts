// Runtime validation coverage for: API request encoding and error handling.
import { afterEach, expect, it, vi } from 'vitest';
import { hotelApi } from './api';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('encodes client identifiers and returns the client payload', async () => {
  const client = {
    id: 'guest/with space',
    firstName: 'Camille',
    lastName: 'Martin',
    email: 'camille@example.test',
  };
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => client,
  });
  vi.stubGlobal('fetch', fetchMock);

  await expect(hotelApi.getClient(client.id)).resolves.toEqual(client);
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/v1/clients/guest%2Fwith%20space',
    expect.objectContaining({ headers: {} }),
  );
});

it('surfaces API errors instead of returning a successful fallback', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: false,
    status: 409,
    json: async () => ({ message: 'La chambre n’est plus disponible.' }),
  }));

  await expect(hotelApi.getClient('client-id')).rejects.toThrow('La chambre n’est plus disponible.');
});
