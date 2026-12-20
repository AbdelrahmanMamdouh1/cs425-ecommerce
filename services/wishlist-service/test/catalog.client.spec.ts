import { BadGatewayException, NotFoundException } from '@nestjs/common';
import { AxiosError, AxiosHeaders } from 'axios';
import { of, throwError } from 'rxjs';
import { CatalogClient } from '../src/wishlist/clients/catalog.client';

const config = {
  getOrThrow: (key: string) => (key === 'CATALOG_SERVICE_URL' ? 'http://catalog:4010' : 'secret-key'),
} as any;

function axiosError(status?: number) {
  const err = new AxiosError('fail', status ? 'ERR_BAD_REQUEST' : 'ECONNABORTED');
  if (status) err.response = { status, data: {}, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } };
  return err;
}

describe('CatalogClient (wishlist-service)', () => {
  it('C1 GET /products/:id; 404 → NotFoundException; timeout → 502', async () => {
    const http = { get: jest.fn().mockReturnValue(of({ data: { id: 'p1' } })) };
    await expect(new CatalogClient(http as any, config).getProduct('p1')).resolves.toEqual({ id: 'p1' });
    expect(http.get).toHaveBeenCalledWith('http://catalog:4010/products/p1');

    await expect(
      new CatalogClient({ get: () => throwError(() => axiosError(404)) } as any, config).getProduct('p1'),
    ).rejects.toThrow(new NotFoundException('Product not found'));
    await expect(
      new CatalogClient({ get: () => throwError(() => axiosError()) } as any, config).getProduct('p1'),
    ).rejects.toThrow(BadGatewayException);
  });

  it('C2 POST /internal/products/batch with the internal key; Catalog batch error → 502', async () => {
    const http = { post: jest.fn().mockReturnValue(of({ data: [] })) };
    await new CatalogClient(http as any, config).getProductsBatch(['p1', 'p2']);
    expect(http.post).toHaveBeenCalledWith(
      'http://catalog:4010/internal/products/batch',
      { ids: ['p1', 'p2'] },
      { headers: { 'x-internal-api-key': 'secret-key' } },
    );

    await expect(
      new CatalogClient({ post: () => throwError(() => axiosError(500)) } as any, config).getProductsBatch(['p1']),
    ).rejects.toThrow(new BadGatewayException('Catalog service unavailable'));
  });
});
