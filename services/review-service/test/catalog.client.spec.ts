import { BadGatewayException, NotFoundException } from '@nestjs/common';
import { AxiosError, AxiosHeaders } from 'axios';
import { of, throwError } from 'rxjs';
import { CatalogClient } from '../src/reviews/clients/catalog.client';

const config = {
  getOrThrow: (key: string) => (key === 'CATALOG_SERVICE_URL' ? 'http://catalog:4010/' : 'secret-key'),
} as any;

function axiosError(status?: number) {
  const err = new AxiosError('fail', status ? 'ERR_BAD_REQUEST' : 'ECONNABORTED');
  if (status) err.response = { status, data: {}, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } };
  return err;
}

describe('CatalogClient (review-service)', () => {
  it('C1: GET {CATALOG_SERVICE_URL}/products/:id', async () => {
    const http = { get: jest.fn().mockReturnValue(of({ data: { id: 'p1' } })) };
    await expect(new CatalogClient(http as any, config).getProduct('p1')).resolves.toEqual({ id: 'p1' });
    expect(http.get).toHaveBeenCalledWith('http://catalog:4010/products/p1');
  });

  it('C1: 404 → NotFoundException, timeout/5xx → 502', async () => {
    await expect(
      new CatalogClient({ get: () => throwError(() => axiosError(404)) } as any, config).getProduct('p1'),
    ).rejects.toThrow(NotFoundException);
    await expect(
      new CatalogClient({ get: () => throwError(() => axiosError()) } as any, config).getProduct('p1'),
    ).rejects.toThrow(new BadGatewayException('Catalog service unavailable'));
  });

  it('C2: POST /internal/products/batch {ids} with x-internal-api-key', async () => {
    const http = { post: jest.fn().mockReturnValue(of({ data: [{ id: 'p1', name: 'A' }] })) };
    await expect(new CatalogClient(http as any, config).getProductsBatch(['p1'])).resolves.toEqual([{ id: 'p1', name: 'A' }]);
    expect(http.post).toHaveBeenCalledWith(
      'http://catalog:4010/internal/products/batch',
      { ids: ['p1'] },
      { headers: { 'x-internal-api-key': 'secret-key' } },
    );
  });

  it('C2: no ids → [] without a network call; errors → 502', async () => {
    const http = { post: jest.fn() };
    await expect(new CatalogClient(http as any, config).getProductsBatch([])).resolves.toEqual([]);
    expect(http.post).not.toHaveBeenCalled();
    await expect(
      new CatalogClient({ post: () => throwError(() => axiosError(503)) } as any, config).getProductsBatch(['p1']),
    ).rejects.toThrow(BadGatewayException);
  });
});
