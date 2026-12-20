import { BadGatewayException, NotFoundException } from '@nestjs/common';
import { AxiosError, AxiosHeaders } from 'axios';
import { of, throwError } from 'rxjs';
import { CatalogClient } from '../src/cart/clients/catalog.client';

const config = { getOrThrow: () => 'http://catalog:4010/' } as any;

function axiosError(status?: number) {
  const err = new AxiosError('fail', status ? 'ERR_BAD_REQUEST' : 'ECONNABORTED');
  if (status) err.response = { status, data: {}, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } };
  return err;
}

describe('CatalogClient', () => {
  it('calls GET {CATALOG_SERVICE_URL}/products/:id', async () => {
    const http = { get: jest.fn().mockReturnValue(of({ data: { id: 'p1', isActive: true } })) };
    await expect(new CatalogClient(http as any, config).getProduct('p1')).resolves.toEqual({ id: 'p1', isActive: true });
    expect(http.get).toHaveBeenCalledWith('http://catalog:4010/products/p1');
  });

  it('maps 404 to NotFoundException("Product not found")', async () => {
    const http = { get: () => throwError(() => axiosError(404)) };
    await expect(new CatalogClient(http as any, config).getProduct('p1')).rejects.toThrow(NotFoundException);
  });

  it('maps timeouts / 5xx to BadGatewayException', async () => {
    const http = { get: () => throwError(() => axiosError()) };
    await expect(new CatalogClient(http as any, config).getProduct('p1')).rejects.toThrow(BadGatewayException);
    const http503 = { get: () => throwError(() => axiosError(503)) };
    await expect(new CatalogClient(http503 as any, config).getProduct('p1')).rejects.toThrow('Catalog service unavailable');
  });
});
